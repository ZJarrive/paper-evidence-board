const key = "paper-evidence-board-lang";
export let language = "zh";
try {
  if (globalThis.localStorage?.getItem(key) === "en") language = "en";
} catch {
  /* A blocked store should still allow reading. */
}
export const t = (zh, en) => (language === "en" ? en : zh);
export const el = (id) => document.getElementById(id);
export function make(tag, value, cls) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (cls) node.className = cls;
  return node;
}

export function initLocale(refresh) {
  const translations = [];
  for (const [attr, target] of [
    ["data-en", null],
    ["data-placeholder", "placeholder"],
    ["data-label", "aria-label"],
  ]) {
    for (const node of document.querySelectorAll("[" + attr + "]")) {
      const original = target ? node.getAttribute(target) : node.textContent;
      translations.push(() => {
        const value = t(original, node.getAttribute(attr));
        if (target) node.setAttribute(target, value);
        else node.textContent = value;
      });
    }
  }
  function apply() {
    document.documentElement.lang = t("zh-CN", "en");
    document.title = t(
      "研读札记 · Paper Evidence Board",
      "Paper Evidence Board",
    );
    document.querySelector('meta[name="description"]').content = t(
      "整理研究文献、可追溯摘录与阅读进度。",
      "Organize papers, traceable excerpts and reading notes.",
    );
    translations.forEach((fn) => fn());
  }
  apply();
  el("lang").addEventListener("click", () => {
    language = language === "en" ? "zh" : "en";
    try {
      localStorage.setItem(key, language);
    } catch {
      /* tab only */
    }
    apply();
    refresh();
  });
}
