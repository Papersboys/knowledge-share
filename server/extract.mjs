import { messages, redact } from "../ui/context-data.mjs";
import { z } from "zod";

export const clients = ["codex", "claude", "muse"];
export const kinds = ["find", "decision", "guide", "lesson", "background", "progress", "next", "evidence"];
export const agent = z.enum(clients);
const clean = limit => z.string().trim().min(1).max(limit);
export const entry = z.strictObject({
  title: clean(120), claim: clean(8000), agent, type: z.enum(kinds),
  source: clean(400), appliesTo: clean(140)
});
export const sessionName = clean(140);
export const publishFields = {
  project: clean(100), requestId: clean(128), subject: clean(120),
  kind: z.enum([...kinds, "finding", "procedure"]),
  claim: clean(8000), source: clean(400), appliesTo: clean(140)
};

export class InputError extends Error {}

const categories = [
  ["next", /下一步|待办|后续|todo\b|next steps?|follow.up/i],
  ["lesson", /失败|无效|踩坑|教训|failed|didn't work|lesson|rejected/i],
  ["decision", /决定|决策|选择|采用|因为|decid|decision|chose|because|trade.off/i],
  ["evidence", /证据|参考|测试结果|引用|evidence|references?|https?:\/\/|\.[jt]sx?:\d+|\.py:\d+|\.java:\d+/i],
  ["progress", /进度|已完成|当前状态|progress|status|completed/i],
  ["guide", /步骤|操作指南|how to|procedure/i],
  ["background", /背景|目标|需求|background|objective|goal/i],
  ["find", /解决|修复|原因|发现|根因|fix|resolv|root cause|finding/i]
];

function classify(text, fallback = "find") {
  return categories.find(([, pattern]) => pattern.test(text))?.[0] || fallback;
}

function parse(text, format) {
  if (format === "jsonl") {
    return text.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
  }
  if (format === "json") return JSON.parse(text);
  if (format === "auto" && /^(?:\{|\[\s*[{"\]])/.test(text)) {
    try { return JSON.parse(text); } catch {
      if (text.includes("\n")) return parse(text, "jsonl");
      throw new InputError("JSON 格式不正确，请检查输入或使用纯文本。");
    }
  }
  return text;
}

function paragraphs(lines) {
  const chunks = [];
  let current;
  let fenced = false;
  for (const raw of lines.join("\n\n").split(/\r?\n/)) {
    const line = fenced ? raw.trim() : raw.trim().replace(
      /^(?:#{1,6} +)?(?:\*\*)?(?:user|assistant|codex|claude|muse|用户|助手)(?:[:：]?(?:\*\*)?\s*$|[:：](?:\*\*)?\s*)/i, "");
    if (!fenced && /^(?:#{1,6} +|\*\*)?(?:system|developer|tool|reasoning|analysis)[:：]?(?:\*\*)?$/i.test(raw.trim())) {
      current = null;
      continue;
    }
    if (!line) {
      if (!fenced) current = null;
      continue;
    }
    const start = !fenced && /^(?:#{1,6} |[-*] |\d+[.)] |[^:：]{1,22}[:：])/.test(line);
    if (!current || start || current.length + line.length >= 1800) {
      current = line;
      chunks.push(current);
    } else {
      current += "\n" + line;
      chunks[chunks.length - 1] = current;
    }
    if (line.startsWith("```")) fenced = !fenced;
  }
  return chunks;
}

export function extract(body) {
  const input = z.strictObject({
    agent, name: sessionName, text: z.string().trim().min(1).max(4000000),
    format: z.enum(["auto", "json", "jsonl", "text"])
  }).parse(body);
  let value;
  try {
    value = parse(input.text, input.format);
  } catch {
    throw new InputError("解析失败，请确认 JSON / JSONL 完整或使用文本导出。");
  }
  const name = redact(input.name);
  const known = { Codex: "codex", "Claude Code": "claude", "Muse Code": "muse", "Meta Muse Code": "muse" };
  const candidates = [];
  let redactions = 0;
  function mask(s) {
    const result = redact(s);
    if (s !== result) redactions++;
    return result;
  }
  const add = row => {
    if (candidates.length >= 200) throw new InputError("候选超过 200 条，请按主题分段导入。");
    const parsed = entry.safeParse(row);
    if (!parsed.success) throw new InputError("条目为空或过长，请拆分原文后重试。");
    candidates.push(parsed.data);
  };
  if (Array.isArray(value?.items) && value.items.some(item => typeof item?.claim === "string")) {
    for (const item of value.items) {
      if (typeof item?.claim !== "string") throw new InputError("知识包条目缺少正文。");
      const origin = Object.hasOwn(known, item.origin) ? known[item.origin] : input.agent;
      add({ title: mask(String(item.title || item.claim.slice(0, 56))), agent: origin,
        type: kinds.includes(item.type) ? item.type : classify(item.claim),
        claim: mask(item.claim), source: mask(String(item.source || name)),
        appliesTo: mask(String(item.appliesTo || name)) });
    }
  } else {
    const lines = [...new Set(messages(value).map(s => s.trim()).filter(Boolean))];
    const clean = mask(lines.join("\n\n"));
    let section = "find";
    for (const [index, text] of paragraphs([clean]).entries()) {
      const title = text.split("\n")[0].replace(/^[#>*\-\s]+/, "").slice(0, 70);
      if (/^#{1,6} /.test(text)) section = classify(title);
      add({ title: title || "摘录 " + (index + 1), agent: input.agent, claim: text,
        type: classify(text, section), source: name + " · 摘录 " + (index + 1), appliesTo: name });
    }
  }
  if (!candidates.length) throw new InputError("未识别可见消息。请改用文本导出或粘贴选段。");
  return { name, candidates, redacted: redactions > 0 || name !== input.name };
}
