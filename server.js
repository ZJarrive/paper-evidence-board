import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { analysisPrompt, checkStage } from "./analysis-protocol.js";
import { planPrompt, checkPlan } from "./feasibility-protocol.js";
import { writingPrompt, checkWriting } from "./writing-protocol.js";
import { prompt, synthesisPrompt } from "./evidence.js";

const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".csv": "text/csv; charset=utf-8",
  ".pdf": "application/pdf",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".onnx": "application/octet-stream",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
};
export function modelFor(env) {
  if (env.PAPER_AI === "off") return null;
  if (env.DEEPSEEK_API_KEY)
    return {
      key: env.DEEPSEEK_API_KEY,
      model: env.DEEPSEEK_MODEL || "deepseek-flash",
      name: "DeepSeek",
      url: "https://api.deepseek.com/chat/completions",
    };
  if (env.OPENAI_API_KEY && env.OPENAI_MODEL)
    return {
      key: env.OPENAI_API_KEY,
      model: env.OPENAI_MODEL,
      name: "OpenAI",
      url: "https://api.openai.com/v1/chat/completions",
    };
  return null;
}
const modelTasks = new Map([
  ["/api/ask", { prompt, deepseek: 900, openai: 1500 }],
  [
    "/api/synthesize",
    { prompt: synthesisPrompt, deepseek: 1900, openai: 2400 },
  ],
  [
    "/api/analyze",
    { prompt: analysisPrompt, check: checkStage, deepseek: 2600, openai: 3200 },
  ],
  [
    "/api/feasibility",
    { prompt: planPrompt, check: checkPlan, deepseek: 900, openai: 1500 },
  ],
  [
    "/api/writing",
    {
      prompt: writingPrompt,
      check: checkWriting,
      deepseek: 1900,
      openai: 2400,
    },
  ],
]);
async function payload(req, limit) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > limit) throw new Error("oversize");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
export function appServer(env = process.env, request = fetch) {
  const provider = modelFor(env);
  let busy = false;
  return http.createServer(async (req, res) => {
    const origin = "http://127.0.0.1:" + req.socket.localPort;
    const send = (code, data) => {
      res.writeHead(code, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      });
      res.end(JSON.stringify(data));
    };
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    if (req.headers.host !== origin.slice(7)) return send(403, {});
    const path = req.url.split("?", 1)[0];
    if (path.startsWith("/api/")) {
      if (
        req.method !== "POST" ||
        req.headers.origin !== origin ||
        req.headers["content-type"] !== "application/json"
      )
        return send(403, {});
      const task = modelTasks.get(path);
      let input;
      try {
        input = await payload(req, task?.check ? 96000 : 32000);
      } catch {
        return send(400, {});
      }
      if (path === "/api/options")
        return send(200, {
          provider: provider?.name || null,
          model: provider?.model || null,
        });
      // Fixed endpoints only. Never accept an upstream URL or credentials from the browser.
      if (path === "/api/zotero") {
        if (
          !Number.isSafeInteger(input?.start) ||
          input.start < 0 ||
          input.start > 1000000
        )
          return send(400, {});
        try {
          const r = await request(
            "http://127.0.0.1:23119/api/users/0/items/top?format=json&v=3&limit=25&start=" +
              input.start,
            { signal: AbortSignal.timeout(12000), redirect: "error" },
          );
          if (!r.ok) return send(502, {});
          const rows = await r.json();
          if (!Array.isArray(rows)) return send(502, {});
          return send(200, rows);
        } catch {
          return send(502, {});
        }
      }
      if (!task) return send(404, {});
      if (!provider) return send(503, {});
      let content;
      try {
        content = task.prompt(input);
      } catch {
        return send(400, {});
      }
      if (busy) return send(429, {});
      busy = true;
      const controller = new AbortController();
      res.on("close", () => controller.abort());
      try {
        const r = await request(provider.url, {
          method: "POST",
          redirect: "error",
          headers: {
            Authorization: "Bearer " + provider.key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: provider.model,
            messages: [
              {
                role: "user",
                content,
              },
            ],
            response_format: { type: "json_object" },
            ...(provider.name === "DeepSeek"
              ? {
                  thinking: { type: "disabled" },
                  max_tokens: task.deepseek,
                }
              : {
                  max_completion_tokens: task.openai,
                  store: false,
                }),
          }),
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(45000),
          ]),
        });
        if (!r.ok) return send(r.status === 429 ? 429 : 502, {});
        const reply = (await r.json()).choices?.[0]?.message?.content;
        if (typeof reply !== "string" || !reply.trim() || reply.length > 12000)
          return send(502, {});
        if (task.check) {
          try {
            return send(200, {
              result: task.check(input, reply),
            });
          } catch (error) {
            return send(422, { error: error.message });
          }
        }
        return send(200, { reply });
      } catch {
        return send(502, {});
      } finally {
        busy = false;
      }
    }
    if (req.method !== "GET" && req.method !== "HEAD") return send(405, {});
    const file = path === "/" ? "/index.html" : path;
    if (!/^\/[a-zA-Z0-9_.\/-]+$/.test(file) || file.includes(".."))
      return send(404, {});
    try {
      const data = await readFile(join(import.meta.dirname, "dist", file));
      res.writeHead(200, {
        "content-type": types[extname(file)] || "application/octet-stream",
        "cache-control": "no-cache",
      });
      res.end(data);
    } catch {
      send(404, {});
    }
  });
}
if (import.meta.main) {
  const port = Number(process.env.PORT || 4180);
  appServer().listen(port, "127.0.0.1", () =>
    console.log("Paper Evidence Board · http://127.0.0.1:" + port + "/"),
  );
}
