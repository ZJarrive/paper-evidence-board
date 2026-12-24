import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

const papers = [
  {
    id: "a",
    title: "Study A",
    link: "10.1234/a",
    quote: "In week one, retrieval improved recall.",
    location: "p. 5",
    notes: "privateannotation",
    tags: "First,Test",
  },
  {
    id: "b",
    title: "Study B",
    link: "10.1234/b",
    quote: "Retrieval took longer at first.",
    location: "Appendix A",
    tags: "Second,Test",
  },
];
async function restore(page, cards = papers) {
  await page.goto("/");
  await page.locator("#import").setInputFiles({
    name: "cards.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 1, papers: cards })),
  });
  await expect(page.locator(".card")).toHaveCount(cards.length);
}
async function download(page, selector) {
  const result = page.waitForEvent("download");
  await page.click(selector);
  return readFile(await (await result).path(), "utf8");
}
const mode = (page, name) => page.click('[data-mode="' + name + '"]');
const query = async (page, text) => {
  await page.fill("#query", text);
  await page.click("#query-submit");
  await expect(page.locator("#query-submit")).toBeEnabled();
};

test("fictional sample is isolated, works in both languages and fits narrow screens", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e));
  await page.goto("/?demo=1");
  const $ = (s) => page.locator(s);
  await expect($(".hit")).toHaveCount(3);
  await $("#synthesis-example").click();
  await expect($(".claim")).toHaveCount(3);
  await expect($("#synthesis-result")).toContainText("预写示例");
  await $(".jump-source").first().click();
  await expect($(".hit input").first()).toBeFocused();
  await expect($(".quote-match")).toHaveCount(1);
  const draft = await download(page, "#synthesis-export");
  expect(draft).toContain("p. 4");
  expect(draft).toContain("虚构样例");
  await $("#lang").click();
  await expect($(".hit")).toHaveCount(3);
  await expect($("#research-title")).toHaveText("Search & ask");
  for (const width of [390, 1280, 1672]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of ["search", "compare", "map"]) {
      await mode(page, name);
      if (name === "search") await expect($(".hit")).toHaveCount(3);
      if (name === "map") await expect($(".map-grid svg path")).toHaveCount(2);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    }
  }
  await $(".map-node").first().click();
  await expect($("#map-focus")).toHaveValue("lesson-3");
  await $("#switch-library").click();
  await expect($(".research-empty")).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("paper-evidence-board-v1")),
  ).toBeNull();
  expect(errors).toEqual([]);
});

test("comparison edits on old cards survive restore, selection and Markdown export", async ({
  page,
}) => {
  await restore(page);
  const $ = (s) => page.locator(s);
  await mode(page, "compare");
  await $(".comparison thead button").first().click();
  await expect($("[name=objective]")).toBeFocused();
  await $("[name=objective]").fill("What changes?");
  await $("[name=method]").fill("Two groups | one task");
  await $("#form button[type=submit]").click();
  await expect($(".comparison")).toContainText("Two groups");
  const md = await download(page, "#compare-export");
  expect(md).toContain("Two groups &#124; one task");
  expect(md).toContain("Appendix A");
  await $(".comparison thead button").last().click();
  await expect($("#compare-export")).toBeDisabled();
  await $("#compare-add").selectOption("b");
  await expect($("#compare-export")).toBeEnabled();
  const saved = JSON.parse(await download(page, "#backup"));
  await page.evaluate(() => localStorage.clear());
  await restore(page, saved.papers);
  await mode(page, "compare");
  await expect($(".comparison")).toContainText("What changes?");
});

test("indexes a real PDF locally, includes page locations, excludes text from backups and clears it", async ({
  page,
}) => {
  await restore(page, [{ id: "pdf", title: "Local handout" }]);
  const $ = (s) => page.locator(s);
  const outbound = [];
  page.on("request", (r) => {
    if (
      !r.url().startsWith("http://127.0.0.1:4181/") ||
      (r.method() === "POST" && !r.url().endsWith("/api/options"))
    )
      outbound.push(r.url());
  });
  await mode(page, "search");
  await $(".index-panel summary").click();
  await expect($("#index-choose")).toBeEnabled();
  await $("#index-file").setInputFiles("sample.pdf");
  await expect($("#index-status")).toContainText("索引已保存");
  await page.reload();
  await mode(page, "search");
  await query(page, "mean difference");
  await expect($(".hit").first()).toContainText("sample.pdf · PDF p. 2");
  await $(".context-open").first().click();
  await expect($(".page-text mark")).toContainText("averaged 8");
  await page.keyboard.press("Escape");
  await expect($(".source-context")).toHaveCount(0);
  const backup = await download(page, "#backup");
  expect(backup).not.toContain("averaged 8");
  expect(backup).not.toContain("indexKey");
  await $(".index-panel summary").click();
  await $("#index-remove").click();
  await expect($("#index-status")).toContainText("已清除");
  await query(page, "mean difference");
  await expect($(".hit")).toHaveCount(0);
  await expect($("#query-status")).toContainText("没有匹配");
  expect(outbound).toEqual([]);
});

test("RAG sends only checked text on a click and invalidates the draft on every change", async ({
  page,
}) => {
  const sent = [];
  await page.route("**/api/options", (r) =>
    r.fulfill({ json: { provider: "DeepSeek", model: "fake" } }),
  );
  await page.route("**/api/synthesize", async (r) => {
    const data = r.request().postDataJSON();
    sent.push(data);
    const source = data.sources[0];
    const answer = {
      supported: true,
      claims: [
        { text: "Draft", citations: [{ id: source.id, quote: source.text }] },
      ],
      limitation: "One passage.",
    };
    await r.fulfill({ json: { reply: JSON.stringify(answer) } });
  });
  await restore(page);
  const $ = (s) => page.locator(s);
  await mode(page, "search");
  await query(page, "privateannotation");
  await expect($(".hit")).toHaveCount(0);
  await query(page, "retrieval");
  await expect($(".hit")).toHaveCount(2);
  await $(".hit input").first().uncheck();
  await expect($("#synthesis-send")).toBeVisible();
  expect(sent).toHaveLength(0);
  const text = await $(".hit-text").last().innerText();
  await $("#synthesis-send").click();
  await expect($("#synthesis-result")).toContainText("待人工核对");
  expect(sent).toEqual([
    { question: "retrieval", language: "zh", sources: [{ id: "S2", text }] },
  ]);
  await $(".hit input").first().check();
  await expect($(".claim")).toHaveCount(0);
  await $(".answer-box summary").click();
  const result = {
    supported: true,
    claims: [{ text: "Draft", citations: [{ id: "S1", quote: text }] }],
    limitation: "One passage.",
  };
  await $("#synthesis-paste").fill(JSON.stringify(result));
  await $("#synthesis-check").click();
  await expect($("#synthesis-status")).toContainText("不符");
  await expect($("#synthesis-export")).toHaveCount(0);
  await $("#synthesis-paste").fill('{"supported":false}');
  await $("#synthesis-check").click();
  await expect($("#synthesis-status")).toContainText("证据不足");
  await $("#query-tag").selectOption("First");
  await expect($(".hit")).toHaveCount(0);
  await query(page, "retrieval");
  await expect($(".hit")).toHaveCount(1);
  await expect($(".hit")).toContainText("Study A");
  expect(sent).toHaveLength(1);
});

test("manual and confirmed Crossref edges are directional, flag changed DOIs and disappear with deleted papers", async ({
  page,
}) => {
  await restore(page);
  let lookups = 0;
  await page.route("https://api.crossref.org/works/**", (r) => {
    lookups++;
    return r.fulfill({
      json: {
        message: {
          DOI: "10.1234/A",
          reference: [{ key: "[2]", DOI: "10.1234/B" }],
        },
      },
    });
  });
  const $ = (s) => page.locator(s);
  await mode(page, "map");
  expect(lookups).toBe(0);
  await $("#map-lookup").click();
  await expect($(".confirm-edge")).toHaveCount(1);
  await expect($(".edge-row")).toHaveCount(0);
  await $(".confirm-edge").click();
  await expect($(".edge-row")).toContainText("Study A → Study B");
  await expect($(".edge-row")).toContainText("Crossref · [2]");
  await $("button.map-node").click();
  await expect($("#map-focus")).toHaveValue("b");
  await $("#map-target").selectOption("a");
  await $("#map-location").fill("p. 14");
  await $("#map-save").click();
  await expect($(".edge-row")).toHaveCount(2);
  await expect($(".edge-row").last()).toContainText("手动记录 · p. 14");
  await page.reload();
  await mode(page, "map");
  await expect($(".edge-row")).toHaveCount(2);
  await $(".remove-edge").first().click();
  await $("#nav-all").click();
  await $(".card").filter({ hasText: "Study B" }).getByText("编辑").click();
  await $("#link").fill("10.1234/other");
  await $("#form button[type=submit]").click();
  await mode(page, "map");
  await expect($(".edge-row")).toContainText("DOI 有变");
  await $("#nav-all").click();
  page.once("dialog", (d) => d.accept());
  await $(".card").filter({ hasText: "Study B" }).getByText("删除").click();
  await expect($(".card")).toHaveCount(1);
  expect(
    JSON.parse(await download(page, "#backup")).papers[0].references,
  ).toEqual([]);
  expect(lookups).toBe(1);
});

test("select at most five of ten results and block generation without evidence", async ({
  page,
}) => {
  await restore(
    page,
    Array.from({ length: 12 }, (_, i) => ({
      id: "item-" + i,
      title: "Paper " + i,
      quote: "Shared keyword from study " + i,
    })),
  );
  await mode(page, "search");
  await query(page, "keyword");
  const checks = page.locator(".hit input");
  await expect(checks).toHaveCount(10);
  await checks.nth(3).check();
  await checks.nth(4).check();
  await expect(checks.nth(5)).toBeDisabled();
  for (let i = 0; i < 5; i++) await checks.nth(i).uncheck();
  await expect(checks.nth(5)).toBeEnabled();
  await page.locator(".answer-box summary").click();
  await expect(page.locator("#synthesis-check")).toBeDisabled();
  await expect(page.locator("#synthesis-prompt")).toHaveValue("");
  await checks.nth(9).check();
  const prompt = await page.locator("#synthesis-prompt").inputValue();
  expect(
    JSON.parse(prompt.split("\n").at(-1)).sources.map((s) => s.id),
  ).toEqual(["S10"]);
});

test("confirm multiple DOI matches from one request, with no writes for unconfirmed links", async ({
  page,
}) => {
  await restore(page, [
    ...papers,
    { id: "c", title: "Study C", link: "10.1234/c" },
  ]);
  let calls = 0;
  await page.route("https://api.crossref.org/works/**", (r) => {
    calls++;
    return r.fulfill({
      json: {
        message: {
          DOI: "10.1234/a",
          reference: [{ DOI: "10.1234/b" }, { DOI: "10.1234/c" }],
        },
      },
    });
  });
  await mode(page, "map");
  await page.click("#map-lookup");
  const choices = page.locator(".confirm-edge");
  await expect(choices).toHaveCount(2);
  await choices.first().click();
  await expect(choices).toHaveCount(1);
  await expect(page.locator(".edge-row")).toHaveCount(1);
  await choices.first().click();
  await expect(page.locator(".edge-row")).toHaveCount(2);
  expect(calls).toBe(1);
});

test("deleting a card removes the local index even if the same backup is restored", async ({
  page,
}) => {
  const data = [{ id: "doc", title: "Reading" }];
  await restore(page, data);
  await mode(page, "search");
  await page.locator(".index-panel summary").click();
  await expect(page.locator("#index-choose")).toBeEnabled();
  await page.locator("#index-file").setInputFiles("sample.pdf");
  await expect(page.locator("#index-status")).toContainText("索引已保存");
  // Reproduce an interrupted cleanup deterministically, without delaying navigation.
  const oldKey = await page.evaluate(() => {
    const key = JSON.parse(localStorage.getItem("paper-evidence-board-v1"))[0]
      .indexKey;
    indexedDB.open = () => {
      throw Error("Storage unavailable during deletion");
    };
    return key;
  });
  expect(oldKey).toBeTruthy();
  await page.click("#nav-all");
  page.once("dialog", (d) => d.accept());
  await page.locator(".card .danger").click();
  await expect(page.locator(".card")).toHaveCount(0);
  await restore(page, [{ ...data[0], indexKey: oldKey }]);
  const restoredKey = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("paper-evidence-board-v1"))[0].indexKey,
  );
  expect(restoredKey).not.toBe(oldKey);
  await mode(page, "search");
  await query(page, "mean difference");
  await expect(page.locator(".hit")).toHaveCount(0);
  await expect(page.locator(".index-panel summary")).toContainText("0 / 1");
  await expect
    .poll(() =>
      page.evaluate(async () => (await import("/index-store.js")).indexedIds()),
    )
    .toEqual([]);
});

test("long titles stay in the PDF and citation selectors at all supported widths", async ({
  page,
}) => {
  await restore(page, [
    papers[0],
    { ...papers[1], title: "Multi-document retrieval ".repeat(24) },
  ]);
  for (const width of [390, 1280, 1672]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of ["search", "map"]) {
      await mode(page, name);
      if (name === "search") await page.locator(".index-panel summary").click();
      await expect(
        page.locator(name === "search" ? "#index-paper" : "#map-target"),
      ).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    }
  }
});
