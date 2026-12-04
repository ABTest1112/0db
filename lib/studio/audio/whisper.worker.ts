/// <reference lib="webworker" />
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";

// Free, open-source lyric transcription that runs entirely in the browser (Whisper via ONNX/WebGPU or WASM).
const MODEL = "onnx-community/whisper-base_timestamped";
env.allowLocalModels = false;

type Req = { id: number; audio: Float32Array };
type Chunk = { text: string; timestamp: [number, number | null] };

let asr: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

async function load() {
  const progress = (p: { status?: string; progress?: number; file?: string }) => {
    if (p.status === "progress" && typeof p.progress === "number") {
      self.postMessage({ type: "progress", progress: p.progress, file: p.file });
    }
  };
  const webgpu = "gpu" in navigator && !!(await (navigator as Navigator & { gpu: { requestAdapter(): Promise<unknown> } }).gpu.requestAdapter().catch(() => null));
  return (await pipeline("automatic-speech-recognition", MODEL, {
    device: webgpu ? "webgpu" : "wasm",
    dtype: webgpu ? { encoder_model: "fp32", decoder_model_merged: "q4" } : "q8",
    progress_callback: progress,
  })) as AutomaticSpeechRecognitionPipeline;
}

self.onmessage = async (e: MessageEvent<Req>) => {
  const { id, audio } = e.data;
  try {
    asr ??= load();
    const run = await asr;
    self.postMessage({ type: "status", id, status: "transcribing" });
    const out = (await run(audio, { return_timestamps: "word", chunk_length_s: 30, stride_length_s: 5 })) as {
      text: string;
      chunks?: Chunk[];
    };
    const words = (out.chunks ?? []).map((c) => ({
      text: c.text,
      start: c.timestamp[0],
      end: c.timestamp[1] ?? c.timestamp[0] + 0.3,
    }));
    self.postMessage({ type: "done", id, text: out.text, words });
  } catch (err) {
    asr = null;
    self.postMessage({ type: "error", id, message: err instanceof Error ? err.message : String(err) });
  }
};
