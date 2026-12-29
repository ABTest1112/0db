/// <reference lib="webworker" />
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";
import { releaseKvCacheAfterEachWindow } from "./release-kv-cache";

// Free, open-source lyric transcription that runs entirely in the browser (Whisper via ONNX/WebGPU or WASM).
// English uses the small/fast base model; other languages (Hebrew, …) get the stronger multilingual small model.
const MODELS = {
  base: "onnx-community/whisper-base_timestamped",
  small: "onnx-community/whisper-small_timestamped",
} as const;
type ModelKey = keyof typeof MODELS;
env.allowLocalModels = false;

type Req = { id: number; audio: Float32Array; language: string | null; model: ModelKey };
type Chunk = { text: string; timestamp: [number, number | null] };
type Gpu = { requestAdapter(): Promise<{ features: Set<string> } | null> };

const loaded = new Map<ModelKey, Promise<AutomaticSpeechRecognitionPipeline>>();

async function load(model: ModelKey) {
  const progress = (p: { status?: string; progress?: number }) => {
    if (p.status === "progress_total" && typeof p.progress === "number") {
      self.postMessage({ type: "progress", model, progress: p.progress });
    }
  };
  const adapter = "gpu" in navigator ? await (navigator as Navigator & { gpu: Gpu }).gpu.requestAdapter().catch(() => null) : null;
  const encoder = adapter?.features.has("shader-f16") && model === "small" ? "fp16" : "fp32";
  const wasm = () =>
    pipeline("automatic-speech-recognition", MODELS[model], { device: "wasm", dtype: "q8", progress_callback: progress }) as Promise<AutomaticSpeechRecognitionPipeline>;
  if (!adapter) return wasm();
  try {
    return (await pipeline("automatic-speech-recognition", MODELS[model], {
      device: "webgpu",
      dtype: { encoder_model: encoder, decoder_model_merged: "q4" },
      progress_callback: progress,
    })) as AutomaticSpeechRecognitionPipeline;
  } catch {
    return wasm();
  }
}

function get(model: ModelKey) {
  let p = loaded.get(model);
  if (!p) {
    p = load(model).then((run) => {
      releaseKvCacheAfterEachWindow(run.model);
      return run;
    });
    p.catch(() => loaded.delete(model));
    loaded.set(model, p);
  }
  return p;
}

self.onmessage = async (e: MessageEvent<Req>) => {
  const { id, audio, language } = e.data;
  let model = e.data.model;
  try {
    let run: AutomaticSpeechRecognitionPipeline;
    try {
      run = await get(model);
    } catch (err) {
      if (model === "base") throw err;
      model = "base";
      run = await get(model);
    }
    self.postMessage({ type: "status", id, status: "transcribing", model });
    const out = (await run(audio, {
      return_timestamps: "word",
      chunk_length_s: 30,
      stride_length_s: 5,
      task: "transcribe",
      ...(language ? { language } : {}),
    })) as { text: string; chunks?: Chunk[] };
    const words = (out.chunks ?? []).map((c) => ({
      text: c.text,
      start: c.timestamp[0],
      end: c.timestamp[1] ?? c.timestamp[0] + 0.3,
    }));
    self.postMessage({ type: "done", id, text: out.text, words, model });
  } catch (err) {
    self.postMessage({ type: "error", id, message: err instanceof Error ? err.message : String(err) });
  }
};
