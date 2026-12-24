import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

const demo = "/?demo=1";
test("real browser encoder retrieves paraphrases without any external requests or model calls", async ({
  page,
}) => {
  test.setTimeout(75000);
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto(demo);
  const $ = (s) => page.locator(s);
  await expect($(".hit")).toHaveCount(3);
  expect(requests.some((url) => url.includes(".onnx"))).toBeFalsy();
  await $("#query").fill("一周后正确率");
  await $("#query-submit").click();
  await expect($("#query-status")).toContainText("没有匹配");
  await $("#semantic-example").click();
  await expect($(".hit").first()).toContainText("第 7 天", { timeout: 45000 });
  await expect($(".hit-location").first()).toContainText("余弦相似度");
  await expect($(".hit-text").first()).not.toContainText("正确率");
  const assets = requests.filter((url) =>
    url.endsWith("model_quantized.onnx"),
  ).length;
  expect(assets).toBe(1);
  await $("#query-mode").selectOption("semantic");
  await $("#query-submit").click();
  await expect($(".hit").first()).toContainText("第 7 天");
  await $("#query-mode").selectOption("hybrid");
  await $("#query").fill("延迟测验");
  await $("#query-submit").click();
  await expect($(".hit-location").first()).toContainText("关键词 #");
  await expect($(".hit-location").first()).toContainText("余弦相似度");
  expect(
    requests.filter((url) => url.endsWith("model_quantized.onnx")).length,
  ).toBe(1);
  expect(
    requests.filter(
      (url) =>
        !url.startsWith("http://127.0.0.1:4181/") || url.includes("synthesize"),
    ),
  ).toEqual([]);
});
test("asset failure uses keyword fallback and reports it explicitly", async ({
  page,
}) => {
  await page.route("**/model_quantized.onnx", (r) => r.abort());
  await page.goto(demo);
  await expect(page.locator(".hit")).toHaveCount(3);
  await page.selectOption("#query-mode", "semantic");
  await page.click("#query-submit");
  await expect(page.locator("#query-status")).toContainText("模型不可用");
  await expect(page.locator(".hit")).toHaveCount(3);
});
test("large collections fall back to lexical search before downloading weights", async ({
  page,
}) => {
  await page.goto("/");
  const papers = [
    {
      id: "p",
      title: "Many quotes",
      excerpts: Array.from({ length: 161 }, (_, i) => ({
        quote: "Adaptation and change " + i,
        location: "p. " + i,
      })),
    },
  ];
  await page.locator("#import").setInputFiles({
    name: "cards.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 1, papers })),
  });
  await expect(page.locator(".card")).toHaveCount(1);
  await page.click("[data-mode=search]");
  await page.selectOption("#query-mode", "semantic");
  await page.fill("#query", "adaptation");
  await page.click("#query-submit");
  await expect(page.locator("#query-status")).toContainText("超过 160");
  await expect(page.locator(".hit")).toHaveCount(10);
  await page.selectOption("#query-mode", "hybrid");
  await page.fill("#query", "adaptation 157");
  await page.click("#query-submit");
  await expect(page.locator("#query-status")).toContainText(
    "160 个关键词候选",
    { timeout: 25000 },
  );
  await expect(page.locator(".hit")).toHaveCount(10);
});
test("review carries checked passages, jumps to quotations, exports and clears old drafts", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(demo);
  await expect($(".hit")).toHaveCount(3);
  await $(".hit input").last().uncheck();
  const titles = await $(".hit b").allTextContents();
  await $("#to-review").click();
  await expect($(".review-list input:checked")).toHaveCount(2);
  await $("#review-local").click();
  await expect($(".review-paragraph")).toHaveCount(2);
  await $(".jump-review").first().click();
  await expect($(".review-quote mark")).toHaveCount(1);
  const ready = page.waitForEvent("download");
  await $("#review-export").click();
  const text = await readFile(await (await ready).path(), "utf8");
  expect(text).toContain(titles[0]);
  expect(text).not.toContain(titles[2]);
  expect(text).toContain("待人工核对");
  await $("#review-topic").fill("new question");
  await expect($("#review-export")).toHaveCount(0);
  await $(".review-list input:checked").first().uncheck();
  await expect($("#review-local")).toBeDisabled();
  await expect($("#review-prompt")).toHaveValue("");
});
test("review sends only the three snippets and rejects incomplete or wrong citations", async ({
  page,
}) => {
  let sent;
  const $ = (s) => page.locator(s);
  await page.route("**/api/options", (r) =>
    r.fulfill({ json: { provider: "Mock", model: "model" } }),
  );
  const makeReview = (data) => {
    const citations = data.sources.map((s) => ({ id: s.id, quote: s.text }));
    return {
      supported: true,
      claims: [
        { text: "Compare", citations: citations.slice(0, 2) },
        { text: "Transfer", citations: citations.slice(2) },
      ],
      limitation: "Check delays.",
    };
  };
  await page.route("**/api/synthesize", (r) => {
    sent = r.request().postDataJSON();
    return r.fulfill({ json: { reply: JSON.stringify(makeReview(sent)) } });
  });
  await page.goto(demo + "&view=review");
  await expect($("#review-send")).toBeVisible();
  expect(sent).toBeUndefined();
  await $("#review-send").click();
  await expect($(".review-draft")).toContainText("模型综述");
  expect(Object.keys(sent).sort()).toEqual([
    "language",
    "purpose",
    "question",
    "sources",
  ]);
  expect(sent.sources).toHaveLength(3);
  expect(sent.purpose).toBe("review");
  for (const s of sent.sources)
    expect(Object.keys(s).sort()).toEqual(["id", "text"]);
  await page.locator("#research-body details summary").first().click();
  const partial = makeReview(sent);
  partial.claims.pop();
  await $("#review-json").fill(JSON.stringify(partial));
  await $("#review-check").click();
  await expect($("#review-status")).toContainText("未引用");
  await expect($("#review-export")).toHaveCount(0);
  const wrong = makeReview(sent);
  wrong.claims[0].citations[0].quote = sent.sources[2].text;
  await $("#review-json").fill(JSON.stringify(wrong));
  await $("#review-check").click();
  await expect($("#review-status")).toContainText("不符");
});
test("topic graph and review remain navigable across languages and supported widths", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(demo + "&view=topics");
  await expect($(".topic-grid path")).toHaveCount(6);
  await $(".topic-paper").nth(1).click();
  await expect($(".topic-area + .research-panel")).toContainText("第 30 天");
  await $("#topic-citations").click();
  await expect($("#map-focus")).toHaveValue("lesson-2");
  await $("#show-topics").click();
  await $(".topic-link").first().click();
  await expect($(".topic-paper")).toHaveCount(2);
  await $("#topic-compare").click();
  await expect($(".comparison th[scope=col]")).toHaveCount(2);
  for (const lang of ["zh", "en"]) {
    if (lang === "en") await $("#lang").click();
    for (const width of [1672, 1280, 390]) {
      await page.setViewportSize({ width, height: 844 });
      for (const target of [
        "[data-mode=review]",
        "[data-mode=map]",
        "#show-topics",
      ]) {
        await page.click(target);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
      }
    }
  }
});
