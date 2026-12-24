import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

const demo = "/?demo=1&view=report";
const mockResult = ({ stage, sources }) => {
  const ids = sources.map((s) => s.id);
  switch (stage) {
    case "extract":
      return {
        findings: sources.map(({ id, text }) => ({
          id,
          quote: text,
          summary: "Observed score",
          contribution: "Novelty unknown",
        })),
      };
    case "audit":
      return {
        gaps: [
          {
            ids,
            issue: "Missing variance",
            why: "Uncertain estimates",
            check: "Inspect tables",
          },
        ],
      };
    case "design":
      return {
        ideas: [
          {
            gap: 1,
            change: "Replicate",
            hypothesis: "Scores persist",
            test: "Repeat independently",
            criterion: "Scores decline",
          },
        ],
      };
    default:
      throw Error("Unexpected stage");
  }
};

async function model(page, intercept = () => false) {
  const requests = [];
  await page.route("**/api/options", (r) =>
    r.fulfill({ json: { provider: "Mock", model: "Test" } }),
  );
  await page.route("**/api/analyze", async (r) => {
    const data = r.request().postDataJSON();
    requests.push(data);
    if (await intercept(r, data, requests.length)) return;
    await r.fulfill({ json: { result: mockResult(data) } });
  });
  return requests;
}

async function download(page, selector) {
  const event = page.waitForEvent("download");
  await page.click(selector);
  return readFile(await (await event).path(), "utf8");
}

test("local report traces gaps and proposals to quotations and exports reader checks offline", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const outbound = [];
  page.on("request", (r) => {
    if (
      !r.url().startsWith("http://127.0.0.1:4181/") ||
      (r.method() === "POST" && !r.url().endsWith("/api/options"))
    )
      outbound.push(r.url());
  });
  await page.goto(demo);
  await expect($("#report-send")).toBeHidden();
  await expect($(".report-item")).toHaveCount(3);
  const quote = await $(".report-item .review-quote").first().textContent();
  await $(".report-step").nth(1).click();
  await expect($("#report-output")).toContainText("测量时间");
  await $(".report-step").last().click();
  await expect($(".report-item")).toHaveCount(3);
  await expect($("#report-output")).toContainText("反驳条件");
  await $(".report-ref").first().click();
  await expect($(".review-list mark")).toHaveText(quote);
  await expect($(".review-list input").first()).toBeFocused();
  await $(".report-foot summary").click();
  await $(".report-foot input").first().check();
  await $(".report-step").first().click();
  await expect($(".report-foot input").first()).toBeChecked();
  const md = await download(page, "#report-md");
  const html = await download(page, "#report-html");
  for (const report of [md, html]) {
    for (const token of [
      quote,
      "p. 4",
      "虚构",
      "待人工核对",
      "G1",
      "反驳条件",
      "☑",
      "☐",
    ])
      expect(report).toContain(token);
  }
  expect(md).toContain("[S1]");
  expect(html).toContain('href="#S1"');
  expect(html).toContain('id="S1"');
  expect(html).not.toContain("<script");
  await $(".review-list input").last().uncheck();
  await expect($("#report-html")).toHaveCount(0);
  await expect($(".review-list mark")).toHaveCount(0);
  await $("#report-local").click();
  await expect($(".report-item")).toHaveCount(2);
  await expect($(".report-foot input:checked")).toHaveCount(0);
  expect(outbound).toEqual([]);
});

test("review passes the selected papers and edited topic to the report", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto("/?demo=1&view=review");
  await $(".review-list input").first().uncheck();
  await $("#review-topic").fill("Study selection");
  await $("#review-report").click();
  await expect($("#analysis-question")).toHaveValue("Study selection");
  await expect($(".review-list input:checked")).toHaveCount(2);
  const md = await download(page, "#report-md");
  expect(md).not.toContain("p. 4");
  expect(md).toContain("p. 6");
  expect(md).toContain("p. 8");
});

test("search explains duplicate papers instead of silently dropping a matching passage", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const papers = [
    {
      id: "A",
      title: "Single study",
      quote: "Recall was tested in May.",
      location: "p. 1",
      excerpts: [{ quote: "Recall was tested in June.", location: "p. 2" }],
    },
  ];
  await page.goto("/");
  await $("#import").setInputFiles({
    name: "library.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 1, papers })),
  });
  await expect($(".card")).toHaveCount(1);
  await $("[data-mode=search]").click();
  await $("#query").fill("Recall");
  await $("#query-submit").click();
  await expect($(".hit input:checked")).toHaveCount(2);
  await expect($("#search-report")).toBeDisabled();
  await expect($("#report-selection-hint")).toBeVisible();
  await $(".hit input").first().uncheck();
  await expect($("#report-selection-hint")).toBeHidden();
  const selected = await $(".hit-text").last().textContent();
  await $("#search-report").click();
  await expect($(".report-item .review-quote")).toHaveText(selected);
});

test("search preserves the chosen passage and only approved text and checked steps reach the model", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const requests = await model(page);
  const quote = "Practice improved vocabulary retention.";
  const papers = [
    {
      id: "private-id",
      title: "Private title",
      notes: "Private notes",
      quote: "Unselected paragraph.",
      location: "p. 1",
      excerpts: [{ quote, location: "p. 7" }],
    },
    { id: "second", title: "Other title", quote: "No matching words." },
  ];
  await page.goto("/");
  await $("#import").setInputFiles({
    name: "cards.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 1, papers })),
  });
  await expect($(".card")).toHaveCount(2);
  await $("[data-mode=search]").click();
  await $("#query").fill("vocabulary");
  await $("#query-submit").click();
  await expect($(".hit")).toHaveCount(1);
  await $("#search-report").click();
  await expect($(".review-list input:checked")).toHaveCount(1);
  await expect($(".report-item .review-quote")).toHaveText(quote);
  await expect($(".report-item")).toContainText("p. 7");
  await expect($("#analysis-question")).toHaveValue("vocabulary");
  await $("#report-manual summary").click();
  const prompt = await $("#report-prompt").inputValue();
  expect(prompt).toContain(quote);
  expect(prompt).not.toMatch(/private|unselected|other title|p\. 7/i);
  await expect($("#report-send")).toBeVisible();
  expect(requests).toHaveLength(0);
  await $("#report-send").click();
  await expect($("#analysis-status")).toContainText("三个角色均已完成");
  const payload = {
    sources: [{ id: "S1", text: quote }],
    language: "zh",
    question: "vocabulary",
  };
  const expected = [];
  for (const stage of ["extract", "audit", "design"]) {
    expected.push({ ...payload, stage });
    payload[stage] = mockResult({ stage, ...payload });
  }
  expect(requests).toEqual(expected);
  await $("[data-mode=report]").click();
  await $(".report-step").first().click();
  await expect($(".report-item")).toContainText("模型解读");
  const output = await download(page, "#report-md");
  expect(output).toContain("Private title");
  expect(output).not.toMatch(/Private notes|Other title|Unselected|虚构/);
  await $(".review-entry select:visible").first().selectOption("1");
  await expect($("#report-md")).toHaveCount(0);
});

test("manual analysis rejects wrong quotes, unknown citations and mismatched proposal numbers in place", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(demo);
  await $("#analysis-question").fill("Check evidence");
  await $("#report-manual summary").click();
  const paste = async (data) => {
    await $("#report-paste").fill(JSON.stringify(data));
    await $("#report-validate").click();
  };
  const readPrompt = async () =>
    JSON.parse((await $("#report-prompt").inputValue()).split("\n").at(-1));
  const { sources } = await readPrompt();
  const extract = mockResult({ stage: "extract", sources });
  const invalid = structuredClone(extract);
  invalid.findings[0].quote = sources[1].text;
  await paste(invalid);
  await expect($("#analysis-status")).toContainText("不符");
  await expect($(".report-item")).toHaveCount(0);
  await paste(extract);
  expect((await readPrompt()).extract).toEqual(extract);
  const audit = mockResult({ stage: "audit", sources });
  await paste({ gaps: [{ ...audit.gaps[0], ids: ["S9"] }] });
  await expect($("#analysis-status")).toContainText("来源编号");
  await expect($(".report-step").nth(1)).toBeDisabled();
  await paste(audit);
  expect((await readPrompt()).audit).toEqual(audit);
  const design = mockResult({ stage: "design", sources });
  await paste({ ideas: [{ ...design.ideas[0], gap: 2 }] });
  await expect($("#analysis-status")).toContainText("编号对应");
  await expect($("#report-md")).toHaveCount(0);
  await paste(design);
  await expect($("#report-output")).toContainText("Scores decline");
  await expect($("#report-html")).toBeVisible();
  await $("#analysis-question").fill("New question");
  await expect($("#report-html")).toHaveCount(0);
  await expect($(".report-item")).toHaveCount(0);
});

test("model validation failure stops the chain until explicit resume", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const requests = await model(page, async (r, data, n) => {
    if (n !== 2) return false;
    await r.fulfill({ status: 422, json: { error: "reference" } });
    return true;
  });
  await page.goto(demo);
  await $("#report-send").click();
  await expect($("#analysis-status")).toContainText("来源编号");
  await expect($("#report-send")).toContainText("2 次请求");
  await expect($("#report-md")).toHaveCount(0);
  await expect($(".report-step").first()).toBeEnabled();
  expect(requests.map((r) => r.stage)).toEqual(["extract", "audit"]);
  await $("#report-send").click();
  await expect($("#report-md")).toBeVisible();
  expect(requests.map((r) => r.stage)).toEqual([
    "extract",
    "audit",
    "audit",
    "design",
  ]);
  expect(requests[2]).toEqual(requests[1]);
});

test("stopping a pending model call retains checked steps and blocks the next role", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  let release;
  const waiting = new Promise((resolve) => (release = resolve));
  const requests = await model(page, async (r, data) => {
    if (data.stage !== "audit") return false;
    await waiting;
    return false;
  });
  await page.goto(demo);
  await $("#report-send").click();
  try {
    await expect
      .poll(() => requests.map((r) => r.stage))
      .toEqual(["extract", "audit"]);
    await $("#report-stop").click();
  } finally {
    release();
  }
  await expect($("#analysis-status")).toContainText("已停止");
  await expect($("#report-send")).toContainText("2 次请求");
  await expect($(".report-step").first()).toBeEnabled();
  await expect($(".report-step").nth(1)).toBeDisabled();
  await expect($("#report-md")).toHaveCount(0);
  await $("#report-local").click();
  await expect($("#report-md")).toBeVisible();
  expect(requests).toHaveLength(2);
});

test("report, prompts and export controls fit both languages at three viewport sizes", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(demo);
  for (const lang of ["zh", "en"]) {
    if (lang === "en") await $("#lang").click();
    await expect($("#research-title")).toHaveText(
      lang === "en" ? "Reading report" : "论文阅读报告",
    );
    await $("#report-manual summary").click();
    await expect($("#report-prompt")).toBeVisible();
    for (const [width, height] of [
      [1672, 941],
      [1280, 720],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      for (const step of await $(".report-step").all()) {
        await step.click();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
      }
      await expect($("#report-html")).toBeVisible();
    }
  }
});
