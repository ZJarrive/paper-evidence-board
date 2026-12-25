import { test } from "node:test";
import assert from "node:assert/strict";
import { parseWorks, recommend, suggestedQuery } from "../discovery-data.js";
import { examples } from "../examples.js";

const works = (...items) => parseWorks({ message: { items } });
const item = {
  title: ["  Learning with <i>retrieval</i>  practice  "],
  author: [{ name: "Team" }, null, { given: "J.", family: "Li" }],
  published: { "date-parts": [[2024, 6]] },
  DOI: "10.1234/PRACTICE",
  URL: "https://example.org/private",
  abstract: "Not selected evidence",
};

test("Crossref projects only card metadata and deduplicates resolver and bare DOIs", () => {
  assert.deepEqual(
    works(
      item,
      { ...item, DOI: "https://doi.org/10.1234/practice?ref=search" },
      { ...item, DOI: "10.1234/other" },
    ),
    ["10.1234/practice", "10.1234/other"].map((link) => ({
      title: "Learning with retrieval practice",
      authors: "Team, J. Li",
      year: "2024",
      link,
    })),
  );
});

test("malformed records and invalid or oversized identifiers do not become suggestions", () => {
  assert.deepEqual(parseWorks({ message: { items: {} } }), []);
  assert.deepEqual(
    works(
      null,
      { ...item, title: "Wrong shape" },
      { ...item, title: [{}] },
      { ...item, title: ["\n"] },
      ...[
        "",
        "javascript:alert(1)",
        "10.1234/..",
        "10.1234/x\u0000",
        "10.1234/\uD800",
        "10.1234/" + "x".repeat(3000),
      ].map((DOI) => ({ ...item, DOI })),
    ),
    [],
  );
  const [paper] = works({
    ...item,
    author: { given: "Unusable" },
    published: { "date-parts": [[0]] },
    issued: { "date-parts": [[2023]] },
  });
  assert.equal(paper.year, "2023");
  assert.equal(paper.authors, "");
});

test("ranking explains title and tag matches, counts each term once and filters unknown years", () => {
  const [a] = works(item);
  const b = { title: "Practice practice", tags: "PRACTICE", year: "2021" };
  const c = { title: "Another study", tags: "Retrieval，记忆" };
  const papers = [b, c, a];
  const hits = recommend("RETRIEVAL practice practice", papers);
  assert.deepEqual(
    hits.map((r) => r.paper),
    [a, b, c],
  );
  assert.deepEqual(hits[1].matched, ["practice"]);
  assert.match(hits[0].reason, /题名.*retrieval/);
  assert.match(hits[2].reason, /标签.*retrieval/);
  assert.deepEqual(recommend("记忆", papers)[0].matched, ["记忆"]);
  assert.deepEqual(
    recommend("retrieval practice", papers, { fromYear: 2024 }),
    [hits[0]],
  );
  assert.deepEqual(papers, [b, c, a]);
});

test("local discovery follows both citation directions and ignores stale DOI links", () => {
  const seed = {
    id: "seed",
    title: "Attention",
    link: "10.1234/a",
    references: [
      { id: "earlier", origin: "manual" },
      { id: "unlisted", origin: "manual" },
    ],
  };
  const earlier = { id: "earlier", title: "Networks" };
  const newer = {
    id: "newer",
    title: "Sequences",
    link: "10.1234/b",
    references: [
      { id: seed.id, origin: "crossref", from: "10.1234/b", to: "10.1234/a" },
    ],
  };
  const similar = { id: "similar", title: "Attention mechanisms" };
  const papers = [seed, earlier, newer, similar];
  const options = { seedId: "seed" };
  const hits = recommend("", papers, options);
  assert.deepEqual(
    hits.map((r) => r.paper),
    [earlier, newer, similar],
  );
  assert.match(hits[0].reason, /被起点文献引用/);
  assert.match(hits[1].reason, /引用起点文献/);
  newer.link = "10.1234/changed";
  assert.deepEqual(
    recommend("", papers, options).map((r) => r.paper),
    [earlier, similar],
  );
  assert.equal(recommend("sequences", papers, options)[0].linked, false);
  assert.deepEqual(recommend("", papers, { seedId: "missing" }), []);
});

test("seed tags connect fictional papers without treating similarity as a citation", () => {
  const papers = examples();
  const hits = recommend("", papers, { seedId: papers[0].id });
  assert.equal(hits.length, 2);
  assert.ok(hits[0].linked);
  assert.ok(!hits[1].linked);
  assert.match(hits[1].reason, /记忆/);
  assert.doesNotMatch(hits[1].reason, /引用/);
});

test("suggested queries and recommendations use no notes, excerpts, or private URLs", () => {
  const paper = {
    title: "The Transformer and attention",
    tags: "记忆, TRANSFORMER",
    quote: "private quotation",
    link: "https://example.org/private",
    get notes() {
      throw Error("read private notes");
    },
  };
  const result = suggestedQuery(paper);
  assert.match(result, /记忆/);
  assert.match(result, /attention/);
  assert.equal(result.match(/transformer/gi).length, 1);
  assert.doesNotMatch(result, /private|example/);
  assert.deepEqual(recommend("private", [paper]), []);
  const large = suggestedQuery({ title: "A" + "𠀀".repeat(100) });
  assert.ok(large.length <= 160 && large.isWellFormed());
});
