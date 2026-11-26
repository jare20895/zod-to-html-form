import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { formFields } from "../src/model.js";
import { renderReact } from "../src/react.js";

describe("React output", () => {
  const fields = formFields(z.object({ name: z.string().min(3), age: z.number().min(18).max(120), plan: z.enum(["a", "b"]) }));
  const tsx = renderReact(fields, { name: "Join" });

  it("exports a named component with an onSubmit that receives the form values", () => {
    expect(tsx).toContain("export function Join({ onSubmit }: JoinProps)");
    expect(tsx).toContain("new FormData(event.currentTarget)");
    expect(tsx).toContain("event.preventDefault()");
  });

  it("writes numeric constraints as numbers and string constraints as strings", () => {
    expect(tsx).toContain("minLength={3}");
    expect(tsx).toContain("min={18}");
    expect(tsx).toContain("max={120}");
  });

  it("refuses a component name that is not PascalCase", () => {
    expect(() => renderReact(fields, { name: "bad name" })).toThrow(/PascalCase/);
  });

  it("matches the committed example component", async () => {
    const expected = await readFile(resolve("examples/SignupForm.tsx"), "utf8");
    const { schema } = (await import("../examples/signup.mjs")) as { schema: Parameters<typeof formFields>[0] };
    expect(renderReact(formFields(schema), { name: "SignupForm" })).toBe(expected);
  });
});
