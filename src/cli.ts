import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { renderHtml } from "./html.js";
import { formFields, walk } from "./model.js";
import { renderReact } from "./react.js";

const USAGE = `usage: zod-form <schema-module.js> [options]

The module must be an ES module (.js or .mjs) that exports a z.object() schema. Compile TypeScript first.

Options:
  --export NAME     the export to read (default "schema")
  --react           write a React component (TSX) instead of a standalone HTML page
  --name NAME       React component name (default SignupForm)
  --title TEXT      page title and heading (HTML)
  --action URL      form action (HTML, default "#")
  --out FILE        write to a file instead of stdout
  -h, --help        show this help

Exit codes: 0 written, 2 usage or invalid input.`;

export async function main(argv: string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        export: { type: "string" },
        react: { type: "boolean" },
        name: { type: "string" },
        title: { type: "string" },
        action: { type: "string" },
        out: { type: "string" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (exc) {
    process.stderr.write(`zod-form: ${(exc as Error).message}\n${USAGE}\n`);
    return 2;
  }
  const { values, positionals } = parsed;
  if (values.help) {
    process.stdout.write(USAGE + "\n");
    return 0;
  }
  if (positionals.length !== 1) {
    process.stderr.write(`zod-form: give one schema module\n${USAGE}\n`);
    return 2;
  }
  const file = resolve(positionals[0]);
  if (/\.(ts|tsx|mts|cts)$/.test(file)) {
    process.stderr.write("zod-form: TypeScript modules are not loaded directly; compile the schema to .js or .mjs first\n");
    return 2;
  }
  let schema: unknown;
  try {
    const mod = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
    schema = mod[values.export ?? "schema"];
  } catch (exc) {
    process.stderr.write(`zod-form: cannot load ${file}: ${(exc as Error).message}\n`);
    return 2;
  }
  if (!schema || typeof (schema as { _def?: unknown })._def !== "object") {
    process.stderr.write(`zod-form: export "${values.export ?? "schema"}" is not a Zod schema\n`);
    return 2;
  }
  let text: string;
  try {
    const fields = formFields(schema as Parameters<typeof formFields>[0]);
    const unsupported: string[] = [];
    walk(fields, (f) => {
      if (f.kind === "unsupported") unsupported.push(f.name);
    });
    if (unsupported.length > 0) process.stderr.write(`zod-form: ${unsupported.length} unsupported field(s) left out of the form: ${unsupported.join(", ")}\n`);
    text = values.react
      ? renderReact(fields, { name: values.name })
      : renderHtml(fields, { title: values.title, action: values.action });
  } catch (exc) {
    process.stderr.write(`zod-form: ${(exc as Error).message}\n`);
    return 2;
  }
  if (values.out) await writeFile(values.out, text, "utf8");
  else process.stdout.write(text);
  return 0;
}
