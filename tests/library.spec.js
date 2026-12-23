import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("a stale editor cannot replace changes from another tab", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await other.goto("/");
  await page.locator("#add").click();
  await page.locator("[name=title]").fill("Local draft");
  await other.locator("#demo").click();
  await expect(other.locator("#total")).toHaveText("1");
  await page.locator("#form button[type=submit]").click();
  await expect(page.locator("#form-error")).toContainText("其他页面更新");
  await expect(page.locator("[name=title]")).toHaveValue("Local draft");
  await other.reload();
  await expect(other.locator(".card h3")).toContainText("示例");
});

test("preview a file, skip duplicates, and persist only the confirmed entries", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#bib-open").click();
  const entries =
    "@article{a,title={New research},doi={10.1234/a}} @article{b,title={Other},doi={10.1234/A}} @book{c,year=2020}";
  await page.locator("#bib-file").setInputFiles({
    name: "papers.bib",
    mimeType: "text/plain",
    buffer: Buffer.from(entries),
  });
  await expect(page.locator("#bib-status")).toContainText(
    "可导入 1 条，跳过 2 条",
  );
  await expect(page.locator("#total")).toHaveText("0");
  await page.locator("#bib-text").fill(entries + " ");
  await expect(page.locator("#bib-save")).toBeDisabled();
  await page.locator("#bib-check").click();
  await page.locator("#bib-save").click();
  await page.reload();
  await expect(page.locator(".card h3")).toHaveText("New research");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.locator("#bib-open").click();
  await page.locator("#bib-text").fill(entries);
  await page.locator("#bib-check").click();
  await expect(page.locator("#bib-save")).toBeDisabled();
});

test("DOI lookup is explicit and keeps manual edits; a duplicate requires confirmation", async ({
  page,
}) => {
  let requests = 0;
  await page.route("https://api.crossref.org/**", async (route) => {
    requests++;
    expect(decodeURIComponent(route.request().url())).toBe(
      "https://api.crossref.org/works/10.1038/nature14539",
    );
    await route.fulfill({
      json: {
        message: {
          DOI: "10.1038/nature14539",
          title: ["Deep learning"],
          author: [{ name: "Imported" }],
          published: { "date-parts": [[2015, 5]] },
        },
      },
    });
  });
  await page.locator("#add").click();
  await page.locator("#link").fill("https://doi.org/10.1038/nature14539");
  await page.locator("[name=authors]").fill("My attribution");
  expect(requests).toBe(0);
  await page.locator("#lookup").click();
  await expect(page.locator("[name=year]")).toHaveValue("2015");
  await expect(page.locator("[name=title]")).toHaveValue("Deep learning");
  await expect(page.locator("[name=authors]")).toHaveValue("My attribution");
  expect(requests).toBe(1);
  await page.locator("#form button[type=submit]").click();
  await page.locator("#add").click();
  await page.locator("#link").fill("10.1038/NATURE14539");
  await page.locator("[name=title]").fill("Alternate notes");
  await page.locator("#form button[type=submit]").click();
  await expect(page.locator("#form-error")).toContainText("可能重复");
  await page.locator("#allow-duplicate").check();
  await page.locator("#form button[type=submit]").click();
  await expect(page.locator("#total")).toHaveText("2");
});

test("manual work survives a failed metadata request and storage failure", async ({
  page,
}) => {
  await page.route("https://api.crossref.org/**", (route) => route.abort());
  await page.locator("#add").click();
  await page.locator("[name=title]").fill("Draft");
  await page.locator("#link").fill("10.1234/not-found");
  await page.locator("#lookup").click();
  await expect(page.locator("#lookup-status")).toContainText("手动录入");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("No room", "QuotaExceededError");
    };
  });
  await page.locator("#form button[type=submit]").click();
  await expect(page.locator("#form-error")).toContainText("保存失败");
  await expect(page.locator("[name=title]")).toHaveValue("Draft");
  await expect(page.locator("#total")).toHaveText("0");
});

test("v1 data round-trips through editing, filtering, Markdown and backup", async ({
  page,
}) => {
  const data = {
    version: 1,
    papers: [
      {
        id: "legacy",
        title: "Old paper",
        year: "2021",
        updated: 1,
        quote: "First line\nSecond line",
        location: "p. 4",
      },
    ],
  };
  await page.locator("#import").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await page.getByRole("button", { name: "编辑" }).click();
  await page.locator("[name=status]").selectOption("已读完");
  await page.locator("[name=notes]").fill("My note");
  await page.locator("#form button[type=submit]").click();
  await page.locator("#search").fill("My note");
  await expect(page.locator("#done")).toHaveText("1");
  await expect(page.locator(".card")).toHaveCount(1);
  const markdown = page.waitForEvent("download");
  await page.locator("#markdown").click();
  const written = await readFile(await (await markdown).path(), "utf8");
  expect(written).toContain("> First line\n> Second line");
  expect(written).toContain("p. 4");
  const backup = page.waitForEvent("download");
  await page.locator("#backup").click();
  const restored = JSON.parse(
    await readFile(await (await backup).path(), "utf8"),
  );
  expect(restored.papers[0]).toMatchObject({
    id: "legacy",
    notes: "My note",
    status: "已读完",
  });
});
