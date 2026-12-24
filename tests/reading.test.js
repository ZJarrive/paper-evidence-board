import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { paperFields, extractLines } from "../reader.js";
import { checkAnswer, prompt } from "../evidence.js";
import { zoteroPaper, citationFor } from "../zotero.js";
import { duplicateIndex } from "../references.js";
import { appServer, modelFor } from "../server.js";

const passage =
  "The retrieval group averaged 8 out of 10.\nThe rereading group averaged 6 out of 10.";
const request = {
  question: "What was the mean score?",
  passage,
  language: "en",
};
const answer = {
  supported: true,
  answer: "Eight.",
  limitation: "Small sample.",
  quote: "The retrieval group averaged 8 out of 10.",
};
test("metadata candidates require a DOI label or resolver and avoid guessing the publication year", () => {
  const fields = paperFields(
    { Author: " Research team ", Title: "Field note" },
    "doi: 10.1010/ABC. \n 2020",
    "draft.pdf",
  );
  assert.deepEqual(fields, {
    authors: "Research team",
    title: "Field note",
    link: "10.1010/abc",
  });
  assert.deepEqual(paperFields({}, "Unrelated 10.1040/test", "draft.pdf"), {
    title: "draft",
    authors: "",
    link: "",
  });
  assert.equal(
    extractLines([
      { str: "研究" },
      { type: "begin" },
      { str: "方法", hasEOL: true },
      { str: "分组" },
    ]),
    "研究方法\n分组",
  );
});
test("AI requires a continuous exact quote apart from whitespace", () => {
  const checked = checkAnswer(
    JSON.stringify({ ...answer, quote: "8 out of 10. The rereading group" }),
    passage,
  );
  assert.equal(checked.quote, "8 out of 10. The rereading group");
  assert.throws(
    () =>
      checkAnswer(
        JSON.stringify({
          ...answer,
          quote: "The retrieval group averaged 9 out of 10.",
        }),
        passage,
      ),
    /unmatched/,
  );
  assert.throws(
    () => checkAnswer(JSON.stringify({ ...answer, quote: "10." }), passage),
    /unmatched/,
  );
  assert.throws(
    () => checkAnswer('{"supported":false}', passage),
    /insufficient/,
  );
  assert.throws(() => checkAnswer("No result", passage), /invalid/);
  assert.throws(
    () => prompt({ ...request, passage: "x".repeat(6001) }),
    /invalid/,
  );
});
test("CSL metadata retains author structure and venue but omits notes and passages", () => {
  const raw = {
    title: "Example",
    type: "article-journal",
    author: [{ family: "Li", given: "Min" }, { literal: "Team A" }],
    issued: { "date-parts": [[2023, 6, 1]] },
    DOI: "10.1234/ABC",
    "container-title": "Methods",
    note: "private",
  };
  const row = zoteroPaper(raw, "file");
  assert.equal(row.authors, "Min Li; Team A");
  const output = citationFor({
    ...row,
    id: "demo",
    quote: "private",
    notes: "private",
  });
  assert.equal(output.DOI, "10.1234/abc");
  assert.equal(output["container-title"], "Methods");
  assert.deepEqual(output.author, raw.author);
  assert.deepEqual(output.issued, { "date-parts": [[2023]] });
  assert.doesNotMatch(JSON.stringify(output), /private/);
  assert.deepEqual(citationFor({ ...row, authors: "Changed" }).author, [
    { literal: "Changed" },
  ]);
});
test("Zotero keys are scoped by library and prevent repeat imports without year or DOI", () => {
  const entry = {
    key: "A23BC456",
    data: {
      itemType: "book",
      title: "Reading",
      creators: [{ creatorType: "author", name: "Team" }],
      tags: [{ tag: "Notes" }],
    },
  };
  const record = zoteroPaper(entry, "groups/15");
  const index = duplicateIndex([record]);
  assert.equal(record.tags, "Notes");
  assert.equal(index.find({ ...record, title: "Updated" }), record);
  assert.equal(index.find(zoteroPaper(entry, "groups/19")), undefined);
  assert.equal(
    zoteroPaper({ data: { title: "Note", itemType: "note" } }, "users/12"),
    null,
  );
});
async function withServer(t, responder) {
  const server = appServer({ DEEPSEEK_API_KEY: "placeholder" }, responder);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  return (path, input = {}, headers = {}) =>
    fetch(origin + "/api/" + path, {
      method: "POST",
      headers: { "content-type": "application/json", origin, ...headers },
      body: JSON.stringify(input),
    });
}
test("model API uses fixed destinations and strips extra fields and upstream metadata", async (t) => {
  let last;
  const call = await withServer(t, (url, options) => {
    last = { url, body: JSON.parse(options.body) };
    return Response.json({
      id: "omitted",
      choices: [{ message: { content: JSON.stringify(answer) } }],
    });
  });
  const config = await (await call("options")).json();
  assert.deepEqual(config, { provider: "DeepSeek", model: "deepseek-flash" });
  const result = await (
    await call("ask", {
      ...request,
      notes: "private",
      file: "private",
      url: "https://example.org",
    })
  ).json();
  assert.deepEqual(result, { reply: JSON.stringify(answer) });
  assert.equal(last.url, "https://api.deepseek.com/chat/completions");
  assert.doesNotMatch(
    JSON.stringify(last.body),
    /private|placeholder|example\.org/,
  );
  assert.equal(
    modelFor({
      PAPER_AI: "off",
      OPENAI_API_KEY: "placeholder",
      OPENAI_MODEL: "model",
    }),
    null,
  );
  assert.equal(
    modelFor({ OPENAI_API_KEY: "placeholder", OPENAI_MODEL: "model" }).url,
    "https://api.openai.com/v1/chat/completions",
  );
});
test("unexpected origins, invalid inputs and model failures do not expose credentials", async (t) => {
  let calls = 0;
  const call = await withServer(t, () => {
    calls++;
    return new Response("secret provider error", { status: 401 });
  });
  assert.equal(
    (await call("ask", request, { origin: "https://example.com" })).status,
    403,
  );
  assert.equal(
    (await call("ask", request, { "content-type": "text/plain" })).status,
    403,
  );
  assert.equal((await call("ask", { ...request, passage: "" })).status, 400);
  assert.equal(
    (await call("ask", { ...request, passage: "x".repeat(33000) })).status,
    400,
  );
  assert.equal(calls, 0);
  const result = await call("ask", request);
  assert.equal(result.status, 502);
  assert.deepEqual(await result.json(), {});
  assert.equal(calls, 1);
});
test("desktop read is limited to a local paged Zotero GET", async (t) => {
  let endpoint;
  const call = await withServer(t, (url, options) => {
    endpoint = url;
    assert.equal(options.method, undefined);
    assert.equal(options.redirect, "error");
    return Response.json([]);
  });
  assert.equal((await call("zotero", { start: -1 })).status, 400);
  assert.deepEqual(await (await call("zotero", { start: 25 })).json(), []);
  assert.equal(
    endpoint,
    "http://127.0.0.1:23119/api/users/0/items/top?format=json&v=3&limit=25&start=25",
  );
});
