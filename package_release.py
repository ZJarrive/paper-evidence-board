"""Package a clean npm run build for Node.js users, without development files."""

import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


def package():
    manifest = json.loads(Path("package.json").read_text(encoding="utf-8"))
    tag = "v" + manifest["version"]
    folder = manifest["name"] + "-" + tag
    archive = Path(folder + ".zip")
    guide = Path("docs/portable.md").read_text(encoding="utf-8")
    runtime = {k: manifest[k] for k in ("name", "version", "private", "type", "license")}
    runtime["scripts"] = {"start": "node server.js"}
    public = Path("dist")
    for required in ["index.html", "app.js", "search-worker.js", "pdfjs/LICENSE",
                     "experiment-ui.js", "fflate.js", "fflate-LICENSE.txt", "recall-sample.csv",
                     "model/model_quantized.onnx", "model/ort-wasm-simd-threaded.wasm",
                     "model/notices/FlagEmbedding.txt"]:
        if not (public / required).is_file():
            raise SystemExit("Run npm run build before packaging.")

    with ZipFile(archive, "w") as output:
        def put(name, data):
            entry = ZipInfo(folder + "/" + name)
            entry.external_attr = 0o100644 << 16
            output.writestr(entry, data, compress_type=ZIP_DEFLATED)

        put("README.md", guide.replace("{{tag}}", tag))
        put("package.json", json.dumps(runtime, indent=2) + "\n")
        for name in ["server.js", "evidence.js", "analysis-protocol.js",
                     "feasibility-protocol.js", "writing-protocol.js", "LICENSE"]:
            put(name, Path(name).read_bytes())
        for file in sorted(public.rglob("*")):
            if file.is_file():
                put(file.as_posix(), file.read_bytes())

    with ZipFile(archive) as result:
        invalid = result.testzip()
        if invalid:
            raise SystemExit("Unreadable packaged file: " + invalid)
        print(archive, len(result.namelist()), "files")


if __name__ == "__main__":
    package()
