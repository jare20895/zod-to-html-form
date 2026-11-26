import { walk, type Field } from "./model.js";

export interface HtmlOptions {
  title?: string;
  action?: string;
  method?: "get" | "post";
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const idFor = (name: string) => `f-${name.replace(/[^A-Za-z0-9_-]/g, "-")}`;

function attrText(attrs: Record<string, string>): string {
  return Object.entries(attrs).map(([k, v]) => ` ${k}="${escapeHtml(v)}"`).join("");
}

function fieldHtml(field: Field, indent: string): string {
  const id = idFor(field.name);
  if (field.kind === "unsupported") {
    return `${indent}<p class="unsupported" role="note">${escapeHtml(field.label)} cannot be shown: ${escapeHtml(field.reason ?? "unsupported type")}.</p>`;
  }
  if (field.kind === "group") {
    const children = (field.children ?? []).map((c) => fieldHtml(c, indent + "  ")).join("\n");
    return `${indent}<fieldset>\n${indent}  <legend>${escapeHtml(field.label)}</legend>\n${children}\n${indent}</fieldset>`;
  }
  const hint = field.description ? `${indent}  <p class="hint" id="${id}-hint">${escapeHtml(field.description)}</p>` : "";
  const describedBy = [field.description ? `${id}-hint` : "", `${id}-error`].filter(Boolean).join(" ");
  const common = `name="${escapeHtml(field.name)}" id="${id}" data-zod-field="${escapeHtml(field.name)}"${field.required ? " required" : ""} aria-describedby="${describedBy}"`;
  let control: string;
  if (field.kind === "select") {
    const options = (field.options ?? []).map((o) => `${indent}    <option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`).join("\n");
    control = `${indent}  <select ${common}>\n${indent}    <option value="">Choose…</option>\n${options}\n${indent}  </select>`;
  } else if (field.kind === "checkbox") {
    return [
      `${indent}<div class="field checkbox">`,
      `${indent}  <input type="checkbox" ${common} value="true">`,
      `${indent}  <label for="${id}">${escapeHtml(field.label)}</label>`,
      hint,
      `${indent}  <span class="error" id="${id}-error" aria-live="polite"></span>`,
      `${indent}</div>`,
    ].filter(Boolean).join("\n");
  } else {
    const type = field.kind === "text" ? "text" : field.kind;
    control = `${indent}  <input type="${type}" ${common}${attrText(field.attrs)}>`;
  }
  return [
    `${indent}<div class="field">`,
    `${indent}  <label for="${id}">${escapeHtml(field.label)}${field.required ? " <span aria-hidden=\"true\">*</span>" : ""}</label>`,
    control,
    hint,
    `${indent}  <span class="error" id="${id}-error" aria-live="polite"></span>`,
    `${indent}</div>`,
  ].filter(Boolean).join("\n");
}

const SCRIPT = `(function () {
  var messages = JSON.parse(document.getElementById("zod-messages").textContent);
  var checks = [];
  var form = null;
  document.querySelectorAll("[data-zod-field]").forEach(function (input) {
    var key = input.getAttribute("data-zod-field");
    var out = document.getElementById("f-" + key.replace(/[^A-Za-z0-9_-]/g, "-") + "-error");
    var m = messages[key] || {};
    function check() {
      var v = input.validity;
      var msg = "";
      if (v.valueMissing) msg = m.required;
      else if (v.tooShort) msg = m.minlength;
      else if (v.tooLong) msg = m.maxlength;
      else if (v.patternMismatch) msg = m.pattern;
      else if (v.rangeUnderflow) msg = m.min;
      else if (v.rangeOverflow) msg = m.max;
      else if (v.typeMismatch) msg = m[input.type] || "Enter a valid value.";
      else if (v.badInput) msg = m.date || "Enter a valid value.";
      input.setAttribute("aria-invalid", msg ? "true" : "false");
      if (out) out.textContent = msg || "";
      return !msg;
    }
    checks.push({ input: input, check: check });
    form = form || input.form;
    input.addEventListener("input", check);
    input.addEventListener("blur", check);
  });
  // The form has novalidate, so nothing else stops an invalid submit: check every field, block it, and focus the first problem.
  if (form) form.addEventListener("submit", function (event) {
    var first = null;
    checks.forEach(function (entry) { if (!entry.check() && !first) first = entry.input; });
    if (first) { event.preventDefault(); first.focus(); }
  });
})();`;

/** Standalone page: native constraint validation with the Zod messages shown inline. No network requests. */
export function renderHtml(fields: Field[], options: HtmlOptions = {}): string {
  const title = escapeHtml(options.title ?? "Form");
  const action = escapeHtml(options.action ?? "#");
  const method = options.method ?? "post";
  const messages: Record<string, Record<string, string>> = {};
  walk(fields, (f) => {
    if (f.kind !== "group" && f.kind !== "unsupported") messages[f.name] = f.constraintMessages;
  });
  const json = JSON.stringify(messages).replace(/</g, "\\u003c");
  const body = fields.map((f) => fieldHtml(f, "    ")).join("\n");
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    `  <title>${title}</title>`,
    "</head>",
    "<body>",
    `  <form method="${method}" action="${action}" novalidate>`,
    `    <h1>${title}</h1>`,
    body,
    '    <button type="submit">Submit</button>',
    "  </form>",
    `  <script type="application/json" id="zod-messages">${json}</script>`,
    `  <script>${SCRIPT}</script>`,
    "</body>",
    "</html>",
    "",
  ].join("\n");
}
