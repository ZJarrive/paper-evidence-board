import test from "node:test";
import assert from "node:assert/strict";
import { inlineCitations, manuscriptFile } from "../manuscript-export.js";

const sample = () => ({
  title: "词汇回忆与延迟测验",
  status: "虚构教学样例 · 待人工核对",
  notice: "请核对研究设计及原文。",
  sections: [
    {
      title: "实验计划",
      items: [
        { label: "研究假设", text: "统一测量条件。", refs: ["S1", "S3"] },
        { text: "结果待填写。" },
      ],
    },
  ],
  sources: [
    { id: "S1", citation: "教学组 A · p. 4", quote: "平均答对 8 题。" },
    { id: "S3", citation: "教学组 C · p. 8", quote: "迁移任务满分为 5 分。" },
  ],
});

test("both files keep scope, placeholders and traceable nonconsecutive source IDs", () => {
  const doc = sample();
  const before = structuredClone(doc);
  const tex = manuscriptFile(doc, "tex");
  const md = manuscriptFile(doc, "md");
  for (const output of [md, tex]) {
    for (const text of [
      doc.title,
      doc.status,
      doc.notice,
      doc.sections[0].title,
      ...doc.sections[0].items.map((r) => r.text),
      "研究假设",
      "原文出处",
    ])
      assert.ok(output.includes(text), text);
    assert.doesNotMatch(output, /undefined|null/);
    for (const s of doc.sources) {
      assert.ok(output.includes(s.citation));
      assert.ok(output.includes(s.quote));
    }
  }
  for (const { id } of doc.sources) {
    assert.ok(md.includes("[" + id + "](#" + id.toLowerCase() + ")"));
    assert.ok(md.includes("### " + id + "\n"));
    assert.ok(tex.includes("\\hyperlink{source-" + id + "}"));
    assert.ok(tex.includes("\\hypertarget{source-" + id + "}"));
  }
  assert.deepEqual(doc, before);
});

test("an unresolved draft without source claims can still be exported", () => {
  const doc = sample();
  doc.sources = [];
  doc.sections[0].items[0].refs = [];
  for (const format of ["md", "tex"]) {
    const draft = manuscriptFile(doc, format);
    assert.ok(draft.includes(doc.status));
    assert.ok(draft.includes("待补充原文"));
    assert.doesNotMatch(draft, /\[S1\]/);
  }
});

test("TeX is self-contained and uses A4, Unicode and conditional CJK fonts", () => {
  const tex = manuscriptFile(sample(), "tex");
  assert.match(tex, /\\documentclass\[.*a4paper.*\]\{article\}/);
  assert.match(tex, /\\begin\{document\}[\s\S]*\\end\{document\}\s*$/);
  assert.doesNotMatch(tex, /\\bibliography\{|\\input\{/);
  for (const name of [
    "fontspec",
    "xeCJK",
    "Microsoft YaHei",
    "SimSun",
    "Noto Serif CJK SC",
    "FandolSong",
  ])
    assert.ok(tex.includes(name), name);
});

test("invalid IDs, duplicate sources and unknown references fail before writing either format", () => {
  for (const format of ["md", "tex"]) {
    for (const id of [
      "S0",
      "S01",
      "S11",
      "S1\n",
      "s1",
      "S1}\\input{x}",
      ["S1"],
      null,
    ]) {
      const doc = sample();
      doc.sources[0].id = id;
      doc.sections[0].items[0].refs = [id];
      assert.throws(() => manuscriptFile(doc, format));
    }
    const doc = sample();
    doc.sources.push({ ...doc.sources[0] });
    assert.throws(() => manuscriptFile(doc, format));
    doc.sources.pop();
    doc.sections[0].items[0].refs = ["S2"];
    assert.throws(() => manuscriptFile(doc, format));
    doc.sections[0].items[0].refs = "S1";
    assert.throws(() => manuscriptFile(doc, format));
  }
  assert.throws(() => manuscriptFile(sample(), "pdf"));
});

test("every user-controlled field is data even with active TeX or Markdown syntax", () => {
  const payload =
    "\\end{document}\\input{secret}\\write18{x} ^^5c # $ % & _ ~ ^ { }" +
    "\u0000\u001b\u202e\n# Forged section\n![x](https://invalid.test/image) <img src=x> \x60code\x60";
  const doc = {
    title: payload,
    status: payload,
    notice: payload,
    sections: [{ title: payload, items: [{ label: payload, text: payload }] }],
    sources: [{ id: "S1", citation: payload, quote: payload }],
  };
  const tex = manuscriptFile(doc, "tex");
  const md = manuscriptFile(doc, "md");
  for (const output of [md, tex]) {
    assert.equal(output.split("Forged section").length - 1, 8);
    assert.doesNotMatch(output, /[\u0000\u001b\u202e]|\n# Forged/);
  }
  assert.equal(tex.match(/\\end\{document\}/g)?.length, 1);
  assert.doesNotMatch(tex, /\\input|\\write|\^\^/);
  for (const escaped of [
    "\\textbackslash{}",
    "\\#",
    "\\$",
    "\\%",
    "\\&",
    "\\_",
    "\\{",
    "\\}",
    "\\textasciitilde{}",
    "\\textasciicircum{}",
  ])
    assert.ok(tex.includes(escaped), escaped);
  assert.doesNotMatch(md, /<img|!\[x\]|\x60code\x60/);
  assert.match(md, /&lt;img/);
});

test("very long unspaced words provide line break opportunities without losing content", () => {
  const doc = sample();
  doc.sources[0].citation = "X".repeat(500);
  const tex = manuscriptFile(doc, "tex");
  assert.match(tex, /X\\allowbreak/);
  assert.doesNotMatch(tex, /X{50}/);
  assert.ok(manuscriptFile(doc, "md").includes("X".repeat(500)));
});

test("inline citations keep surrounding text and leave unknown or nonstandard markers literal", () => {
  const { sources } = sample();
  assert.deepEqual(inlineCitations("见 [S1]。", sources), [
    "见 ",
    { id: "S1" },
    "。",
  ]);
  assert.deepEqual(inlineCitations("  [S1][S3] then [S2] \n", sources), [
    "  ",
    { id: "S1" },
    { id: "S3" },
    " then [S2] \n",
  ]);
  const unsupported =
    "[S0] [S01] [s1] [S1, S3] 【S1】 [S1](url) ![S3] \\[S1] [[S1]]";
  assert.deepEqual(inlineCitations(unsupported, sources), [unsupported]);
  assert.deepEqual(inlineCitations("[S1]", []), ["[S1]"]);
});

test("typed references link in place and only the missing formal references are appended", () => {
  const doc = sample();
  const item = doc.sections[0].items[0];
  item.text = "See  [S1] here & [S1]。";
  item.refs = ["S1", "S3", "S3"];
  const md = manuscriptFile(doc, "md");
  const tex = manuscriptFile(doc, "tex");
  const s1 = "\\hyperlink{source-S1}{\\textcolor{accent}{[S1]}}";
  const s3 = "\\hyperlink{source-S3}{\\textcolor{accent}{[S3]}}";
  assert.ok(md.includes("See  [S1](#s1) here &amp; [S1](#s1)。 [S3](#s3)\n"));
  assert.ok(
    tex.includes("See  " + s1 + " here \\& " + s1 + "。 " + s3 + "\\par"),
  );
});

test("only item bodies link and adjoining syntax never turns into a user-defined target", () => {
  const doc = sample();
  doc.title = "Title [S1]";
  doc.sources[0].quote = "Quote [S1]";
  doc.sections[0].items = [
    {
      label: "Label [S1]",
      text: "<img> [S1] \\input{x} [S2] ![S1](javascript:alert) [S1](https://invalid.test)",
    },
  ];
  const md = manuscriptFile(doc, "md");
  const tex = manuscriptFile(doc, "tex");
  assert.equal(md.split("](#s1)").length - 1, 1);
  assert.equal(tex.split("\\hyperlink{source-S1}").length - 1, 1);
  assert.doesNotMatch(md, /<img>|\]\(javascript:|\]\(https:|#s2/);
  assert.doesNotMatch(tex, /\\input|source-S2/);
  doc.sections[0].items = [{ text: "  \n- forged [S1]" }];
  assert.ok(manuscriptFile(doc, "md").includes("\\- forged [S1](#s1)"));
});
