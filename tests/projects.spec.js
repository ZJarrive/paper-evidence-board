import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

const writing = "/?demo=1&view=report&write=1";
const projects = "[data-mode=projects]";
const state = (page, value = "saved") =>
  expect(page.locator("#project-save-state")).toHaveAttribute(
    "data-state",
    value,
  );

// Include secondary tabs in the same offline boundary as the editor.
test.beforeEach(async ({ context }) => {
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:4181\/)/, (r) => r.abort());
  await context.route("**/api/**", (r) =>
    r.request().url().endsWith("/api/options")
      ? r.fulfill({ json: { provider: null, model: null } })
      : r.abort(),
  );
});

test("checklist notes start a project and all proposal drafts survive reload and language changes", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(writing);
  await $("#basis-resources").fill("Only two test sessions available.");
  await state(page);
  await $("#plan-resources").selectOption("blocked");
  await $("#write-intro").fill("First question [S1].");
  await $("#write-weeks").fill("");
  await state(page);
  await $("#write-idea").selectOption("1");
  await expect($("#basis-resources")).toHaveValue("");
  await expect($("#write-weeks")).toHaveValue("8");
  await $("#write-intro").fill("Second question.");
  await $("#write-weeks").fill("13");
  await state(page);
  await page.reload();
  await $("#write-idea").selectOption("1");
  await expect($("#write-intro")).toHaveValue("Second question.");
  await expect($("#write-weeks")).toHaveValue("13");
  await $("#lang").click();
  await expect($("html")).toHaveAttribute("lang", "en");
  await $("#write-idea").selectOption("0");
  await expect($("#write-intro")).toHaveValue("First question [S1].");
  await expect($("#write-weeks")).toHaveValue("");
  await expect($("#write-md")).toBeDisabled();
  await expect($("#basis-resources")).toHaveValue(
    "Only two test sessions available.",
  );
  await expect($("#plan-resources")).toHaveValue("blocked");
  await $(projects).click();
  await expect($(".project-card")).toHaveCount(1);
});

test("a checkpoint restores both phase progress and the editable draft only after confirmation", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(writing);
  await $("#write-title").fill("Before checkpoint");
  const phases = $(".phase-done");
  await expect(phases).toHaveCount(4);
  await phases.first().check();
  await state(page);
  await $("#project-checkpoint").click();
  await expect($("#project-restore")).toBeEnabled();
  await expect($("#project-version")).not.toHaveValue("");
  await $("#write-title").fill("Later edit");
  await phases.first().uncheck();
  await phases.last().check();
  await state(page);
  page.once("dialog", (d) => d.dismiss());
  await $("#project-restore").click();
  await expect($("#write-title")).toHaveValue("Later edit");
  await expect(phases.last()).toBeChecked();
  page.once("dialog", (d) => d.accept());
  await $("#project-restore").click();
  await expect($("#write-title")).toHaveValue("Before checkpoint");
  await state(page);
  await page.reload();
  await expect($("#write-title")).toHaveValue("Before checkpoint");
  await expect(phases.first()).toBeChecked();
  await expect(phases.last()).not.toBeChecked();
});

test("project search and deletion respect library isolation and cancellation", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(writing);
  await $("#write-title").fill("Draft for the demo");
  await $("#project-name").fill("Cedar pilot");
  await state(page);
  await $(projects).click();
  await expect($(".project-card")).toContainText("Cedar pilot");
  await $("#project-search").fill("missing-name-xyz");
  await expect($(".project-card:visible")).toHaveCount(0);
  await $("#project-search").fill("Cedar");
  await expect($(".project-card")).toBeVisible();
  await $("#switch-library").click();
  await expect($(".project-card")).toHaveCount(0);
  await $("#switch-library").click();
  await expect($(".project-card")).toHaveCount(1);
  page.once("dialog", (d) => d.dismiss());
  await $(".project-delete").click();
  await $(".project-open").click();
  await expect($("#write-title")).toHaveValue("Draft for the demo");
  await expect($("#project-name")).toHaveValue("Cedar pilot");
  await $(projects).click();
  page.once("dialog", (d) => d.accept());
  await $(".project-delete").click();
  await expect($(".project-card")).toHaveCount(0);
  await page.reload();
  await expect($("#project-search")).toBeVisible();
  await expect($(".project-card")).toHaveCount(0);
});

test("importing a JSON backup restores an independent copy without replacing newer edits", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(writing);
  await $("#write-title").fill("Archived title");
  await $("#basis-data").fill("Check permission with the archive.");
  await state(page);
  await $(projects).click();
  const event = page.waitForEvent("download");
  await $(".project-export").click();
  const file = await event;
  const buffer = await readFile(await file.path());
  expect(file.suggestedFilename()).toMatch(/\.json$/i);
  expect(() => JSON.parse(buffer.toString("utf8"))).not.toThrow();
  await $(".project-open").click();
  await $("#write-title").fill("Revised title");
  await state(page);
  await $(projects).click();
  await $("#project-import").setInputFiles({
    name: "saved.json",
    mimeType: "application/json",
    buffer,
  });
  await expect($(".project-card")).toHaveCount(2);
  await page.reload();
  const titles = [];
  for (const index of [0, 1]) {
    await $(".project-open").nth(index).click();
    await expect($("#basis-data")).toHaveValue(
      "Check permission with the archive.",
    );
    titles.push(await $("#write-title").inputValue());
    await $(projects).click();
  }
  expect(titles.sort()).toEqual(["Archived title", "Revised title"]);
});

test("a stale tab cannot overwrite a newer revision and can save its own copy", async ({
  page,
  context,
}) => {
  await page.goto(writing);
  await page.fill("#write-title", "Shared starting point");
  await state(page);
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.locator("#write-title")).toHaveValue(
    "Shared starting point",
  );
  await page.fill("#write-title", "First tab revision");
  await state(page);
  await other.fill("#write-title", "Stale tab revision");
  await state(other, "conflict");
  await expect(other.locator("#write-title")).toHaveValue("Stale tab revision");
  await other.click("#project-save-copy");
  await state(other);
  await other.reload();
  await expect(other.locator("#write-title")).toHaveValue("Stale tab revision");
  await page.reload();
  await expect(page.locator("#write-title")).toHaveValue("First tab revision");
  await page.click(projects);
  await expect(page.locator(".project-card")).toHaveCount(2);
});

test("storage failure keeps unsaved text in the editor and the previous revision readable", async ({
  page,
  context,
}) => {
  const title = page.locator("#write-title");
  await page.goto(writing);
  await title.fill("Last saved revision");
  await state(page);
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (String(key).startsWith("paper-evidence-board-project-v1-"))
        throw new DOMException("No room", "QuotaExceededError");
      return set.call(this, key, value);
    };
  });
  await title.fill("Local unsaved revision");
  await state(page, "error");
  await expect(title).toHaveValue("Local unsaved revision");
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.locator("#write-title")).toHaveValue(
    "Last saved revision",
  );
  await expect(title).toHaveValue("Local unsaved revision");
});

test("a personal project retains only selected evidence, flags deleted cards and opens without a library", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto("/");
  const quote = "Identical quizzes were administered after seven days.";
  const paper = {
    title: "A recall study",
    id: "trial",
    quote,
    location: "p. 7",
    notes: "Unrelated annotation",
    link: "https://doi.org/10.1234/recall?secret=private",
    excerpts: [{ quote: "Other unselected material", location: "p. 19" }],
  };
  await $("#import").setInputFiles({
    name: "cards.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 1, papers: [paper] })),
  });
  await expect($(".card")).toHaveCount(1);
  await $("[data-mode=report]").click();
  await $("#report-write").click();
  await $("#write-title").fill("Trial plan");
  for (const item of ["data", "method", "resources", "prior"]) {
    await $("#basis-" + item).fill("Reviewed with the study group.");
    await $("#plan-" + item).selectOption("ready");
  }
  await expect($("#plan-summary")).toHaveAttribute("data-state", "ready");
  await $(".report-foot summary").click();
  await $(".report-foot input").first().check();
  await state(page);
  await page.reload();
  await expect($(".report-foot input").first()).toBeChecked();
  await expect($("#project-tools .project-caution")).toHaveCount(0);
  const result = page.waitForEvent("download");
  await $("#project-backup").click();
  const file = await readFile(await (await result).path(), "utf8");
  expect(file).toContain(quote);
  expect(file).not.toMatch(/private|Unrelated annotation|Other unselected/);
  await $("#nav-all").click();
  page.once("dialog", (d) => d.accept());
  await $(".card .danger").click();
  await expect($(".card")).toHaveCount(0);
  await $(projects).click();
  await expect($(".project-card .project-caution")).toContainText("S1");
  await $(".project-open").click();
  await expect($("#project-tools .project-caution")).toContainText("S1");
  await expect($("#write-title")).toHaveValue("Trial plan");
  await expect($("#plan-summary")).toHaveAttribute("data-state", "unknown");
  await $("#write-preview .jump-review").first().click();
  await expect($(".review-list mark")).toHaveText(quote);
  for (const id of ["write-md", "write-tex", "report-md", "plan-export"]) {
    const evt = page.waitForEvent("download");
    await $("#" + id).click();
    const str = await readFile(await (await evt).path(), "utf8");
    expect(str).toMatch(/未匹配/);
    expect(str).toContain(quote);
  }
  await page.reload();
  await expect($("#write-title")).toHaveValue("Trial plan");
  await expect($("#project-tools .project-caution")).toContainText("S1");
});

test("changing a research question starts a distinct project, and a tampered backup never replaces either one", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(writing);
  await $("#write-intro").fill("Initial claim [S1]");
  await state(page);
  const event = page.waitForEvent("download");
  await $("#project-backup").click();
  const backup = JSON.parse(await readFile(await (await event).path(), "utf8"));
  await $("#analysis-question").fill("A new research question");
  await expect($("#writing")).toHaveCount(0);
  await $("#report-local").click();
  await $("#report-write").click();
  await $("#write-title").fill("New work");
  await state(page);
  await $(projects).click();
  await expect($(".project-card")).toHaveCount(2);
  backup.done.extract.findings[0].quote = "Fabricated evidence.";
  await $("#project-import").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect($("#project-feedback.project-alert")).toBeVisible();
  await expect($(".project-card")).toHaveCount(2);
  await $(".project-card")
    .filter({ hasNotText: "A new research question" })
    .locator(".project-open")
    .click();
  await expect($("#write-intro")).toHaveValue("Initial claim [S1]");
});

test("project panels, long titles and editor controls fit the supported screens", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(writing);
  await $("#project-name").fill("ResearchProject".repeat(10));
  await $("#project-checkpoint").click();
  for (const lang of ["zh-CN", "en"]) {
    if (lang === "en") await $("#lang").click();
    for (const [width, height] of [
      [1672, 941],
      [1280, 720],
      [390, 844],
      [600, 800],
    ]) {
      await page.setViewportSize({ width, height });
      await expect($("#write-title")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      await $(projects).click();
      await expect($(".project-open")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      await $(".project-open").click();
    }
  }
});
