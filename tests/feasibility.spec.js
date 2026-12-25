import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
const demo = "/?demo=1&view=report&plan=1";
const save = async (page) => {
  const result = page.waitForEvent("download");
  await page.click("#plan-export");
  return readFile(await (await result).path(), "utf8");
};
async function mock(page, handler) {
  const requests = [];
  await page.route("**/api/options", (route) =>
    route.fulfill({ json: { provider: "Mock", model: "Reviewer" } }),
  );
  await page.route("**/api/feasibility", async (route) => {
    const data = route.request().postDataJSON();
    requests.push(data);
    const result = {
      sourceId: data.sources[0].id,
      quote: data.sources[0].quote,
      factor: "resources",
      concern: "Too short",
      next: "Adjust timeline",
      stop: "Follow-up unavailable",
    };
    if (handler) await handler(result, requests.length);
    await route.fulfill({ json: { result } });
  });
  return requests;
}

test("standalone plan is scoped to the report and keeps assessments separate by gap", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(demo);
  await expect($("#plan")).toBeVisible();
  await expect($("#plan-send")).toBeHidden();
  await expect($("#plan-summary")).toHaveAttribute("data-state", "unknown");
  await $("#plan-data").selectOption("ready");
  await expect($(".factor-card").first()).toContainText("请补充具体依据");
  await $("#basis-data").fill("已获匿名数据使用许可");
  await $("#plan-resources").selectOption("blocked");
  await $("#basis-resources").fill("只剩两周");
  await expect($("#plan-summary")).toHaveAttribute("data-state", "blocked");
  const md = await save(page);
  expect(md).toMatch(/虚构教学样例.*存在阻碍/);
  expect(md).toContain("p. 4");
  expect(md).toContain("一周后的词汇回忆");
  expect(md).toContain("只剩两周");
  await $("#plan-idea").selectOption("1");
  await expect($("#basis-resources")).toHaveValue("");
  await expect($("#plan-summary")).toHaveAttribute("data-state", "unknown");
  await $("#plan-idea").selectOption("0");
  await expect($("#basis-resources")).toHaveValue("只剩两周");
  await $(".plan-scope button").first().click();
  await expect($(".review-list mark")).toContainText("第 7 天");
  await $(".report-step").last().click();
  await expect($("#plan-resources")).toHaveValue("blocked");
  await $("#analysis-question").fill("different question");
  await expect($("#plan")).toHaveCount(0);
  await $("#report-local").click();
  await $("#plan-open").click();
  await expect($("#basis-resources")).toHaveValue("");
});
test("recording prior work adds only an identifier and still needs a comparison", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const urls = [];
  await page.route("https://api.crossref.org/**", (r) => {
    urls.push(r.request().url());
    return r.fulfill({
      json: {
        message: { items: [{ title: ["Example"], DOI: "10.1234/abc" }] },
      },
    });
  });
  await page.goto(demo);
  await $("#basis-data").fill("Private materials");
  await $("#plan-related summary").click();
  await $("#prior-query").fill("memory");
  expect(urls).toHaveLength(0);
  await $("#prior-online").click();
  await $(".remote-work button").click();
  expect(urls).toHaveLength(1);
  expect(urls[0]).not.toContain("Private");
  await expect($("#basis-prior")).toHaveValue("10.1234/abc");
  for (const name of ["data", "method", "resources", "prior"]) {
    await $("#plan-" + name).selectOption("ready");
    if (name !== "prior")
      await $("#basis-" + name).fill("Documented basis for " + name);
  }
  await expect($("#plan-summary")).toHaveAttribute("data-state", "unknown");
  await $("#basis-prior").fill("10.1234/abc\n对照研究使用的量尺不同");
  await expect($("#plan-summary")).toHaveAttribute("data-state", "ready");
});
test("AI advice is optional, quotation checked and cleared after an edit", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const requests = await mock(page, (r, n) => {
    if (n === 2) r.quote = "fake quote";
  });
  await page.goto(demo);
  await $("#plan-resources").selectOption("blocked");
  await $("#basis-resources").fill("14 days");
  expect(requests).toHaveLength(0);
  await $("#plan-send").click();
  await expect($("#plan-review")).toContainText("Adjust timeline");
  await expect($("#plan-summary")).toHaveAttribute("data-state", "blocked");
  expect(requests[0].checks.resources).toEqual({
    state: "blocked",
    note: "14 days",
  });
  expect(JSON.stringify(requests)).not.toMatch(
    /教学组|location|locator|paperId/,
  );
  expect(await save(page)).toContain("Adjust timeline");
  await $("#basis-resources").fill("11 days");
  await expect($("#plan-review")).toBeEmpty();
  await $("#plan-send").click();
  await expect($("#plan-feedback")).toContainText("未通过核对");
  await expect($("#plan-review")).toBeEmpty();
  expect(await save(page)).not.toContain("Adjust timeline");
  expect(requests).toHaveLength(2);
});
test("switching proposals cancels review, saved notes survive language changes and stay in their library", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  let release;
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  const calls = await mock(page, () => wait);
  await page.goto(demo);
  await $("#basis-method").fill("test note");
  await $("#plan-send").click();
  try {
    await expect.poll(() => calls.length).toBe(1);
    await $("#plan-idea").selectOption("2");
  } finally {
    release();
  }
  await expect($("#plan-review")).toBeEmpty();
  await expect($("#basis-method")).toHaveValue("");
  await $("#plan-idea").selectOption("0");
  await expect($("#plan-review")).toBeEmpty();
  await $("#lang").click();
  await expect($("#basis-method")).toHaveValue("test note");
  await expect($("#plan-review")).toBeEmpty();
  await $("#switch-library").click();
  await expect($("#plan")).toHaveCount(0);
  expect(calls).toHaveLength(1);
});
test("long evidence and plan controls fit desktop and mobile in both languages", async ({
  page,
}) => {
  await page.goto(demo);
  for (const lang of ["zh", "en"]) {
    if (lang === "en") await page.click("#lang");
    await page.click("#plan-related summary");
    for (const [width, height] of [
      [1672, 941],
      [1280, 720],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(page.locator("#plan-export")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    }
  }
});
