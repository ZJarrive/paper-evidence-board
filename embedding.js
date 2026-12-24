// This module is imported only after an explicit vector search.
import * as ort from "./model/ort.wasm.min.mjs";
import { Tokenizer } from "./model/tokenizers.mjs";

const base = new URL("./model/", import.meta.url);
async function load(name) {
  const r = await fetch(new URL(name, base));
  if (!r.ok) throw Error("asset");
  return name.endsWith(".json") ? r.json() : r.arrayBuffer();
}
export async function encoder() {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = base.href;
  const [vocab, config, bytes] = await Promise.all(
    ["tokenizer.json", "tokenizer_config.json", "model_quantized.onnx"].map(
      load,
    ),
  );
  const tokenizer = new Tokenizer(vocab, config);
  const model = await ort.InferenceSession.create(bytes, {
    executionProviders: ["wasm"],
  });
  async function cls(ids) {
    const fields = {
      input_ids: ids,
      attention_mask: ids.map(() => 1),
      token_type_ids: ids.map(() => 0),
    };
    const feeds = {};
    for (const name of model.inputNames)
      feeds[name] = new ort.Tensor(
        "int64",
        BigInt64Array.from(fields[name], BigInt),
        [1, ids.length],
      );
    const out = await model.run(feeds);
    try {
      const hidden = out.last_hidden_state || out[model.outputNames[0]];
      const vector = hidden.data.slice(0, hidden.dims.at(-1));
      const length = Math.hypot(...vector);
      if (!length || !Number.isFinite(length)) throw Error("vector");
      return vector.map((x) => x / length);
    } finally {
      for (const t of [...Object.values(out), ...Object.values(feeds)])
        t.dispose();
    }
  }
  // Only cache content vectors in the lifetime of this search worker.
  const cache = new Map();
  return async (text, query = false) => {
    if (!query && cache.has(text)) return cache.get(text);
    const tokens = tokenizer.encode(text, { add_special_tokens: true }).ids;
    const vectors = [];
    for (let start = 1; start < tokens.length - 1; start += 470) {
      const slice = tokens.slice(
        start,
        Math.min(start + 510, tokens.length - 1),
      );
      vectors.push(await cls([tokens[0], ...slice, tokens.at(-1)]));
      if (start + 510 >= tokens.length - 1) break;
    }
    if (!query) {
      if (cache.size >= 200) cache.delete(cache.keys().next().value);
      cache.set(text, vectors);
    }
    return vectors;
  };
}
