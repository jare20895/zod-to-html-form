/**
 * Field model: a Zod v3 schema read through its `_def` tree. Each leaf becomes one input; unsupported parts
 * are kept in the model as `unsupported` so they are reported, not silently dropped.
 */
import { z } from "zod";

export type FieldKind = "text" | "email" | "url" | "number" | "checkbox" | "date" | "select" | "group" | "unsupported";

export interface Field {
  name: string;
  label: string;
  kind: FieldKind;
  required: boolean;
  description?: string;
  attrs: Record<string, string>; // HTML constraint attributes: minlength, maxlength, pattern, min, max, step
  options?: string[]; // select values
  children?: Field[]; // nested object fields
  reason?: string; // why a field is unsupported
  constraintMessages: Record<string, string>; // message per violated constraint, for setCustomValidity
}

interface Unwrapped {
  schema: z.ZodTypeAny;
  optional: boolean;
  description?: string;
}

const DEFAULT_MESSAGES = {
  required: "This field is required.",
  minlength: "Use at least {n} characters.",
  maxlength: "Use at most {n} characters.",
  pattern: "The value does not match the required format.",
  min: "Use a value of at least {n}.",
  max: "Use a value of at most {n}.",
  email: "Enter an email address.",
  url: "Enter a web address.",
  date: "Enter a valid date.",
};

export function labelFor(name: string): string {
  const spaced = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** Strip optional, nullable, and default wrappers, remembering what they meant. */
export function unwrap(schema: z.ZodTypeAny): Unwrapped {
  let current: z.ZodTypeAny = schema;
  let optional = false;
  let description = schema.description;
  for (let guard = 0; guard < 10; guard++) {
    const def = current._def as { typeName?: string; innerType?: z.ZodTypeAny };
    if (current.description) description = current.description;
    if (def.typeName === "ZodOptional" || def.typeName === "ZodDefault") {
      optional = optional || def.typeName === "ZodOptional" || def.typeName === "ZodDefault";
      current = def.innerType as z.ZodTypeAny;
    } else if (def.typeName === "ZodNullable") {
      optional = true;
      current = def.innerType as z.ZodTypeAny;
    } else {
      break;
    }
  }
  return { schema: current, optional, description };
}

function fill(template: string, n: number | string): string {
  return template.replace("{n}", String(n));
}

interface Check {
  kind: string;
  value?: number | string;
  regex?: RegExp;
  inclusive?: boolean;
}

function stringField(name: string, base: Unwrapped, checks: Check[]): Field {
  let kind: FieldKind = "text";
  const attrs: Record<string, string> = {};
  const messages: Record<string, string> = {};
  for (const check of checks) {
    if (check.kind === "email") {
      kind = "email";
      messages.email = DEFAULT_MESSAGES.email;
    } else if (check.kind === "url") {
      kind = "url";
      messages.url = DEFAULT_MESSAGES.url;
    } else if (check.kind === "min") {
      attrs.minlength = String(check.value);
      messages.minlength = fill(DEFAULT_MESSAGES.minlength, check.value as number);
    } else if (check.kind === "max") {
      attrs.maxlength = String(check.value);
      messages.maxlength = fill(DEFAULT_MESSAGES.maxlength, check.value as number);
    } else if (check.kind === "length") {
      attrs.minlength = attrs.maxlength = String(check.value);
    } else if (check.kind === "regex" && check.regex) {
      attrs.pattern = check.regex.source;
      messages.pattern = DEFAULT_MESSAGES.pattern;
    }
  }
  return fieldBase(name, base, kind, attrs, messages);
}

function fieldBase(
  name: string,
  base: Unwrapped,
  kind: FieldKind,
  attrs: Record<string, string>,
  messages: Record<string, string>,
  extra: Partial<Field> = {},
): Field {
  return {
    name,
    label: labelFor(name),
    kind,
    required: !base.optional,
    description: base.description,
    attrs,
    constraintMessages: { required: DEFAULT_MESSAGES.required, ...messages },
    ...extra,
  };
}

/** Read one schema node into a field. `name` is the input name (dotted for nested objects). */
export function fieldFor(name: string, node: z.ZodTypeAny): Field {
  const base = unwrap(node);
  const def = base.schema._def as Record<string, unknown> & { typeName: string };
  switch (def.typeName) {
    case "ZodString":
      return stringField(name, base, (def.checks as Check[]) ?? []);
    case "ZodNumber": {
      const attrs: Record<string, string> = { step: "any" };
      const messages: Record<string, string> = {};
      for (const check of (def.checks as Check[]) ?? []) {
        if (check.kind === "min") {
          attrs.min = String(check.value);
          messages.min = fill(DEFAULT_MESSAGES.min, check.value as number);
        } else if (check.kind === "max") {
          attrs.max = String(check.value);
          messages.max = fill(DEFAULT_MESSAGES.max, check.value as number);
        } else if (check.kind === "int") {
          attrs.step = "1";
        }
      }
      return fieldBase(name, base, "number", attrs, messages);
    }
    case "ZodBoolean":
      // A boolean schema accepts `false`, but an HTML `required` checkbox blocks submit until it is checked.
      return fieldBase(name, base, "checkbox", {}, {}, { required: false });
    case "ZodDate": {
      const messages = { date: DEFAULT_MESSAGES.date };
      return fieldBase(name, base, "date", {}, messages);
    }
    case "ZodEnum":
      return fieldBase(name, base, "select", {}, {}, { options: [...(def.values as string[])] });
    case "ZodNativeEnum":
      return fieldBase(name, base, "select", {}, {}, { options: Object.values(def.values as Record<string, string>).map(String) });
    case "ZodObject": {
      const shape = (def.shape as () => Record<string, z.ZodTypeAny>)();
      const children = Object.entries(shape).map(([key, child]) => fieldFor(name ? `${name}.${key}` : key, child));
      return fieldBase(name, base, "group", {}, {}, { children });
    }
    default:
      return fieldBase(name, base, "unsupported", {}, {}, {
        reason: `${def.typeName} is not supported in v0.1.0`,
      });
  }
}

/** The top-level fields of an object schema. */
export function formFields(schema: z.ZodTypeAny): Field[] {
  const base = unwrap(schema);
  const def = base.schema._def as { typeName: string; shape?: () => Record<string, z.ZodTypeAny> };
  if (def.typeName !== "ZodObject" || !def.shape) {
    throw new Error("the schema must be a z.object(...) so it can become a form");
  }
  return Object.entries(def.shape()).map(([key, node]) => fieldFor(key, node));
}

export function walk(fields: Field[], visit: (field: Field) => void): void {
  for (const field of fields) {
    visit(field);
    if (field.children) walk(field.children, visit);
  }
}

export { z };
