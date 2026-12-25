import { cp, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { buildModel } from "./model-assets.js";

// Publish an allowlist only. Secrets, local API code and tests stay out of Pages.
const output = join(import.meta.dirname, "dist");
await rm(output, { recursive: true, force: true });
await mkdir(join(output, "pdfjs"), { recursive: true });
for (const file of [
  "index.html",
  "styles.css",
  "app.js",
  "references.js",
  "locale.js",
  "zotero.js",
  "reader.js",
  "assistant.js",
  "evidence.js",
  "research-data.js",
  "research.js",
  "research-ui.js",
  "research.css",
  "retrieval.js",
  "index-store.js",
  "index-panel.js",
  "synthesis.js",
  "search-worker.js",
  "knowledge.js",
  "citations.js",
  "examples.js",
  "embedding.js",
  "ranking.js",
  "review.js",
  "review-data.js",
  "analysis-protocol.js",
  "report.js",
  "report-data.js",
  "report-export.js",
  "report.css",
  "discovery.css",
  "discovery.js",
  "discovery-data.js",
  "feasibility.js",
  "feasibility-ui.js",
  "feasibility-protocol.js",
  "writing-protocol.js",
  "manuscript-data.js",
  "manuscript-export.js",
  "writing.js",
  "writing.css",
  "projects.js",
  "project-store.js",
  "project-editor.js",
  "project-data.js",
  "projects.css",
  "experiment-ui.js",
  "experiment-input.js",
  "experiment-xlsx.js",
  "experiment-stats.js",
  "experiment-report.js",
  "experiment-chart.js",
  "experiment.css",
  "recall-sample.csv",
  "topics.js",
  "workspace.css",
  "icon.svg",
  "sample.pdf",
  "LICENSE",
]) {
  await cp(file, join(output, file));
}
await cp("node_modules/fflate/esm/browser.js", join(output, "fflate.js"));
await cp("node_modules/fflate/LICENSE", join(output, "fflate-LICENSE.txt"));
await buildModel(output);
for (const path of [
  "build/pdf.min.mjs",
  "build/pdf.worker.min.mjs",
  "build/pdf.renderer.min.mjs",
  "cmaps",
  "standard_fonts",
  "iccs",
  "wasm",
  "LICENSE",
]) {
  await cp(join("node_modules/pdfjs-dist", path), join(output, "pdfjs", path), {
    recursive: true,
  });
}
