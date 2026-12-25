import { t, language, el, make } from "./locale.js";
import { checkAnswer, maxPassage, prompt, validRequest } from "./evidence.js";

export async function post(path, data, signal) {
  const response = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify(data),
  });
  if (
    response.status === 422 &&
    ["analyze", "feasibility", "writing"].includes(path)
  )
    throw new Error((await response.json()).error);
  if (!response.ok)
    throw new Error(response.status === 429 ? "busy" : "service");
  return response.json();
}
export const local = globalThis.location?.hostname === "127.0.0.1";

export function initAssistant(readSources, appendNote) {
  const dialog = el("assistant"),
    select = el("ai-source"),
    question = el("ai-question"),
    send = el("ai-send"),
    status = el("ai-status");
  let sources, session, request, verified;
  const choice = () => sources[Number(select.value)];
  const input = () => ({
    passage: choice()?.quote || "",
    question: question.value.trim(),
    language,
  });
  function cancel() {
    request?.abort();
    request = null;
  }
  function reset() {
    cancel();
    verified = null;
    el("ai-result").hidden = true;
    el("ai-json").value = "";
    status.textContent = "";
    const data = input();
    el("ai-context").textContent = data.passage;
    send.disabled =
      el("ai-check").disabled =
      el("copy-prompt").disabled =
        !validRequest(data);
    el("ai-prompt").value = validRequest(data) ? prompt(data) : "";
    if (!validRequest(data)) {
      status.textContent =
        data.passage.length > maxPassage
          ? t(
              "请先将摘录缩短到 6000 字符以内。",
              "Shorten the passage to 6,000 characters.",
            )
          : t(
              "请先在文献卡里添加原文摘录，并填入问题。",
              "Add an excerpt to the paper and enter a question first.",
            );
    }
  }
  el("ai-open").onclick = async () => {
    sources = readSources();
    select.replaceChildren(
      ...sources.map(({ location }, i) => {
        const opt = make(
          "option",
          location ||
            t(
              "摘录 " + (i + 1) + " · 页码待补充",
              "Excerpt " + (i + 1) + " · Add a page number",
            ),
        );
        opt.value = i;
        return opt;
      }),
    );
    select.disabled = !sources.length;
    if (sources.length) select.selectedIndex = sources.length - 1;
    question.value = t(
      "这段原文支持什么结论？请指出证据和局限。",
      "What claim does this passage support? Identify the evidence and its limits.",
    );
    send.hidden = true;
    el("ai-manual").open = false;
    el("ai-provider").textContent = t(
      "网页版使用手动核对。直接调用模型请在本机启动带模型配置的服务。",
      "Use the prompt below, or run the local server with a model configured for direct requests.",
    );
    reset();
    dialog.showModal();
    dialog.scrollTop = 0;
    const current = (session = new AbortController());
    if (local) {
      try {
        const options = await post(
          "options",
          {},
          AbortSignal.any([current.signal, AbortSignal.timeout(3000)]),
        );
        if (session !== current) return;
        if (options.provider) {
          send.hidden = false;
          const model = options.provider + " · " + options.model;
          el("ai-provider").textContent = t(
            "点击后仅把上方摘录和问题发送给 " + model + "，可能产生 API 费用。",
            "Only the passage and question above go to " +
              model +
              " when you send. API fees may apply.",
          );
        }
      } catch {
        /* Static preview is also valid on localhost. */
      }
    }
    if (session === current && send.hidden) el("ai-manual").open = true;
  };
  select.onchange = reset;
  question.oninput = reset;
  el("ai-close").onclick = () => dialog.close();
  dialog.addEventListener("close", () => {
    session?.abort();
    session = null;
    cancel();
    verified = null;
    el("ai-context").textContent =
      el("ai-json").value =
      el("ai-prompt").value =
        "";
  });
  function errorText(reason) {
    switch (reason) {
      case "insufficient":
        return t(
          "这段原文不足以回答问题，请换一段证据。",
          "The passage does not support an answer. Try another passage.",
        );
      case "unmatched":
        return t(
          "待核对：引文与原文不符，未写入笔记。",
          "Review required. The citation does not match the source. Nothing was added.",
        );
      case "invalid":
        return t(
          "结果格式不完整，请按提示词要求提供 JSON。",
          "Incomplete response. Use the requested JSON structure.",
        );
      case "busy":
        return t("模型繁忙，稍后再试。", "Model busy. Try again later.");
      default:
        return t(
          "模型请求未完成，请检查本机服务和模型设置。",
          "Request failed. Check the local service and model configuration.",
        );
    }
  }
  function verify(raw) {
    verified = null;
    el("ai-result").hidden = true;
    try {
      const result = checkAnswer(raw, input().passage);
      el("ai-answer").textContent = result.answer;
      el("ai-quote").textContent = result.quote;
      el("ai-limit").textContent =
        t("证据局限　", "Limitation · ") + result.limitation;
      verified = result;
      status.textContent = "";
      el("ai-result").hidden = false;
      el("ai-result").scrollIntoView({ block: "nearest" });
    } catch (e) {
      status.textContent = errorText(e.message);
    }
  }
  el("copy-prompt").onclick = async () => {
    try {
      await navigator.clipboard.writeText(el("ai-prompt").value);
      status.textContent = t("提示词已复制。", "Prompt copied.");
    } catch {
      el("ai-prompt").select();
      status.textContent = t(
        "请手动复制选中的提示词。",
        "Copy the selected prompt manually.",
      );
    }
  };
  el("ai-json").oninput = () => {
    verified = null;
    el("ai-result").hidden = true;
    status.textContent = "";
  };
  el("ai-check").onclick = () => verify(el("ai-json").value);
  send.onclick = async () => {
    if (!validRequest(input()) || request) return;
    reset();
    const op = (request = new AbortController());
    send.disabled = el("ai-check").disabled = true;
    status.textContent = t(
      "正在分析所选摘录…",
      "Analyzing the selected passage…",
    );
    try {
      const result = await post(
        "ask",
        input(),
        AbortSignal.any([op.signal, AbortSignal.timeout(50000)]),
      );
      if (request === op) verify(result.reply);
    } catch (e) {
      if (request === op) status.textContent = errorText(e.message);
    } finally {
      if (request === op) {
        request = null;
        send.disabled = el("ai-check").disabled = false;
      }
    }
  };
  el("ai-apply").onclick = () => {
    if (!verified) return;
    const source = choice().location || t("位置待补充", "Location pending");
    const note = [
      t("【AI 辅助 · 待核对】", "[AI draft · review required]"),
      question.value.trim(),
      verified.answer,
      "“" + verified.quote + "” — " + source,
      t("证据局限　", "Limitation · ") + verified.limitation,
    ].join("\n");
    dialog.close();
    appendNote(note);
  };
}
