import { make, t } from "./locale.js";
import { getDoi } from "./references.js";
import {
  citationEdges,
  describe,
  referenceCandidates,
} from "./research-data.js";
import {
  button,
  field,
  select,
  paperChoices,
  status,
  panel,
  row,
} from "./research-ui.js";

const svgNS = "http://www.w3.org/2000/svg";
function graph(focus, incoming, outgoing, switchPaper, signal) {
  const frame = make("div", undefined, "map-frame");
  const grid = make("div", undefined, "map-grid");
  const lines = document.createElementNS(svgNS, "svg");
  lines.setAttribute("aria-hidden", "true");
  grid.append(lines);
  const links = [];
  let center;
  for (const [i, title, list] of [
    [
      0,
      t("引用了它", "Citing papers"),
      incoming.map((e) => [e.source, e.stale]),
    ],
    [1, t("中心文献", "Focus paper"), [[focus, false]]],
    [2, t("它引用了", "References"), outgoing.map((e) => [e.target, e.stale])],
  ]) {
    const group = make("div", undefined, "map-group");
    grid.append(
      make("b", title + (i === 1 ? "" : " · " + list.length), "map-heading"),
      group,
    );
    group.style.gridColumn = String(i + 1);
    if (!list.length)
      group.append(make("span", t("暂无记录", "None recorded"), "map-none"));
    for (const [paper, stale] of list) {
      const node =
        i === 1
          ? make("div", undefined, "map-node focus-node")
          : button("", () => switchPaper(paper.id), "map-node");
      node.append(make("b", paper.title), make("span", describe(paper) || "—"));
      if (stale)
        node.append(
          make("small", t("DOI 已变更 · 待核对", "DOI changed · check")),
        );
      if (i === 1) center = node;
      else links.push({ node, incoming: i === 0, stale });
      group.append(node);
    }
  }
  function draw() {
    const rect = grid.getBoundingClientRect();
    const mid = center.getBoundingClientRect();
    const paths = [];
    for (const link of links) {
      const other = link.node.getBoundingClientRect();
      const [a, b] = link.incoming ? [other, mid] : [mid, other];
      const x = a.right - rect.left,
        y = a.top + a.height / 2 - rect.top;
      const u = b.left - rect.left - 3,
        v = b.top + b.height / 2 - rect.top;
      const control = (x + u) / 2;
      const path = document.createElementNS(svgNS, "path");
      path.setAttribute(
        "d",
        "M" +
          x +
          " " +
          y +
          " C" +
          control +
          " " +
          y +
          " " +
          control +
          " " +
          v +
          " " +
          u +
          " " +
          v +
          " m-7 -4 7 4 -7 4",
      );
      if (link.stale) path.setAttribute("stroke-dasharray", "4 3");
      paths.push(path);
    }
    lines.replaceChildren(...paths);
  }
  const observer = new ResizeObserver(draw);
  for (const item of [grid, center, ...links.map((l) => l.node)])
    observer.observe(item);
  signal.addEventListener("abort", () => observer.disconnect(), { once: true });
  frame.append(grid);
  return frame;
}
export function citations({
  state,
  body,
  papers,
  refresh,
  demo,
  commit,
  signal,
}) {
  const focus =
    papers.find((p) => p.id === state.focus) || papers[demo ? 1 : 0];
  state.focus = focus.id;
  const edges = citationEdges(papers);
  const incoming = edges.filter((e) => e.target === focus);
  const outgoing = edges.filter((e) => e.source === focus);
  const switchPaper = (id) => {
    state.focus = id;
    refresh();
  };
  const picker = select(
    t("中心文献", "Focus paper"),
    "map-focus",
    paperChoices(papers),
    focus.id,
  );
  picker.onchange = () => switchPaper(picker.value);
  body.append(
    row(
      make("b", t("中心文献", "Focus paper")),
      picker,
      make(
        "span",
        papers.length +
          t(" 篇 · ", " papers · ") +
          edges.length +
          t(" 条关系", " links"),
        "help",
      ),
    ),
    graph(focus, incoming, outgoing, switchPaper, signal),
  );
  function update(paper, references, success) {
    commit(
      papers.map((p) =>
        p === paper ? { ...p, references, updated: Date.now() } : p,
      ),
      success,
    );
  }
  const add = (ref) =>
    update(
      focus,
      [...focus.references, ref],
      t("引用已保存。", "Citation saved."),
    );
  if (!demo) {
    const targets = papers.filter(
      (p) => p !== focus && !outgoing.some((e) => e.target === p),
    );
    const target = select(t("被引文献", "Cited paper"), "map-target", [
      [
        "",
        targets.length
          ? t("选择它引用的文献", "Choose a reference")
          : t("无其他可选文献", "No available papers"),
      ],
      ...paperChoices(targets),
    ]);
    target.disabled = !targets.length;
    const location = field(
      t("引用位置", "Citation location"),
      "map-location",
      t("页码或编号（选填）", "Page or number (optional)"),
      300,
    );
    const save = button(
      t("记录引用", "Add citation"),
      () =>
        add({
          id: target.value,
          origin: "manual",
          location: location.value.trim(),
        }),
      "primary",
      "map-save",
    );
    save.disabled = true;
    target.onchange = () => {
      save.disabled = !target.value;
    };
    const lookup = button(
      t("查找 Crossref 引用", "Match with Crossref"),
      find,
      "secondary",
      "map-lookup",
    );
    const doi = getDoi(focus.link);
    lookup.disabled = !doi || !targets.length;
    const message = status(),
      found = make("div");
    const details = make("details");
    details.open = true;
    details.append(
      make("summary", t("添加引用", "Add a citation")),
      row(target, location, save),
      row(
        lookup,
        make(
          "span",
          doi
            ? t(
                "只发送中心文献 DOI，逐条确认后保存。",
                "Sends only the focus DOI. Confirm each match before saving.",
              )
            : t(
                "请先为中心文献添加 DOI。",
                "Add a DOI to the focus paper first.",
              ),
          "help",
        ),
      ),
      message,
      found,
    );
    body.append(panel(details));
    function preview(matches) {
      message.textContent = matches.length
        ? t("待确认的引用", "Review these matches")
        : t(
            "没有新的 DOI 匹配。元数据可能不完整，可手动记录。",
            "No new DOI matches. Metadata may be incomplete. Add links by hand.",
          );
      for (const { paper, ref } of matches) {
        found.append(
          row(
            make(
              "span",
              paper.title +
                " · " +
                ref.to +
                (ref.location ? " · " + ref.location : ""),
            ),
            button(
              t("确认引用", "Confirm link"),
              () => add(ref),
              "secondary confirm-edge",
            ),
          ),
        );
      }
    }
    if (state.matches?.id === focus.id && state.matches.doi === doi) {
      const byId = new Map(targets.map((p) => [p.id, p]));
      const remaining = state.matches.refs.filter(
        (ref) => byId.has(ref.id) && getDoi(byId.get(ref.id).link) === ref.to,
      );
      if (remaining.length)
        preview(remaining.map((ref) => ({ ref, paper: byId.get(ref.id) })));
    }
    async function find() {
      state.matches = null;
      lookup.disabled = true;
      message.textContent = t("正在匹配本库 DOI…", "Matching library DOIs…");
      found.replaceChildren();
      const controller = new AbortController();
      const stop = () => controller.abort();
      const timer = setTimeout(stop, 12000);
      signal.addEventListener("abort", stop, { once: true });
      try {
        const response = await fetch(
          "https://api.crossref.org/works/" + encodeURIComponent(doi),
          {
            signal: controller.signal,
            referrerPolicy: "no-referrer",
            credentials: "omit",
          },
        );
        if (!response.ok) throw new Error();
        const matches = referenceCandidates(
          focus,
          papers,
          (await response.json()).message,
        );
        if (signal.aborted) return;
        state.matches = { id: focus.id, doi, refs: matches.map((m) => m.ref) };
        preview(matches);
      } catch {
        message.textContent = t(
          "未能核对 Crossref 数据，可手动添加。",
          "Could not verify Crossref data. You can still add links manually.",
        );
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", stop);
        lookup.disabled = false;
      }
    }
  }
  const list = panel(make("h2", t("引用记录", "Citation records")));
  for (const { source, target, ref, stale } of [...incoming, ...outgoing]) {
    const entry = make("div", undefined, "edge-row");
    const detail = make("div");
    detail.append(
      make("b", source.title + " → " + target.title),
      make(
        "p",
        [
          ref.origin === "crossref" ? "Crossref" : t("手动记录", "Manual"),
          ref.location || t("位置待补充", "Location pending"),
          stale ? t("DOI 有变，待重新核对", "DOI changed. Verify again.") : "",
        ]
          .filter(Boolean)
          .join(" · "),
        stale ? "review" : "help",
      ),
    );
    entry.append(detail);
    if (!demo)
      entry.append(
        button(
          t("移除", "Remove"),
          () =>
            update(
              source,
              source.references.filter((r) => r.id !== target.id),
              t("已移除引用。", "Link removed."),
            ),
          "text-action remove-edge",
        ),
      );
    list.append(entry);
  }
  if (!incoming.length && !outgoing.length)
    list.append(
      make(
        "p",
        t(
          "未记录与这篇论文相关的引用。",
          "No citation records for this paper yet.",
        ),
        "help",
      ),
    );
  body.append(list);
}
