import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("real PDF parsing, search, layout and multi-page excerpts work on a phone", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const requests = [];
  page.on("request", (r) => requests.push(r));
  await page.setViewportSize({ width: 390, height: 844 });
  await $("#pdf-open").click();
  await $("#pdf-file").setInputFiles("sample.pdf");
  await expect($("#pdf-text")).toHaveValue(/40 students/);
  await expect($("#pdf-count")).toHaveText("/ 2");
  await $("#pdf-find").fill("mean difference");
  await $("#pdf-search").click();
  await expect($("#pdf-page")).toHaveValue("2");
  await $("#clip-selection").click();
  await expect($("#clip")).toHaveValue(/mean difference/i);
  await $("#clip").fill("Claim nowhere in this PDF.");
  await expect($("#pdf-use")).toBeDisabled();
  await $("#clip").fill("The retrieval group averaged 8 out of 10.");
  await $("#pdf-view").click();
  await expect($("#page-image canvas")).toBeVisible();
  expect(
    await $("#reader").evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBeTruthy();
  await $("#pdf-use").click();
  await expect($("[name=title]")).toHaveValue(
    "Does retrieval practice improve recall?",
  );
  await expect($("[name=location]")).toHaveValue("sample.pdf · PDF p. 2");
  await $("#pdf-more").click();
  await $("#pdf-prev").click();
  await expect($("#pdf-page")).toHaveValue("1");
  await $("#clip").fill(
    "A ten-question quiz measured recall seven days later.",
  );
  await $("#pdf-use").click();
  await expect($("#extra-quotes")).toContainText("PDF p. 1");
  await $("#form button[type=submit]").click();
  await page.reload();
  await expect($(".card blockquote")).toHaveCount(2);
  await $("#search").fill("ten-question");
  await expect($("#count")).toContainText("1");
  const download = page.waitForEvent("download");
  await $("#markdown").click();
  const notes = await readFile(await (await download).path(), "utf8");
  expect(notes).toContain("PDF p. 1");
  expect(notes).toContain("PDF p. 2");
  expect(
    requests.every(
      (r) =>
        r.method() === "GET" && r.url().startsWith("http://127.0.0.1:4181/"),
    ),
  ).toBeTruthy();
});
test("failed PDF loads leave unsaved edits untouched", async ({ page }) => {
  await page.click("#add");
  await page.fill("[name=title]", "Draft");
  await page.click("#pdf-more");
  await page
    .locator("#pdf-file")
    .setInputFiles({
      name: "bad.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("bad data"),
    });
  await expect(page.locator("#pdf-status")).toContainText("无法读取");
  await expect(page.locator("#pdf-body")).toBeHidden();
  await page.click("#pdf-close");
  await expect(page.locator("[name=title]")).toHaveValue("Draft");
});
test("offline prompt workflow refuses invented evidence and only appends a verified draft on request", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await $("#add").click();
  await $("[name=title]").fill("Study");
  await $("[name=notes]").fill("Original personal notes");
  await $("[name=location]").fill("Page 7");
  await $("[name=quote]").fill("The group finished in 8 days.");
  await $("#ai-open").click();
  await expect($("#ai-manual")).toHaveAttribute("open", "");
  await expect($("#ai-send")).toBeHidden();
  expect(await $("#ai-prompt").inputValue()).not.toContain(
    "Original personal notes",
  );
  const result = {
    supported: true,
    answer: "8 days",
    limitation: "One group",
    quote: "The group finished in 6 days.",
  };
  await $("#ai-json").fill(JSON.stringify(result));
  await $("#ai-check").click();
  await expect($("#ai-status")).toContainText("引文与原文不符");
  await expect($("#ai-apply")).toBeHidden();
  result.quote = "The group finished in 8 days.";
  await $("#ai-json").fill(JSON.stringify(result));
  await $("#ai-check").click();
  await expect($("#ai-result")).toBeVisible();
  await expect($("[name=notes]")).toHaveValue("Original personal notes");
  await $("#ai-apply").click();
  await expect($("[name=notes]")).toHaveValue(
    /Original personal notes[\s\S]*待核对[\s\S]*Page 7/,
  );
  await expect($("#total")).toHaveText("0");
  await $("#form button[type=submit]").click();
  await page.reload();
  await expect($(".note")).toContainText("One group");
});
test("model sends only selected evidence after a click and invalidates stale answers", async ({
  page,
}) => {
  let asks = 0;
  await page.route("**/api/options", (r) =>
    r.fulfill({ json: { provider: "Example", model: "demo" } }),
  );
  await page.route("**/api/ask", (r) => {
    asks++;
    const body = r.request().postDataJSON();
    expect(Object.keys(body).sort()).toEqual([
      "language",
      "passage",
      "question",
    ]);
    expect(body.passage).toBe("This is a test passage.");
    return r.fulfill({
      json: {
        reply: JSON.stringify({
          supported: true,
          quote: body.passage,
          answer: "A test.",
          limitation: "Example only.",
        }),
      },
    });
  });
  await page.click("#add");
  await page.fill("[name=quote]", "This is a test passage.");
  await page.click("#ai-open");
  await expect(page.locator("#ai-send")).toBeVisible();
  expect(asks).toBe(0);
  await page.click("#ai-send");
  await expect(page.locator("#ai-result")).toBeVisible();
  await page.fill("#ai-question", "New question");
  await expect(page.locator("#ai-result")).toBeHidden();
  expect(asks).toBe(1);
});
test("English persists without changing stored reading states or titles", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.setViewportSize({ width: 320, height: 700 });
  await $("#demo").click();
  await $("#lang").click();
  await expect($("html")).toHaveAttribute("lang", "en");
  await expect($(".card h3")).toContainText("示例");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await $("[name=status]").selectOption({ label: "Finished" });
  await page.getByRole("button", { name: "Save paper" }).click();
  await page.reload();
  await expect($(".card .badge")).toHaveText("Finished");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await $("#lang").click();
  await expect($(".card .badge")).toHaveText("已读完");
});
test("CSL import previews duplicates, respects selection, preserves metadata in exports", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const item = {
    title: "A paper",
    type: "article-journal",
    author: [{ literal: "A team" }],
    issued: { "date-parts": [[2025]] },
    DOI: "10.1050/x",
    "container-title": "Test Journal",
    note: "private",
  };
  await $("#zotero-open").click();
  await $("#z-file").setInputFiles({
    name: "records.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify([item, item, { title: "Different" }])),
  });
  await expect($("#z-status")).toContainText("可导入 2 条");
  await expect($("#total")).toHaveText("0");
  await $("#z-preview input").last().uncheck();
  await $("#z-save").click();
  await expect($("#total")).toHaveText("1");
  await page.reload();
  await $("#zotero-open").click();
  const pending = page.waitForEvent("download");
  await $("#z-export").click();
  const metadata = JSON.parse(
    await readFile(await (await pending).path(), "utf8"),
  );
  expect(metadata).toHaveLength(1);
  expect(metadata[0]).toMatchObject({
    "container-title": "Test Journal",
    DOI: item.DOI,
    author: item.author,
  });
  expect(metadata[0]).not.toHaveProperty("note");
});
test("public library paging ignores non-papers and deduplicates across pages and re-imports", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const item = { key: "ABCD1234", data: { itemType: "book", title: "Online" } };
  await page.route("https://api.zotero.org/**", (route) => {
    const url = new URL(route.request().url());
    expect(url.pathname).toBe("/groups/123/items/top");
    const first = url.searchParams.get("start") === "0";
    const rows = first
      ? [
          item,
          ...Array(24).fill({ data: { itemType: "note", title: "Ignored" } }),
        ]
      : [
          item,
          { key: "B2345678", data: { itemType: "book", title: "Second" } },
        ];
    return route.fulfill({ json: rows });
  });
  await $("#zotero-open").click();
  await $("#z-source").selectOption("groups");
  await $("#z-id").fill("123");
  await $("#z-load").click();
  await $("#z-more").click();
  await expect($("#z-status")).toContainText("可导入 2 条");
  await $("#z-save").click();
  await expect($("#total")).toHaveText("2");
  await $("#zotero-open").click();
  await $("#z-load").click();
  await expect($("#z-status")).toContainText("可导入 0 条");
  await expect($("#z-save")).toBeDisabled();
});
