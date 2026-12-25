import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

const plan = "/?demo=1&view=report&plan=1";
const writing = "/?demo=1&view=report&write=1";

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:4181\/)/, (r) => r.abort());
  await page.route("**/api/**", (r) =>
    r.request().url().endsWith("/api/options")
      ? r.fulfill({ json: { provider: null, model: null } })
      : r.abort(),
  );
});

async function download(page, type) {
  const result = page.waitForEvent("download");
  await page.click("#write-" + type);
  const file = await result;
  expect(file.suggestedFilename()).toMatch(new RegExp("\\." + type + "$"));
  return readFile(await file.path(), "utf8");
}

test("a proposal becomes a local draft with a four-phase schedule and cited Markdown", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const requests = [];
  page.on("request", (r) => {
    if (
      !r.url().startsWith("http://127.0.0.1:4181/") ||
      (r.method() === "POST" && !r.url().endsWith("/api/options"))
    )
      requests.push(r.url());
  });
  await page.goto(plan);
  await $("#write-open").click();
  await expect($("#writing")).toBeVisible();
  await expect($("#write-weeks")).toHaveValue("8");
  const phases = $(".write-phase");
  await expect(phases).toHaveCount(4);
  const initial = await phases.allTextContents();
  await $("#write-weeks").fill("12");
  await expect.poll(() => phases.allTextContents()).not.toEqual(initial);
  await expect(phases).toHaveCount(4);
  const edits = {
    title: "Delayed recall pilot",
    sample: "Volunteer learners",
    comparison: "Practice versus rereading",
    outcome: "Correct answers",
    analysis: "Compare changes over time",
    intro: "Published estimates vary by task [S1].",
    methods: "Use matched assessments at both visits.",
  };
  for (const [key, value] of Object.entries(edits))
    await $("#write-" + key).fill(value);
  await expect($("#write-preview")).toContainText(edits.title);
  await expect($("#write-preview")).toContainText("Published estimates");
  const cited = $("#write-preview p").filter({
    hasText: "Published estimates",
  });
  await expect(cited.locator("button")).toHaveText("S1");
  await expect($("#write-preview")).toContainText(edits.methods);
  await expect($("#write-preview")).toContainText(/结果/);
  const md = await download(page, "md");
  expect(md).toContain("Published estimates vary by task [S1](#s1).");
  expect(md).toContain("### S1");
  for (const token of [
    edits.title,
    edits.sample,
    edits.comparison,
    edits.outcome,
    edits.analysis,
    edits.methods,
    "G1",
    "S1",
    "p. 4",
    "第 7 天",
    "虚构",
  ])
    expect(md).toContain(token);
  expect(requests).toEqual([]);
});

test("invalid weeks and unknown source IDs block both exports until corrected", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(writing);
  await expect($("#writing")).toBeVisible();
  async function blocked() {
    await expect($("#write-status")).toHaveText(/\S/);
    for (const type of ["md", "tex"])
      await expect($("#write-" + type)).toBeDisabled();
  }
  for (const value of ["3", "53", "4.5", ""]) {
    await $("#write-weeks").fill(value);
    await blocked();
  }
  for (const value of ["4", "52"]) {
    await $("#write-weeks").fill(value);
    await expect($("#write-md")).toBeEnabled();
  }
  const intro = await $("#write-intro").inputValue();
  await $("#write-intro").fill("Unrelated claim [S99].");
  await blocked();
  await $("#write-intro").fill(intro);
  for (const type of ["md", "tex"])
    await expect($("#write-" + type)).toBeEnabled();
});

test("resource changes reach both exports and user input cannot inject TeX commands", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(writing);
  await $("#write-title").fill("Pilot #1 & cost 20% \\input{fake.tex}");
  await $("#write-methods").fill("Compare group_A to group_B. \\end{document}");
  await $("#plan-resources").selectOption("blocked");
  await expect($("#plan-summary")).toHaveAttribute("data-state", "blocked");
  const md = await download(page, "md");
  const tex = await download(page, "tex");
  for (const draft of [md, tex]) {
    expect(draft).toContain("存在阻碍");
    expect(draft).toContain("Pilot");
  }
  expect(tex).toContain("\\documentclass");
  expect(tex).toContain("\\begin{document}");
  expect(tex).toContain("\\hypertarget{source-S1}");
  expect(tex.match(/\\end\{document\}/g)).toHaveLength(1);
  expect(tex).not.toContain("\\input{fake.tex}");
});

test("switching gaps preserves only their own edits and replacing the question removes the draft", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(writing);
  async function choose(value) {
    await $("#plan-idea").selectOption(value);
    if (!(await $("#writing").isVisible())) await $("#write-open").click();
  }
  await $("#write-title").fill("First proposal title");
  await $("#write-weeks").fill("14");
  await choose("1");
  await expect($("#write-title")).not.toHaveValue("First proposal title");
  await expect($("#write-weeks")).toHaveValue("8");
  await $("#write-title").fill("Second proposal title");
  const second = await download(page, "md");
  expect(second).toContain("G2");
  expect(second).not.toContain("First proposal title");
  await choose("0");
  await expect($("#write-title")).toHaveValue("First proposal title");
  await expect($("#write-weeks")).toHaveValue("14");
  await $("#analysis-question").fill("Different question");
  await expect($("#writing")).toHaveCount(0);
  await expect($("#write-md")).toHaveCount(0);
});

test("a personal draft uses only the selected passage and stays apart from the demo", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const quote = "Recall was measured a week after practice.";
  const papers = [
    {
      id: "paper",
      title: "Selected study",
      quote,
      location: "p. 15",
      notes: "Personal annotation",
      excerpts: [{ quote: "Excluded passage.", location: "p. 23" }],
    },
  ];
  await page.goto("/");
  await $("#import").setInputFiles({
    name: "library.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 1, papers })),
  });
  await expect($(".card")).toHaveCount(1);
  await page.goto(writing);
  await $("#write-title").fill("Demo only draft");
  await $("#switch-library").click();
  await $("#plan-open").click();
  await $("#write-open").click();
  await expect($("#write-title")).not.toHaveValue("Demo only draft");
  for (const type of ["md", "tex"]) {
    const draft = await download(page, type);
    expect(draft).toContain(quote);
    expect(draft).toContain("p. 15");
    expect(draft).not.toMatch(
      /Personal annotation|Excluded passage|Demo only draft|虚构教学样例/,
    );
  }
});

test("the writing controls and long preview fit all three viewports in both languages", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(plan);
  for (const lang of ["zh-CN", "en"]) {
    if (lang === "en") await $("#lang").click();
    await expect($("html")).toHaveAttribute("lang", lang);
    await $("#write-open").click();
    await $("#write-title").fill("LongStudyName".repeat(7));
    for (const [width, height] of [
      [1672, 941],
      [1280, 720],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await expect($("#write-preview")).toBeVisible();
      await expect($("#write-tex")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    }
  }
});

function adviceFor({ sources }) {
  return {
    sourceId: sources[0].id,
    quote: sources[0].quote,
    comparison: "Compare rereading with recall practice.",
    outcome: "Measure delayed recall.",
    analysis: "Estimate the group contrast.",
    intro: "A pilot could clarify how delay influences recall.",
    methods: "Use parallel groups with matched testing intervals.",
  };
}

async function mockWriting(page, respond) {
  const calls = [];
  await page.route("**/api/options", (r) =>
    r.fulfill({ json: { provider: "Mock", model: "Writer" } }),
  );
  await page.route("**/api/writing", async (r) => {
    const data = r.request().postDataJSON();
    calls.push(data);
    const result = adviceFor(data);
    await respond?.(result);
    await r.fulfill({ json: { result } });
  });
  return calls;
}

test("writing requests omit edits and private checks, and only accepted fields carry a model disclosure", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const calls = await mockWriting(page);
  await page.goto(writing);
  const original = "My own introduction.";
  await $("#write-intro").fill(original);
  await $("#write-title").fill("Personal draft title");
  await $("#basis-resources").fill("Private budget notes");
  const methods = await $("#write-methods").inputValue();
  await $("#write-help > summary").click();
  await expect($("#write-send")).toBeVisible();
  expect(calls).toHaveLength(0);
  await $("#write-send").click();
  await expect($("#apply-intro")).toBeVisible();
  expect(calls).toHaveLength(1);
  const [data] = calls;
  expect(Object.keys(data).sort()).toEqual([
    "gap",
    "idea",
    "language",
    "question",
    "sources",
  ]);
  expect(data.sources.map((s) => s.id)).toEqual(data.gap.ids);
  for (const s of data.sources)
    expect(Object.keys(s).sort()).toEqual(["id", "quote"]);
  expect(JSON.stringify(data)).not.toMatch(
    /My own introduction|Personal draft title|Private budget notes/,
  );
  const result = adviceFor(data);
  await expect($("#write-suggestions .review-quote")).toHaveText(result.quote);
  await $("#write-suggestions .jump-review").click();
  await expect($(".review-list mark")).toHaveText(result.quote);
  await expect($("#write-intro")).toHaveValue(original);
  await expect($("#write-preview")).not.toContainText(result.intro);
  await $("#apply-intro").click();
  await expect($("#write-intro")).toHaveValue(result.intro);
  await expect($("#write-methods")).toHaveValue(methods);
  for (const type of ["md", "tex"]) {
    const draft = await download(page, type);
    expect(draft).toContain(result.intro);
    expect(draft).toMatch(/模型建议.*引言/);
    expect(draft).not.toContain(result.methods);
    expect(draft).not.toContain("Private budget notes");
  }
  await $("#undo-intro").click();
  await expect($("#write-intro")).toHaveValue(original);
  const restored = await download(page, "md");
  expect(restored).toContain(original);
  expect(restored).not.toContain("模型建议");
  expect(calls).toHaveLength(1);
});

test("manual suggestions require a matching quotation and a later edit protects the writer's text", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(writing);
  await $("#write-methods").fill("Original draft.");
  await $("#basis-method").fill("Private checklist note");
  await $("#write-help > summary").click();
  await $("#write-manual > summary").click();
  const prompt = await $("#write-prompt").inputValue();
  expect(prompt).not.toMatch(/Original draft|Private checklist note/);
  const advice = adviceFor(JSON.parse(prompt.split("\n").at(-1)));
  const paste = async (reply) => {
    await $("#write-paste").fill(JSON.stringify(reply));
    await $("#write-validate").click();
  };
  await paste({ ...advice, quote: "An invented quotation." });
  await expect($("#write-feedback")).toHaveText(/\S/);
  await expect($("#write-suggestions")).toBeEmpty();
  await expect($("#write-methods")).toHaveValue("Original draft.");
  await paste({
    ...advice,
    intro: "第 7 天与第 30 天是否可比？第 90 天有数据吗？",
  });
  const note = $("#write-suggestions .write-review");
  await expect(note).toContainText("30 · 含相同数字的摘录");
  await expect(note).toContainText("90 · 所选摘录中未找到");
  await expect(note.locator("button")).toHaveText("S2");
  await note.locator("button").click();
  await expect($(".review-list mark")).toContainText("第 30 天");
  await expect($("#write-intro")).not.toHaveValue(/90/);
  await $("#apply-methods").click();
  await expect($("#write-methods")).toHaveValue(advice.methods);
  await $("#write-methods").fill("Reviewed and rewritten.");
  await expect($("#undo-methods")).toHaveCount(0);
  const md = await download(page, "md");
  expect(md).toContain("Reviewed and rewritten.");
  expect(md).toMatch(/模型建议.*方法/);
});

test("a mislabeled quotation from the writing endpoint leaves the draft untouched", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const calls = await mockWriting(page, (result) => {
    result.sourceId = "S2";
  });
  await page.goto(writing);
  await $("#write-help > summary").click();
  const original = await $("#write-intro").inputValue();
  await $("#write-send").click();
  await expect.poll(() => calls.length).toBe(1);
  await expect($("#write-send")).toBeEnabled();
  await expect($("#write-feedback")).toHaveText(/\S/);
  await expect($("#write-suggestions")).toBeEmpty();
  await expect($("#write-intro")).toHaveValue(original);
  expect(await download(page, "md")).not.toContain("模型建议");
  expect(calls).toHaveLength(1);
});
