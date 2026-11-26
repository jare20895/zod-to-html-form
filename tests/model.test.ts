import { describe, expect, it } from "vitest";
import { z } from "zod";
import { fieldFor, formFields, labelFor, walk, type Field } from "../src/model.js";

const find = (fields: Field[], name: string) => {
  let hit: Field | undefined;
  walk(fields, (f) => {
    if (f.name === name) hit = f;
  });
  if (!hit) throw new Error(`no field ${name}`);
  return hit;
};

describe("Zod to fields", () => {
  const schema = z.object({
    name: z.string().min(3).max(40).describe("Full name"),
    email: z.string().email(),
    site: z.string().url().optional(),
    code: z.string().regex(/^[A-Z]{3}$/),
    age: z.number().int().min(18).max(120),
    price: z.number().min(0),
    subscribed: z.boolean(),
    joined: z.date(),
    plan: z.enum(["free", "pro"]),
    nickname: z.string().nullable(),
    note: z.string().default("none"),
  });

  it("maps each Zod type to the input kind and constraint attributes", () => {
    const fields = formFields(schema);
    expect(find(fields, "name")).toMatchObject({ kind: "text", required: true, description: "Full name", attrs: { minlength: "3", maxlength: "40" } });
    expect(find(fields, "email").kind).toBe("email");
    expect(find(fields, "site")).toMatchObject({ kind: "url", required: false });
    expect(find(fields, "code").attrs.pattern).toBe("^[A-Z]{3}$");
    expect(find(fields, "age")).toMatchObject({ kind: "number", attrs: { min: "18", max: "120", step: "1" } });
    expect(find(fields, "price").attrs).toEqual({ min: "0", step: "any" });
    expect(find(fields, "subscribed").kind).toBe("checkbox");
    // z.boolean() accepts false, so the checkbox must not be `required` (that would force it to be ticked).
    expect(find(fields, "subscribed").required).toBe(false);
    expect(find(fields, "joined").kind).toBe("date");
    expect(find(fields, "plan")).toMatchObject({ kind: "select", options: ["free", "pro"] });
  });

  it("treats nullable and defaulted fields as optional", () => {
    const fields = formFields(schema);
    expect(find(fields, "nickname").required).toBe(false);
    expect(find(fields, "note").required).toBe(false);
  });

  it("keeps the constraint messages for client-side validity", () => {
    const f = find(formFields(schema), "name");
    expect(f.constraintMessages.minlength).toBe("Use at least 3 characters.");
    expect(f.constraintMessages.required).toBe("This field is required.");
  });

  it("nests objects as groups with dotted names", () => {
    const nested = z.object({ address: z.object({ city: z.string(), zip: z.string().min(5) }) });
    const fields = formFields(nested);
    expect(fields[0]).toMatchObject({ kind: "group", label: "Address" });
    expect(find(fields, "address.zip").attrs.minlength).toBe("5");
  });

  it("reports unsupported types instead of dropping them", () => {
    const fields = formFields(z.object({ tags: z.array(z.string()) }));
    expect(fields[0]).toMatchObject({ kind: "unsupported" });
    expect(fields[0].reason).toMatch(/ZodArray is not supported/);
  });

  it("refuses a schema that is not an object", () => {
    expect(() => formFields(z.string())).toThrow(/z\.object/);
  });

  it("labels fields from camel case and separators", () => {
    expect(labelFor("firstName")).toBe("First Name");
    expect(labelFor("zip_code")).toBe("Zip code");
    expect(fieldFor("x", z.string()).label).toBe("X");
  });
});
