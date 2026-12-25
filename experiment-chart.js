import { t, make } from "./locale.js";
import { meanInterval, infer } from "./experiment-stats.js";
import { fmt, names, origin } from "./experiment-report.js";

const ns = "http://www.w3.org/2000/svg";
function svgNode(name, props, text) {
  const node = document.createElementNS(ns, name);
  for (const [k, v] of Object.entries(props)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}
const ink = "#163d3f",
  muted = "#516d6c",
  teal = "#167367",
  gold = "#925a22";
function short(value, budget) {
  let n = 0;
  for (const [i, c] of Array.from(value).entries()) {
    n += c.codePointAt(0) > 255 ? 2 : 1;
    if (n > budget) return Array.from(value).slice(0, i).join("") + "…";
  }
  return value;
}

// Draw all estimates in outcome units. The difference panel gets its own
// scale and an explicit zero reference. The export uses this same SVG.
export function figure(s, compact = false) {
  const width = compact ? 360 : 680,
    edge = compact ? 6 : 20,
    end = width - edge;
  const result = infer(s);
  const diff = result && !result.reason;
  const labels = names(s);
  const height = (s.stats.length === 1 ? 184 : 240) + (diff ? 138 : 0);
  const title = t("均值与 95% 置信区间", "Means and 95% confidence intervals");
  const svg = svgNode("svg", {
    xmlns: ns,
    viewBox: "0 0 " + width + " " + height,
    width,
    height,
    role: "img",
    "aria-label": title,
    "font-family": "Arial, Microsoft YaHei, sans-serif",
  });
  const add = (...args) => svg.append(svgNode(...args));
  const line = (x1, y1, x2, y2, stroke, width = 1, dash = "none") =>
    add("line", {
      x1,
      y1,
      x2,
      y2,
      stroke,
      "stroke-width": width,
      "stroke-dasharray": dash,
    });
  const text = (
    x,
    y,
    label,
    size = 14,
    fill = ink,
    weight = 400,
    anchor = "start",
  ) =>
    add(
      "text",
      {
        x,
        y,
        fill,
        "font-size": size,
        "font-weight": weight,
        "text-anchor": anchor,
      },
      label,
    );
  add("title", {}, title);
  add("rect", { x: 0, y: 0, width, height, fill: "#ffffff", rx: 8 });
  text(edge, 28, title, compact ? 14 : 17, ink, 700);
  if (!compact) text(end, 28, short(origin(s), 24), 13, muted, 500, "end");
  function panel(start, rows, zero = false) {
    const left = compact ? 108 : 188,
      right = compact ? 282 : 550,
      last = start + rows.length * 56;
    const range = rows.flatMap((r) => r.interval || [r.value]);
    if (zero) range.push(0);
    let lo = Math.min(...range),
      hi = Math.max(...range);
    const pad =
      Math.max(
        (hi - lo) * 0.085,
        Math.max(Math.abs(lo), Math.abs(hi)) * 1e-12,
      ) || 1;
    lo -= pad;
    hi += pad;
    const position = (value) =>
      left + ((right - left) * (value - lo)) / (hi - lo);
    // Use round axis labels and include an exact zero when in range.
    const ideal = (hi - lo) / (compact ? 3 : 5);
    const unit = 10 ** Math.floor(Math.log10(ideal));
    const step =
      unit * [1, 2, 2.5, 5, 10].find((f) => f * unit >= ideal * 0.77);
    const places = Math.max(0, 1 - Math.floor(Math.log10(step)));
    for (let i = Math.ceil(lo / step); i <= Math.floor(hi / step); i++) {
      const n = i * step,
        x = position(n);
      const label =
        Math.abs(n) >= 1e6 || places > 6
          ? Number(n.toPrecision(4)).toString()
          : String(Number(n.toFixed(places)));
      line(x, start, x, last, "#e2eae7", 1);
      text(x, last + 20, label, compact ? 11 : 13, muted, 400, "middle");
    }
    if (zero) line(position(0), start, position(0), last, muted, 1.6, "5 4");
    for (const [i, r] of rows.entries()) {
      const y = start + i * 56 + 28;
      text(
        edge,
        y - 2,
        short(r.title, compact ? 12 : 17),
        compact ? 13 : 15,
        ink,
        600,
      );
      text(edge, y + 17, r.sub, compact ? 11 : 13, muted);
      line(left, y, right, y, "#dce6e4");
      if (r.interval) {
        const [a, b] = r.interval.map(position);
        line(a, y, b, y, r.color, 3);
        for (const x of [a, b]) line(x, y - 7, x, y + 7, r.color, 2);
      }
      add("circle", {
        cx: position(r.value),
        cy: y,
        r: 7,
        stroke: "white",
        "stroke-width": 2,
        fill: r.color,
      });
      text(end, y + 5, fmt(r.value), compact ? 12 : 16, r.color, 700, "end");
    }
  }
  panel(
    49,
    s.stats.map((r, i) => ({
      title: (s.stats.length === 1 ? "" : i ? "B · " : "A · ") + labels[i],
      sub: "n = " + r.n + (!r.sd ? t(" · 无区间", " · No CI") : ""),
      value: r.mean,
      interval: meanInterval(r),
      color: i ? gold : teal,
    })),
  );
  if (diff) {
    line(edge, 205, end, 205, "#d8e1de");
    text(
      edge,
      231,
      compact
        ? t("平均差值与 95% 置信区间", "Mean difference and 95% CI")
        : t(
            "平均差值与 95% 置信区间",
            "Mean difference and 95% confidence interval",
          ),
      compact ? 13 : 16,
      ink,
      700,
    );
    text(
      end,
      231,
      t("虚线为零", "Dashed line at zero"),
      compact ? 11 : 13,
      muted,
      400,
      "end",
    );
    panel(
      245,
      [
        {
          title: "B − A",
          sub: "95% CI",
          interval: [result.low, result.high],
          value: result.diff,
          color: ink,
        },
      ],
      true,
    );
  }
  text(
    edge,
    height - 14,
    short(
      s.method === "paired" ? s.fields.join(" / ") : s.fields.at(-1),
      compact ? 40 : 48,
    ),
    compact ? 12 : 13,
    muted,
  );
  if (!compact)
    text(end, height - 14, "Paper Evidence Board", 12, muted, 500, "end");
  return svg;
}
export async function exportChart(svg, format, download) {
  const xml = new XMLSerializer().serializeToString(svg);
  if (format === "svg") {
    download("experiment.svg", xml, "image/svg+xml;charset=utf-8");
    return;
  }
  const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = make("canvas");
    canvas.width = img.naturalWidth * 3;
    canvas.height = img.naturalHeight * 3;
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    if (!blob) throw Error("png");
    download("experiment.png", blob, "image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}
