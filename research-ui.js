import { make, t } from "./locale.js";

export function button(label, run, cls = "secondary", id) {
  const b = make("button", label, cls);
  b.type = "button";
  if (id) b.id = id;
  if (run) b.addEventListener("click", run);
  return b;
}
export function select(label, id, options, selected) {
  const node = make("select");
  node.setAttribute("aria-label", label);
  node.id = id;
  for (const [key, title] of options) node.add(new Option(title, key));
  if (selected !== undefined) node.value = selected;
  return node;
}
export const paperChoices = (papers) =>
  papers.map((p) => [p.id, p.title + (p.year ? " · " + p.year : "")]);
export function status() {
  const p = make("p", "", "help");
  p.setAttribute("role", "status");
  return p;
}
export function field(label, id, placeholder, limit, tag = "input") {
  const input = make(tag);
  input.setAttribute("aria-label", label);
  input.id = id;
  input.placeholder = placeholder;
  input.maxLength = limit;
  return input;
}
export function panel(...children) {
  const box = make("div", undefined, "research-panel");
  box.append(...children);
  return box;
}
export function row(...children) {
  const box = make("div", undefined, "research-row");
  box.append(...children);
  return box;
}
export function blank(title, description, action) {
  const box = panel(
    make("h2", title),
    make("p", description, "subtitle"),
    action,
  );
  box.classList.add("research-empty");
  return box;
}
export function note(id) {
  const node = make("span", t("虚构样例", "Fictional sample"), "sample-label");
  node.id = id;
  return node;
}
