# Search resources

The first source build fetches model weights and tokenizer data from the pinned [Xenova ONNX conversion](https://huggingface.co/Xenova/bge-small-zh-v1.5/tree/75c43b069aac4d136ba6bc1122f995fedcfd2781) of [BAAI/bge-small-zh-v1.5](https://huggingface.co/BAAI/bge-small-zh-v1.5). The build verifies the SHA-256 hashes listed in `model-assets.js` before copying the files. The prebuilt ZIP and Pages contain the resources needed at runtime.

| Component | Files in the distribution | Upstream notices |
| --- | --- | --- |
| BAAI BGE small Chinese v1.5, quantized conversion by Xenova | model_quantized.onnx, tokenizer.json, tokenizer_config.json | [FlagEmbedding MIT license](https://github.com/FlagOpen/FlagEmbedding/blob/master/LICENSE), reproduced in FlagEmbedding.txt |
| ONNX Runtime Web | ort.wasm.min.mjs and ort-wasm-simd-threaded.* | [MIT license](https://github.com/microsoft/onnxruntime/blob/v1.31.1/LICENSE) in onnxruntime.txt and [third-party notices](https://github.com/microsoft/onnxruntime/blob/v1.31.1/ThirdPartyNotices.txt) in onnxruntime-notices.txt |
| Hugging Face Tokenizers.js | tokenizers.mjs | [Apache 2.0](https://github.com/huggingface/tokenizers.js), copied to model/tokenizers-license.txt |

PDF.js is distributed separately under pdfjs/ with its own LICENSE. Project code is MIT-licensed. The combined application does not change the licenses for these resources.
