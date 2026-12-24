import { make, t } from "./locale.js";
import { button, panel, select, row, blank } from "./research-ui.js";
import { tagsOf, passages, describe } from "./research-data.js";

export function topicIndex(papers) {
  const topics = new Map();
  for (const p of papers)
    for (const tag of tagsOf(p)) {
      if (!topics.has(tag)) topics.set(tag, []);
      topics.get(tag).push(p);
    }
  return new Map([...topics].sort((a, b) => b[1].length - a[1].length));
}
export function topicRows(papers, focus) {
  const groups = topicIndex(papers);
  const matches = groups.get(focus) || [];
  const shared = topicIndex(matches);
  shared.delete(focus);
  return { matches, shared };
}
const svgNS = "http://www.w3.org/2000/svg";
function edges(graph, connections, signal) {
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("aria-hidden", "true");
  graph.prepend(svg);
  function draw() {
    const frame = graph.getBoundingClientRect();
    const paths = connections.map(([a, b]) => {
      const x = a.getBoundingClientRect(),
        y = b.getBoundingClientRect();
      const start = x.right - frame.left,
        end = y.left - frame.left,
        mid = (start + end) / 2;
      const u = x.top + x.height / 2 - frame.top,
        v = y.top + y.height / 2 - frame.top;
      const line = document.createElementNS(svgNS, "path");
      line.setAttribute(
        "d",
        ["M", start, u, "C", mid, u, mid, v, end, v].join(" "),
      );
      return line;
    });
    svg.replaceChildren(...paths);
  }
  const observer = new ResizeObserver(draw);
  for (const node of new Set([graph, ...connections.flat()]))
    observer.observe(node);
  signal.addEventListener("abort", () => observer.disconnect(), { once: true });
}
export function topics({ body, signal, papers, state, navigate, refresh }) {
  const groups = topicIndex(papers);
  if (!groups.size) {
    body.append(
      blank(
        t("还没有主题标签", "No topics yet"),
        t(
          "给文献卡添加标签，使用逗号分隔。同一张卡的多个标签将连接不同主题。",
          "Add comma-separated tags to your cards. Shared tags connect papers.",
        ),
        button(t("返回文献库", "Go to library"), () =>
          document.getElementById("nav-all").click(),
        ),
      ),
    );
    return;
  }
  const focus = groups.has(state.topic)
    ? state.topic
    : groups.keys().next().value;
  const { matches, shared } = topicRows(papers, focus);
  const page = Math.min(
    state.topicPage || 0,
    Math.floor((matches.length - 1) / 5),
  );
  const batch = matches.slice(page * 5, page * 5 + 5);
  const neighbor = topicIndex(batch);
  neighbor.delete(focus);
  const change = (tag) => {
    state.topic = tag;
    state.topicPage = 0;
    refresh();
  };
  const picker = select(
    t("中心主题", "Focus topic"),
    "topic-focus",
    [...groups].map(([tag, docs]) => [tag, tag + " · " + docs.length]),
    focus,
  );
  picker.onchange = () => change(picker.value);
  const meta = make(
    "span",
    matches.length +
      t(" 篇文献 · ", " papers · ") +
      shared.size +
      t(" 个相关主题", " related topics"),
    "help",
  );
  const toolbar = row(make("b", t("中心主题", "Focus topic")), picker, meta);
  if (matches.length >= 2)
    toolbar.append(
      button(
        t("对比该主题论文", "Compare papers") +
          (matches.length > 4 ? t("（前 4 篇）", " (first 4)") : ""),
        () => {
          state.selection = matches.slice(0, 4).map((p) => p.id);
          navigate("compare");
        },
        "secondary",
        "topic-compare",
      ),
    );
  const grid = make("div", undefined, "topic-grid");
  const center = make("strong", focus, "topic-center");
  const middle = make("div", undefined, "topic-papers");
  const right = make("div", undefined, "topic-pairs");
  grid.append(center, middle, right);
  const connections = [];
  const nodes = new Map();
  const detail = panel();
  function inspect(p) {
    state.inspect = p.id;
    for (const [id, node] of nodes)
      node.setAttribute("aria-pressed", String(p.id === id));
    const head = row(
      make("h2", p.title),
      button(
        t("查看该文引用", "See citations"),
        () => {
          state.focus = p.id;
          navigate("map");
        },
        "secondary",
        "topic-citations",
      ),
    );
    detail.replaceChildren(
      head,
      make(
        "span",
        [describe(p), ...tagsOf(p)].filter(Boolean).join(" · "),
        "help",
      ),
    );
    for (const e of passages(p))
      detail.append(
        make("p", e.quote, "review-quote"),
        make("span", e.location || t("位置待补充", "Location pending"), "help"),
      );
    if (!passages(p).length)
      detail.append(
        make(
          "p",
          t(
            "仅有标签关联，尚未记录原文。",
            "Tag association only. No saved passages.",
          ),
          "review",
        ),
      );
  }
  for (const p of batch) {
    const b = button(p.title, () => inspect(p), "topic-paper");
    b.append(make("small", describe(p)));
    nodes.set(p.id, b);
    middle.append(b);
    connections.push([center, b]);
  }
  for (const [tag, docs] of neighbor) {
    const b = button(
      tag + " · " + shared.get(tag).length,
      () => change(tag),
      "topic-link",
    );
    right.append(b);
    for (const doc of docs) connections.push([nodes.get(doc.id), b]);
  }
  if (!neighbor.size)
    right.append(
      make("span", t("本页暂无共同标签", "No other tags on this page"), "help"),
    );
  const area = panel(
    make(
      "p",
      t(
        "主题 → 文献 → 关联标签　点击论文查看摘录，点击标签切换主题。",
        "Topic → Papers → Related tags. Select a paper to see its passages or a tag to refocus.",
      ),
      "help",
    ),
    grid,
  );
  area.classList.add("topic-area");
  if (matches.length > 5) {
    const prev = button(t("上一页", "Previous"), () => {
      state.topicPage = page - 1;
      refresh();
    });
    const next = button(t("下一页", "Next"), () => {
      state.topicPage = page + 1;
      refresh();
    });
    prev.disabled = page === 0;
    next.disabled = (page + 1) * 5 >= matches.length;
    area.append(
      row(
        prev,
        make("span", page + 1 + " / " + Math.ceil(matches.length / 5)),
        next,
      ),
    );
  }
  body.append(toolbar, area, detail);
  edges(grid, connections, signal);
  inspect(batch.find((p) => p.id === state.inspect) || batch[0]);
}
