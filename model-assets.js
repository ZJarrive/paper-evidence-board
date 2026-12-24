import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, cp } from "node:fs/promises";
import { join } from "node:path";

const upstream =
  "https://huggingface.co/Xenova/bge-small-zh-v1.5/resolve/75c43b069aac4d136ba6bc1122f995fedcfd2781/";
const files = {
  "tokenizer_config.json":
    "e6f3b96db926a37d4039995fbf5ad17de158dfb8f6343d607e4dbaad18d75f5a",
  "tokenizer.json":
    "48cea5d44424912a6fd1ea647bf4fe50b55ab8b1e5879c3275f80e339e8fae26",
  "onnx/model_quantized.onnx":
    "15b717c382bcb518ba457b93ea6850ede7f4f1cd8937454aa06972366cd19bcc",
};
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
async function verifiedFile(path, digest, folder) {
  const file = path.split("/").pop();
  const cache = join(import.meta.dirname, ".model-cache", file);
  let bytes = await readFile(cache).catch(() => null);
  if (!bytes || sha(bytes) !== digest) {
    console.log("Fetching verified BGE asset", file);
    for (let n = 0; n < 3; n++) {
      try {
        const res = await fetch(upstream + path, {
          signal: AbortSignal.timeout(90000),
        });
        if (!res.ok) throw Error("Model download failed: " + res.status);
        bytes = Buffer.from(await res.arrayBuffer());
        if (sha(bytes) !== digest)
          throw Error("Unexpected asset digest: " + file);
        break;
      } catch (e) {
        if (n === 2) throw e;
        await new Promise((resolve) => setTimeout(resolve, 1000 * (n + 1)));
      }
    }
    await writeFile(cache, bytes);
  }
  await writeFile(join(folder, file), bytes);
}

export async function buildModel(output) {
  const folder = join(output, "model");
  await mkdir(join(import.meta.dirname, ".model-cache"), { recursive: true });
  await mkdir(folder, { recursive: true });
  await Promise.all(
    Object.entries(files).map(([path, sha]) => verifiedFile(path, sha, folder)),
  );
  for (const path of [
    "ort.wasm.min.mjs",
    "ort-wasm-simd-threaded.mjs",
    "ort-wasm-simd-threaded.wasm",
  ])
    await cp(
      join("node_modules/onnxruntime-web/dist", path),
      join(folder, path),
    );
  await cp(
    "node_modules/@huggingface/tokenizers/dist/tokenizers.mjs",
    join(folder, "tokenizers.mjs"),
  );
  await cp(
    "node_modules/@huggingface/tokenizers/LICENSE",
    join(folder, "tokenizers-license.txt"),
  );
  await cp("third-party", join(folder, "notices"), { recursive: true });
}
