// With return_timestamps: "word", Transformers.js (4.3.2) hands the decoder KV cache back from generate()
// and nothing ever disposes it. On WebGPU those are GPU buffers, so every transcribed window leaks them
// until iOS Safari kills the tab. _extract_token_timestamps is the last thing that sees each window's output,
// and it only reads the sequences and cross-attentions, so the cache can be released right after it.

type Output = { past_key_values?: { dispose(): Promise<void> } };
type Extract = (output: Output, ...rest: unknown[]) => unknown;

export function releaseKvCacheAfterEachWindow(model: object): void {
  const m = model as { _extract_token_timestamps?: Extract };
  const extract = m._extract_token_timestamps;
  if (!extract) return;
  m._extract_token_timestamps = function (this: unknown, output, ...rest) {
    const result = extract.call(this, output, ...rest);
    void output.past_key_values?.dispose();
    return result;
  };
}
