import { analyzeAudio } from "./dsp";

type WorkerScope = {
  onmessage: ((e: MessageEvent<{ id: number; mono: Float32Array; sampleRate: number }>) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
};

const scope = self as unknown as WorkerScope;

scope.onmessage = (e) => {
  const { id, mono, sampleRate } = e.data;
  try {
    const result = analyzeAudio(mono, sampleRate);
    scope.postMessage({ id, result }, [result.energy.buffer]);
  } catch (err) {
    scope.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
