import { Ajv2020 } from "ajv/dist/2020.js";

/**
 * @typedef {{ path: string, message: string }} Issue
 * @typedef {{ "~standard": { version: 1, vendor: string, validate: (v: unknown) => any } }} StandardSchema Zod, Valibot, ArkType and others.
 * @typedef {object | StandardSchema} Schema A JSON Schema, or a Standard Schema.
 * @typedef {{ schema: Schema, check?: (value: any) => string | string[] | null | undefined | void | Promise<string | string[] | null | undefined | void>, repair?: boolean }} Options `check` is for rules that a schema can't say, such as "the total is the sum of the lines".
 * @typedef {{ ok: true, value: any, repaired: boolean } | { ok: false, issues: Issue[] }} Result
 */
const ajv = new Ajv2020({ allErrors: true, strict: false, validateFormats: false });
/** @type {WeakMap<object, import("ajv").ValidateFunction>} */ const compiled = new WeakMap();

/**
 * Finds the JSON in an answer that may have text or a code block around it.
 * @param {string} text @returns {{ json: string, complete: boolean } | null}
 */
export function extractJson(text) {
  const t = text.trim(); if (/^("|-?\d|true$|false$|null$)/.test(t)) return { json: t, complete: true };
  /** @type {{ json: string, complete: boolean } | null} */ let cut = null;
  for (let i = 0, tries = 0; i < text.length && tries < 50; i++) {
    if (text[i] !== "{" && text[i] !== "[") continue;
    tries++; const end = close(text, i);
    if (end < 0) { cut ??= { json: text.slice(i), complete: false }; continue; }
    const json = text.slice(i, end + 1);
    if (parse(json) !== undefined || parse(tidy(json)) !== undefined) return { json, complete: true };
  }
  return cut;
}
/** The end of the object or list that starts at `i`, or -1. @param {string} s @param {number} i */
function close(s, i) {
  const open = []; let quoted = false;
  for (; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === "\\") i++; else if (c === '"') quoted = false; continue; }
    if (c === '"') quoted = true; else if (c === "{" || c === "[") open.push(c === "{" ? "}" : "]"); else if (c === "}" || c === "]") { if (open.pop() !== c) return -1; if (!open.length) return i; }
  }
  return -1;
}
const parse = (/** @type {string} */ s) => { try { return JSON.parse(s); } catch { return undefined; } };
/** Fixes only what can't change the meaning: comments, commas at the end, Python words and line breaks in texts. @param {string} s */
function tidy(s) {
  return s.replace(/"(?:[^"\\]|\\[\s\S])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\/|\b(?:True|False|None)\b/g, (m) => (m[0] === '"' ? m.replace(/[\n\r\t]/g, (c) => ({ "\n": "\\n", "\r": "\\r", "\t": "\\t" })[c] ?? c) : m[0] === "/" ? "" : { True: "true", False: "false", None: "null" }[m] ?? m))
    .replace(/("(?:[^"\\]|\\.)*")|,(\s*[}\]])/g, (_, q, e) => q ?? e);
}

/** @param {unknown} value @param {Schema} schema @returns {Promise<{ value: any, issues: Issue[] }>} */
async function checkSchema(value, schema) {
  const std = /** @type {any} */ (schema)["~standard"];
  if (std?.validate) { const r = await std.validate(value); return r.issues ? { value, issues: r.issues.map((/** @type {any} */ i) => ({ path: (i.path ?? []).map((/** @type {any} */ p) => `/${String(p?.key ?? p)}`).join("") || "/", message: i.message })) } : { value: r.value, issues: [] }; }
  let v = compiled.get(schema); if (!v) { v = ajv.compile(/** @type {any} */ (schema)); compiled.set(schema, v); }
  if (v(value)) return { value, issues: [] };
  return { value, issues: (v.errors ?? []).map((e) => ({ path: e.instancePath || "/", message: `${e.message ?? "is wrong"}${e.params?.additionalProperty ? `: "${e.params.additionalProperty}"` : e.params?.allowedValues ? `: ${JSON.stringify(e.params.allowedValues)}` : ""}` })) };
}

/** Checks a text or a value that is already parsed. @param {unknown} output @param {Options} options @returns {Promise<Result>} */
export async function validate(output, { schema, check, repair = true }) {
  let value = output, repaired = false;
  if (typeof output === "string") {
    const found = extractJson(output);
    if (!found) return { ok: false, issues: [{ path: "/", message: "There's no JSON in the answer" }] };
    if (!found.complete) return { ok: false, issues: [{ path: "/", message: "The JSON isn't complete. The answer may have been cut off" }] };
    value = parse(found.json);
    if (value === undefined) { const fixed = parse(tidy(found.json)); if (!repair || fixed === undefined) return { ok: false, issues: [{ path: "/", message: "The JSON has a mistake" }] }; value = fixed; repaired = true; }
  }
  const r = await checkSchema(value, schema);
  if (r.issues.length) return { ok: false, issues: r.issues };
  const own = [(await check?.(r.value)) ?? []].flat();
  return own.length ? { ok: false, issues: own.map((message) => ({ path: "/", message })) } : { ok: true, value: r.value, repaired };
}

export class OutputError extends Error {
  /** @param {Issue[]} issues @param {unknown} output @param {number} attempts */
  constructor(issues, output, attempts) { super(`The answer was still wrong after ${attempts} ${attempts === 1 ? "attempt" : "attempts"}: ${issues.slice(0, 3).map((i) => `${i.path} ${i.message}`).join("; ")}`); this.name = "OutputError"; this.issues = issues; this.output = output; this.attempts = attempts; }
}
/** Words for the AI, so that it can correct its answer. @param {Issue[]} issues */
export const feedback = (issues) => `Your answer didn't fit what was asked for:\n${issues.slice(0, 20).map((i) => `- ${i.path}: ${i.message}`).join("\n")}\nReply with the corrected JSON only.`;

/**
 * Asks, checks, and asks again with the mistakes until the answer fits.
 * @param {(retry: { feedback: string, previous: unknown, issues: Issue[] } | null, attempt: number) => Promise<unknown>} ask Calls your AI. Each call costs money.
 * @param {Options & { attempts?: number }} options @returns {Promise<{ value: any, attempts: number, repaired: boolean }>}
 */
export async function askUntilValid(ask, { attempts = 3, ...options }) {
  if (!Number.isInteger(attempts) || attempts < 1) throw new TypeError("attempts must be 1 or more");
  /** @type {{ feedback: string, previous: unknown, issues: Issue[] } | null} */ let retry = null;
  for (let n = 1; ; n++) {
    const output = await ask(retry, n), r = await validate(output, options);
    if (r.ok) return { value: r.value, attempts: n, repaired: r.repaired };
    if (n >= attempts) throw new OutputError(r.issues, output, n);
    retry = { feedback: feedback(r.issues), previous: output, issues: r.issues };
  }
}
