import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { formFields } from "../src/model.js";
import { renderHtml, escapeHtml } from "../src/html.js";

const schema = z.object({
  name: z.string().min(3).describe("Your <full> name"),
  email: z.string().email(),
  age: z.number().int().min(18).max(120),
  plan: z.enum(["free", "pro"]),
});

const page = () => renderHtml(formFields(schema), { title: "Join", action: "/join" });

describe("standalone HTML", () => {
  it("labels every control and links it to its messages", () => {
    const html = page();
    expect(html).toContain('<label for="f-name">Name <span aria-hidden="true">*</span></label>');
    expect(html).toMatch(/<input type="text" name="name" id="f-name" data-zod-field="name" required aria-describedby="f-name-hint f-name-error" minlength="3">/);
    expect(html).toContain('id="f-name-error"');
  });

  it("uses the constraint attributes and select options", () => {
    const html = page();
    expect(html).toContain('type="email"');
    // Attribute order is not part of the contract, so each constraint is checked on its own.
    expect(html).toMatch(/<input type="number" name="age"[^>]*\bmin="18"/);
    expect(html).toMatch(/<input type="number" name="age"[^>]*\bmax="120"/);
    expect(html).toMatch(/<input type="number" name="age"[^>]*\bstep="1"/);
    expect(html).toContain('<option value="pro">pro</option>');
  });

  it("escapes descriptions and labels, so markup in them cannot break the page", () => {
    const html = page();
    expect(html).toContain("Your &lt;full&gt; name");
    expect(html).not.toContain("<full>");
    expect(escapeHtml(`"><script>`)).toBe("&quot;&gt;&lt;script&gt;");
  });

  it("makes no network requests: no external scripts, styles, or images", () => {
    const html = page();
    expect(html).not.toMatch(/<(script|link|img)[^>]+(src|href)="https?:/);
  });

  it("reports unsupported fields in the page instead of hiding them", () => {
    const html = renderHtml(formFields(z.object({ tags: z.array(z.string()) })));
    expect(html).toContain("Tags cannot be shown");
  });

  it("runs the inline script in a DOM: a required field shows its message and aria-invalid toggles", () => {
    const dom = new JSDOM(page(), { runScripts: "dangerously" });
    const doc = dom.window.document;
    const name = doc.getElementById("f-name") as HTMLInputElement;
    name.value = "";
    name.dispatchEvent(new dom.window.Event("input"));
    expect(doc.getElementById("f-name-error")?.textContent).toBe("This field is required.");
    expect(name.getAttribute("aria-invalid")).toBe("true");
    name.value = "Ann";
    name.dispatchEvent(new dom.window.Event("input"));
    expect(doc.getElementById("f-name-error")?.textContent).toBe("");
    expect(name.getAttribute("aria-invalid")).toBe("false");
  });

  it("maps minlength to the schema's message (jsdom does not implement tooShort, so validity is stubbed)", () => {
    const dom = new JSDOM(page(), { runScripts: "dangerously" });
    const doc = dom.window.document;
    const name = doc.getElementById("f-name") as HTMLInputElement;
    const stub = { valueMissing: false, tooShort: true, tooLong: false, patternMismatch: false, rangeUnderflow: false, rangeOverflow: false, typeMismatch: false, badInput: false };
    Object.defineProperty(name, "validity", { value: stub, configurable: true });
    name.value = "ab";
    name.dispatchEvent(new dom.window.Event("input"));
    expect(doc.getElementById("f-name-error")?.textContent).toBe("Use at least 3 characters.");
  });

  it("shows the number and email messages from the schema", () => {
    const dom = new JSDOM(page(), { runScripts: "dangerously" });
    const doc = dom.window.document;
    const age = doc.getElementById("f-age") as HTMLInputElement;
    age.value = "17";
    age.dispatchEvent(new dom.window.Event("input"));
    expect(doc.getElementById("f-age-error")?.textContent).toBe("Use a value of at least 18.");
    const email = doc.getElementById("f-email") as HTMLInputElement;
    email.value = "not-an-email";
    email.dispatchEvent(new dom.window.Event("input"));
    expect(doc.getElementById("f-email-error")?.textContent).toBe("Enter an email address.");
  });

  it("blocks a submit with invalid fields the user never touched, shows every message and focuses the first problem", () => {
    const dom = new JSDOM(page(), { runScripts: "dangerously", pretendToBeVisual: true });
    const doc = dom.window.document;
    doc.body.focus();
    const submit = new dom.window.Event("submit", { cancelable: true, bubbles: true });
    doc.querySelector("form")!.dispatchEvent(submit);
    expect(submit.defaultPrevented).toBe(true);
    expect(doc.getElementById("f-name-error")?.textContent).toBe("This field is required.");
    expect(doc.getElementById("f-email-error")?.textContent).toBe("This field is required.");
    expect(doc.getElementById("f-age-error")?.textContent).toBe("This field is required.");
    expect(doc.activeElement?.id).toBe("f-name");
  });

  it("lets a valid form submit", () => {
    const dom = new JSDOM(page(), { runScripts: "dangerously", pretendToBeVisual: true });
    const doc = dom.window.document;
    const set = (id: string, value: string) => ((doc.getElementById(id) as HTMLInputElement).value = value);
    set("f-name", "Ann Lee");
    set("f-email", "ann@example.com");
    set("f-age", "30");
    set("f-plan", "pro");
    const submit = new dom.window.Event("submit", { cancelable: true, bubbles: true });
    doc.querySelector("form")!.dispatchEvent(submit);
    expect(submit.defaultPrevented).toBe(false);
  });

  it("lets an unticked boolean checkbox submit: the browser must not require it", () => {
    const html = renderHtml(formFields(z.object({ agree: z.boolean() })));
    expect(html).toMatch(/<input type="checkbox" name="agree"(?![^>]*\brequired\b)[^>]*>/);
    const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true });
    const submit = new dom.window.Event("submit", { cancelable: true, bubbles: true });
    dom.window.document.querySelector("form")!.dispatchEvent(submit);
    expect(submit.defaultPrevented).toBe(false);
  });

  it("matches the committed example page", async () => {
    const expected = await readFile(resolve("examples/signup.html"), "utf8");
    const { schema: signup } = (await import("../examples/signup.mjs")) as { schema: Parameters<typeof formFields>[0] };
    expect(renderHtml(formFields(signup), { title: "Sign up" })).toBe(expected);
  });
});
