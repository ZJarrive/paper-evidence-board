import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { zipSync, strToU8 } from "fflate";

const lab = "/?view=lab",
  demo = "/?demo=1&view=lab";
test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:4181\/)/, (r) => r.abort());
  await page.route("**/api/**", (r) =>
    r.request().url().endsWith("/api/options")
      ? r.fulfill({ json: { provider: null } })
      : r.abort(),
  );
});
async function download(page, id) {
  const job = page.waitForEvent("download");
  await page.click(id);
  return readFile(await (await job).path());
}
const input = (page, csv, name = "measure.csv") =>
  page
    .locator("#lab-file")
    .setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(csv) });

test("the teaching example exports the plotted estimates and re-evaluates both comparison directions", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(demo);
  await expect($("#lab-text")).toContainText("p = 0.0007");
  await expect($("#lab-text")).toContainText("-1.50");
  await expect($("#lab-text")).toContainText("虚构");
  await expect($("#lab-stats tbody tr")).toHaveCount(2);
  const svg = (await download(page, "#lab-svg")).toString();
  expect(svg).toContain("B − A");
  expect(svg).toContain("-1.50");
  const png = await download(page, "#lab-png");
  expect(png.toString("ascii", 1, 4)).toEqual("PNG");
  expect(png.readUInt32BE(16)).toBe(2040);
  const md = (await download(page, "#lab-md")).toString();
  expect(md).toContain("SHA-256");
  expect(md).toContain("-2.28");
  expect(md).toContain("0.0007");
  await $("#lab-a").selectOption("检索练习");
  await expect($("#lab-md")).toHaveCount(0);
  await $("#lab-b").selectOption("重读");
  await expect($("#lab-text")).toContainText("1.50");
  await expect($("#lab-text")).toContainText("[0.72, 2.28]");
  await $("#lab-method").selectOption("paired");
  await expect($("#lab-text")).toContainText("p = 0.0961");
  await $("#lab-method").selectOption("describe");
  await expect($("#lab-text")).not.toContainText("p =");
  await $("#lab-clear").click();
  await expect($("#lab-results")).toHaveCount(0);
});

test("a personal CSV stays local, reports physical exclusion lines and never exports unselected cells", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const posts = [];
  page.on("request", (r) => {
    if (r.method() === "POST" || !r.url().startsWith("http://127.0.0.1:4181/"))
      posts.push(r.url());
  });
  await page.goto(lab);
  await input(
    page,
    "arm,score,notes\nA,5,PRIVATE_ROW\nA,9,Y\nB,8,A\nB,10,A\nB,,x\nB,unknown,x\nX,1,n",
    "unshared-id.csv",
  );
  await expect($("#lab-text")).toContainText("CSV");
  await $("#lab-method").selectOption("welch");
  await expect($("#lab-text")).toContainText("排除 3 行");
  await $("#lab-inspect summary").click();
  await $("#lab-excluded").check();
  await expect($("#lab-rows tbody tr")).toHaveCount(3);
  await expect($("#lab-rows tbody tr td:first-child")).toHaveText([
    "6",
    "7",
    "8",
  ]);
  const md = (await download(page, "#lab-md")).toString();
  expect(md).not.toMatch(/PRIVATE_ROW|unshared-id/);
  await $("#lang").click();
  await expect($("#lab-text")).toContainText("excluded 3");
  await page.reload();
  await expect($("#lab-results")).toHaveCount(0);
  expect(posts).toEqual([]);
});

test("malformed CSV, bad workbook and invalid selections cannot leave old exports in view", async ({
  page,
}) => {
  await page.goto(demo);
  await expect(page.locator("#lab-md")).toBeEnabled();
  for (const [name, data] of [
    ["bad.xlsx", "not a zip"],
    ["demo.xls", "binary"],
    ["short.csv", "x,x\n1,2"],
    ["open.csv", 'a,b\n"1,2'],
  ]) {
    await input(page, data, name);
    await expect(page.locator("#lab-status")).toHaveText(/\S/);
    await expect(page.locator("#lab-md")).toHaveCount(0);
  }
  await input(page, "before,after\n1,1\n2,2\n3,3");
  await expect(page.locator("#lab-md")).toBeVisible();
  await page.selectOption("#lab-method", "paired");
  await expect(page.locator("#lab-results")).toContainText("标准误");
  await expect(page.locator("#lab-text")).not.toContainText("p =");
  await page.selectOption("#lab-first", "1");
  await expect(page.locator("#lab-md")).toHaveCount(0);
});

test("XLSX switches visible sheets, preserves sparse cells and refuses cached formula and date values", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  const sheet = (v) =>
    '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>After</t></is></c></row><row r="2"><c r="A2"><v>3</v></c>' +
    v +
    '</row><row r="4"><c r="A4"><v>4</v></c><c r="B4"><v>5</v></c></row><row r="5"><c r="A5"><v>5</v></c></row></sheetData></worksheet>';
  const files = {
    "xl/workbook.xml":
      '<workbook xmlns:r="urn:rel"><sheets>' +
      ["Data", "Formula", "Date", "Hidden"]
        .map(
          (name, i) =>
            '<sheet name="' +
            name +
            '" r:id="r' +
            i +
            '" ' +
            (i === 3 ? 'state="hidden"' : "") +
            "/>",
        )
        .join("") +
      "</sheets></workbook>",
    "xl/_rels/workbook.xml.rels":
      "<Relationships>" +
      [0, 1, 2, 3]
        .map(
          (i) =>
            '<Relationship Id="r' +
            i +
            '" Type="test/worksheet" Target="worksheets/s' +
            i +
            '.xml"/>',
        )
        .join("") +
      "</Relationships>",
    "xl/sharedStrings.xml": "<sst><si><t>Before</t></si></sst>",
    "xl/styles.xml":
      '<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>',
    "xl/worksheets/s0.xml": sheet('<c r="B2"><v>7</v></c>'),
    "xl/worksheets/s1.xml": sheet('<c r="B2"><f>A2+1</f><v>4</v></c>'),
    "xl/worksheets/s2.xml": sheet('<c r="B2" s="1"><v>45180</v></c>'),
  };
  const buffer = Buffer.from(
    zipSync(
      Object.fromEntries(
        Object.entries(files).map(([path, s]) => [path, strToU8(s)]),
      ),
    ),
  );
  await page.goto(lab);
  await $("#lab-file").setInputFiles({
    name: "book.xlsx",
    mimeType: "application/octet-stream",
    buffer,
  });
  await expect($("#lab-sheet option")).toHaveCount(3);
  await expect($("#lab-text")).toContainText("6.00");
  await $("#lab-method").selectOption("paired");
  await expect($("#lab-text")).toContainText("2.50");
  await $("#lab-inspect summary").click();
  await $("#lab-excluded").check();
  await expect($("#lab-rows tbody tr td:first-child")).toHaveText("5");
  for (const index of ["1", "2"]) {
    await $("#lab-sheet").selectOption(index);
    await expect($("#lab-warning")).toContainText("公式");
    await expect($("#lab-text")).toHaveCount(0);
  }
});

test("results stay with the chosen proposal, survive export and can be restored after replacement", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto(demo);
  await expect($("#lab-attach")).toBeDisabled();
  await $("#lab-confirm").check();
  await $("#lab-attach").click();
  await expect($("#write-results")).toContainText("0.0007");
  await page.reload();
  await expect($("#write-preview")).toContainText("0.0007");
  for (const id of ["#write-md", "#write-tex"]) {
    const text = (await download(page, id)).toString();
    expect(text).toContain("0.0007");
    expect(text).toContain("SHA-256");
  }
  await $("#write-idea").selectOption("1");
  await expect($("#write-remove-result")).toHaveCount(0);
  await expect($("#write-preview")).not.toContainText("0.0007");
  await $("#write-idea").selectOption("0");
  await $("#write-lab").click();
  await expect($("#lab-project")).toHaveValue(/^[0-9a-f-]{36}$/);
  await $("#lab-confirm").check();
  await $("#lab-method").selectOption("paired");
  await expect($("#lab-confirm")).not.toBeChecked();
  await $("#lab-confirm").check();
  page.once("dialog", (d) => d.accept());
  await $("#lab-attach").click();
  await expect($("#write-results")).toContainText("0.0961");
  page.once("dialog", (d) => d.accept());
  await $("#project-restore").click();
  await expect($("#write-results")).toContainText("0.0007");
  page.once("dialog", (d) => d.accept());
  await $("#write-remove-result").click();
  await expect($("#write-preview")).not.toContainText("0.0007");
  await expect($("#project-save-state")).toHaveAttribute("data-state", "saved");
  await page.reload();
  await expect($("#write-remove-result")).toHaveCount(0);
});
test("the editor opens an empty analysis for personal projects and backs up aggregates only", async ({
  page,
}) => {
  const $ = (s) => page.locator(s);
  await page.goto("/");
  await $("#import").setInputFiles({
    name: "library.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        papers: [
          {
            id: "p",
            title: "A study",
            quote: "Scores were recorded after seven days.",
            location: "p. 4",
          },
        ],
      }),
    ),
  });
  await expect($(".card")).toHaveCount(1);
  await $("[data-mode=report]").click();
  await $("#report-write").click();
  await $("#write-title").fill("Personal title");
  await $("#write-lab").click();
  await expect($("#lab-format")).toBeVisible();
  await input(
    page,
    "day7,day30,person\n1,3,PRIVATE1\n2,5,PRIVATE2\n3,6,PRIVATE3",
    "PRIVATE.csv",
  );
  await $("#lab-method").selectOption("paired");
  await expect($("#lab-text")).toContainText("2.67");
  await $("#lab-confirm").check();
  await $("#lab-attach").click();
  await expect($("#write-title")).toHaveValue("Personal title");
  await expect($("#write-results")).toContainText("2.67");
  const json = (await download(page, "#project-backup")).toString();
  expect(json).not.toMatch(/PRIVATE|person|"rows"/);
  expect(json).toContain('"experiment"');
  expect(json).toContain("day30");
  await page.reload();
  await expect($("#write-results")).toContainText("2.67");
  await $("#write-lab").click();
  await expect($("#lab-format")).toBeVisible();
  await expect($("#lab-text")).toHaveCount(0);
  await input(
    page,
    "day7,day30,person\n1,3,PRIVATE1\n2,5,PRIVATE2\n3,6,PRIVATE3",
    "renamed.csv",
  );
  await expect($("#lab-method")).toHaveValue("paired");
  await expect($("#lab-replay")).toContainText("复算摘要均与上次一致");
  await $("#lab-method").selectOption("describe");
  await expect($("#lab-replay")).not.toContainText("复算摘要均与上次一致");
  await input(
    page,
    "day7,day30,person\n1,3,PRIVATE1\n2,5,PRIVATE2\n3,8,PRIVATE3",
    "PRIVATE.csv",
  );
  await expect($("#lab-replay")).toContainText("指纹不同");
  await expect($("#lab-method")).toHaveValue("describe");
});
test("charts fit the panel on phone, compact desktop and desktop in both languages", async ({
  page,
}) => {
  await page.goto(demo);
  for (const [width, height] of [
    [1672, 941],
    [1280, 720],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    for (let i = 0; i < 2; i++) {
      const chart = page.locator(".lab-chart svg:visible");
      await expect(chart).toHaveCount(1);
      await expect(chart).toContainText("-1.50");
      const fits = await page
        .locator(".lab-chart")
        .evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth + 1 &&
            document.documentElement.scrollWidth <= window.innerWidth + 1,
        );
      expect(fits).toBe(true);
      await page.locator("#lang").click();
    }
  }
});
