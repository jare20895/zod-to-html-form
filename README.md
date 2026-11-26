# zod-to-html-form

`zod-to-html-form` turns a Zod v3 object schema into an HTML form. Each field becomes an input of the right type, with labels, the constraints from the schema as HTML attributes (`required`, `minlength`, `min`, `pattern`, and so on), and the schema's messages shown inline and linked to the field with ARIA. The output is either a standalone page with a few lines of inline script, or a React component.

## Safe Public Boundary

The generated page makes no network requests and has no external scripts, styles, or images. The tool reads a schema module from your disk and writes HTML or TSX. Nothing is sent anywhere.

## Install

This project is distributed as source on GitHub and is not published to npm. Build a tarball and install it into your project:

```bash
git clone https://github.com/jare20895/zod-to-html-form
cd zod-to-html-form
npm ci
npm run build
npm pack
npm install /absolute/path/to/zod-to-html-form/zod-to-html-form-0.1.0.tgz zod@^3.25.76
```

Requires Node.js 20 or later and Zod 3 (`zod@^3.25.76`). **Zod 4 is not supported in v0.1.0**: its schema internals differ, and the introspection reads Zod 3's `_def` layout.

`npm audit` reports a high-severity advisory on all Zod 3 releases (GHSA-mrhx-c7xc-m3w5: Zod can exhaust memory while *validating* oversized constrained collections; fixed in Zod 4.6.6). This tool only reads a schema's shape to write HTML and never validates data, so the advisory does not apply to what it does. It still applies to your application if you validate untrusted input with Zod 3, which is a reason to plan the move to Zod 4 (see `backlog.md`).

## CLI

```bash
zod-form SCHEMA.mjs [--export schema] [--title TEXT] [--action URL] > form.html
zod-form SCHEMA.mjs --react --name SignupForm > SignupForm.tsx
```

The schema module must be ES module JavaScript (`.js` or `.mjs`) that exports a `z.object(...)`. Compile TypeScript schemas first. Unsupported fields are listed on stderr and left out of the form.

## Library

```ts
import { z } from "zod";
import { formFields, renderHtml, renderReact } from "zod-to-html-form";

const schema = z.object({ name: z.string().min(3), age: z.number().int().min(18) });
const fields = formFields(schema);
const html = renderHtml(fields, { title: "Join" });
const tsx = renderReact(fields, { name: "JoinForm" });
```

## Mapping

| Zod | Input |
| --- | --- |
| `z.string()` | `type="text"` |
| `.email()` | `type="email"` |
| `.url()` | `type="url"` |
| `.min(n)`, `.max(n)`, `.length(n)` | `minlength`, `maxlength` |
| `.regex(r)` | `pattern` |
| `z.number()` | `type="number"`, `step="any"` (or `step="1"` with `.int()`) |
| `.min(n)`, `.max(n)` on numbers | `min`, `max` |
| `z.boolean()` | `type="checkbox"`, never `required` (a required checkbox would force it to be ticked, and `false` is valid). An unticked checkbox is not sent by browsers, so parse the form data with that in mind, for example `z.coerce.boolean().default(false)`. |
| `z.date()` | `type="date"` |
| `z.enum([...])`, `z.nativeEnum(...)` | `<select>` with the options |
| `z.object({...})` | `<fieldset>` with dotted field names (`address.city`) |
| `.optional()`, `.nullable()`, `.default(...)` | Not `required` |
| `.describe("...")` | A hint under the label |
| `z.array`, `z.union`, anything else | Not shown; reported on stderr and in the page |

Labels come from the field name (`firstName` → "First Name").

## Validation in the browser

The page runs native constraint validation. A small inline script maps the browser's validity state to the schema's message for that constraint (for example "Use at least 3 characters.") and shows it next to the field with `aria-invalid`. **The Zod schema itself is not run in the browser.** The browser checks the same constraints the schema declares, but cross-field rules, transforms, and refinements are not checked there. Validate with Zod on the server too.

The React output relies on native constraints only, and `onSubmit` receives the form values as strings.

## Not in v0.1.0

- Arrays with add and remove.
- Unions and discriminated unions.
- Zod 4.
- A TypeScript schema loader.

See `issues.md` and `backlog.md`.

## Non-goals

- Running Zod in the browser or bundling it.
- Refinements and cross-field rules in the form.
- Styling. The output has class hooks but no CSS.

## Development

```bash
npm install
npm test
npm run build
npm run lint
```

See [validation.md](validation.md) for the executed evidence, [issues.md](issues.md) for known defects, and [backlog.md](backlog.md) for planned work.
