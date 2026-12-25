import { test, expect } from "@playwright/test";

const demo = "/?demo=1&view=discover";
const nav = "[data-mode=discover]";
const api = "https://api.crossref.org/works";
const works = ["Delayed recall", "Practice effects"].map((topic, i) => ({
  DOI: "10.1234/memory-" + i,
  title: ["Memory retention: " + topic],
  author: [{ given: "Morgan", family: "Chen" }],
  published: { "date-parts": [[2025]] },
}));
const results = (items = works) => ({ json: { message: { items } } });

// Every external request is intercepted, even when the destination is unexpected.
async function mock(page, reply = () => results()) {
  const sent = [];
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:4181\/)/, async (route) => {
    const request = route.request();
    sent.push(request);
    if (!request.url().startsWith(api + "?")) return route.abort();
    await route.fulfill(await reply(sent.length));
  });
  return sent;
}

test("demo recommendations stay local, fit both languages and isolate external results", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const sent = await mock(page);
  await page.goto(demo);
  await expect($("#discover-seed")).toHaveValue("lesson-1");
  await expect($(".local-work")).toHaveCount(2);
  await $("#discover-seed").selectOption("lesson-2");
  await expect($(".local-work")).toHaveCount(2);
  for (const title of ["一周后的词汇回忆", "从术语记忆到概念迁移"])
    await expect($(".local-work").filter({ hasText: title })).toHaveCount(1);
  for (const lang of ["zh", "en"]) {
    if (lang === "en") await $("#lang").click();
    for (const [width, height] of [
      [1672, 941],
      [1280, 720],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await expect($("#discover-online")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    }
  }
  await $("#discover-query").fill("memory retention");
  expect(sent).toHaveLength(0);
  await $("#discover-online").click();
  await expect($(".remote-work")).toHaveCount(2);
  await expect($("#discover-save")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await $("#switch-library").click();
  await expect($(".remote-work")).toHaveCount(0);
  await expect($(".local-work")).toHaveCount(0);
  await expect($("#total")).toHaveText("0");
  expect(sent).toHaveLength(1);
});

test("an empty library can search by year and import only checked DOI metadata", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const sent = await mock(page);
  await page.goto("/");
  await $(nav).click();
  await $("#discover-query").fill("memory & retention");
  await $("#discover-year").fill("2024");
  expect(sent).toHaveLength(0);
  await $("#discover-online").click();
  await expect($(".remote-work")).toHaveCount(2);
  expect(sent).toHaveLength(1);
  const params = new URL(sent[0].url()).searchParams;
  expect(params.get("query.bibliographic")).toBe("memory & retention");
  expect(params.get("filter")).toBe("from-pub-date:2024-01-01");
  await expect($(".remote-work input:checked")).toHaveCount(0);
  const chosen = $(".remote-work").filter({ hasText: works[1].title[0] });
  const doi = "https://doi.org/" + works[1].DOI;
  await expect(chosen.locator('a[href="' + doi + '"]').first()).toBeVisible();
  await chosen.locator("input[type=checkbox]").check();
  await $("#discover-save").click();
  await expect($("#total")).toHaveText("1");
  await page.reload();
  await expect($(".card")).toHaveCount(1);
  await expect($(".card h3")).toHaveText(works[1].title[0]);
  await expect($(".card .meta")).toContainText("2025");
  await expect($(".card a")).toHaveAttribute("href", doi);
  await expect($(".card blockquote")).toHaveCount(0);
  expect(sent).toHaveLength(1);
});

test("the external query excludes private fields and existing DOIs cannot be added twice", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const sent = await mock(page);
  const papers = [
    {
      id: "seed",
      title: "Private title",
      tags: "Private tag",
      notes: "Private notes",
      quote: "Private quotation",
    },
    {
      id: "existing",
      title: "Older title",
      link: "https://doi.org/10.1234/MEMORY-0",
    },
  ];
  await page.goto("/");
  await $("#import").setInputFiles({
    name: "cards.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 1, papers })),
  });
  await expect($(".card")).toHaveCount(2);
  await $(nav).click();
  await $("#discover-seed").selectOption("seed");
  await $("#discover-query").fill("memory retention");
  expect(sent).toHaveLength(0);
  await $("#discover-online").click();
  await expect($(".remote-work")).toHaveCount(2);
  expect(sent).toHaveLength(1);
  expect(sent[0].method()).toBe("GET");
  expect(sent[0].postData()).toBeNull();
  const params = new URL(sent[0].url()).searchParams;
  expect(params.get("query.bibliographic")).toBe("memory retention");
  expect([...params.keys()].sort()).toEqual([
    "query.bibliographic",
    "rows",
    "select",
  ]);
  expect(decodeURIComponent(sent[0].url())).not.toMatch(
    /private|seed|memory-0/i,
  );
  const duplicate = $(".remote-work").filter({ hasText: works[0].title[0] });
  await expect(duplicate.locator("input[type=checkbox]")).toBeDisabled();
  await $("#discover-query").fill("new topic");
  await expect($(".remote-work")).toHaveCount(0);
  expect(sent).toHaveLength(1);
});

test("a rate limit shows feedback and a manual search recovers without automatic retries", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const sent = await mock(page, (n) =>
    n === 1 ? { status: 429, body: "" } : results(),
  );
  await page.goto("/");
  await $(nav).click();
  await $("#discover-query").fill("memory");
  await $("#discover-online").click();
  await expect.poll(() => sent.length).toBe(1);
  await expect($("#discover-online")).toBeEnabled();
  await expect($("#discover-status")).toHaveText(/\S/);
  await expect($(".remote-work")).toHaveCount(0);
  await $("#discover-online").click();
  await expect($(".remote-work")).toHaveCount(2);
  expect(sent).toHaveLength(2);
});

test("changing the query discards an in-flight response", async ({ page }) => {
  const $ = (s) => page.locator(s);
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const sent = await mock(page, async (n) => {
    if (n === 1) await pending;
    return results([works[n - 1]]);
  });
  await page.goto("/");
  await $(nav).click();
  await $("#discover-query").fill("delayed recall");
  await $("#discover-online").click();
  try {
    await expect.poll(() => sent.length).toBe(1);
    await $("#discover-query").fill("practice effects");
    await $("#discover-online").click();
    await expect($(".remote-work")).toHaveText([/Practice effects/]);
  } finally {
    release();
  }
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );
  await expect($(".remote-work")).toHaveText([/Practice effects/]);
  expect(sent).toHaveLength(2);
});
