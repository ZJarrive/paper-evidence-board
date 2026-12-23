import test from "node:test";
import assert from "node:assert/strict";
import {
  getDoi,
  referenceURL,
  findDuplicate,
  previewBibtex,
  crossrefFields,
} from "../references.js";

test("DOI resolver URLs, typed identifiers and escaped slashes match", () => {
  assert.equal(
    getDoi("https://dx.doi.org/10.1234%2FABC?ref=search"),
    "10.1234/abc",
  );
  assert.equal(referenceURL("doi: 10.1234/ABC"), "https://doi.org/10.1234/abc");
  assert.equal(referenceURL("javascript:alert(1)"), null);
  assert.equal(getDoi("https://example.org/10.1234/abc"), "");
  assert.equal(getDoi("https://doi.org/%xx"), "");
});

test("preserves commas inside titles and skips non-bibliographic entries", () => {
  const rows = previewBibtex(
    String.raw`
    % @article{skip,title="example"}
    @string{n = "a"} @comment{just a test}
    @article{a, title={{DNA}, tools \& tips}, year=2024, author="Lin, S. and Wang, J.", doi="10.2345/AbC"}
    @inproceedings(b, title = "A " # "second, example", url={https://example.net/a}, year={2020})
    @article{c, title={Incomplete}
  `,
    [],
  );
  assert.equal(rows.length, 3);
  assert.equal(rows[0].paper.title, "DNA, tools & tips");
  assert.equal(rows[0].paper.authors, "Lin, S.；Wang, J.");
  assert.equal(rows[0].paper.link, "10.2345/abc");
  assert.equal(rows[1].paper.title, "A second, example");
  assert.equal(rows[1].paper.year, "2020");
  assert.ok(rows[2].reason);
});

test("detects duplicates in both library and batch, and respects different DOIs", () => {
  const library = [
    { title: "Deep Learning", year: "2015", link: "10.1038/nature14539" },
  ];
  assert.equal(
    findDuplicate({ title: "deep  learning", year: "2015", link: "" }, library),
    library[0],
  );
  assert.equal(
    findDuplicate(
      { title: "Deep Learning", year: "2015", link: "10.1234/other" },
      library,
    ),
    undefined,
  );
  const rows = previewBibtex(
    '@article{a,title="Alias",doi="https://doi.org/10.1038/NATURE14539"} @book{b,title={B},year={2001}} @book{c,title={B},year={2001}}',
    library,
  );
  assert.equal(rows.filter((row) => row.paper).length, 1);
  assert.equal(library.length, 1);
});

test("maps Crossref dates and author teams without inventing missing metadata", () => {
  const fields = crossrefFields({
    title: ["Observation"],
    author: [{ name: "Project team" }, { family: "Lin", given: "J." }],
    issued: { "date-parts": [[2020, 4]] },
  });
  assert.deepEqual(fields, {
    title: "Observation",
    authors: "Project team, J. Lin",
    year: "2020",
  });
  assert.deepEqual(crossrefFields({}), { title: "", authors: "", year: "" });
});
