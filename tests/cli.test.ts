import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { main } from "../src/cli.js";

function capture() {
  const out: string[] = [];
  const err: string[] = [];
  vi.spyOn(process.stdout, "write").mockImplementation((c: string | Uint8Array) => (out.push(String(c)), true));
  vi.spyOn(process.stderr, "write").mockImplementation((c: string | Uint8Array) => (err.push(String(c)), true));
  return { out, err };
}

afterEach(() => vi.restoreAllMocks());

describe("zod-form", () => {
  it("writes a standalone page to stdout by default", async () => {
    const { out, err } = capture();
    expect(await main([resolve("examples/signup.mjs"), "--title", "Sign up"])).toBe(0);
    expect(out.join("")).toMatch(/^<!doctype html>/);
    expect(err.join("")).toContain("1 unsupported field(s) left out of the form: tags");
  });

  it("writes React with --react and a name", async () => {
    const { out } = capture();
    expect(await main([resolve("examples/signup.mjs"), "--react", "--name", "Join"])).toBe(0);
    expect(out.join("")).toContain("export function Join(");
  });

  it("writes to a file with --out", async () => {
    capture();
    const dir = await mkdtemp(join(tmpdir(), "zf-"));
    const file = join(dir, "form.html");
    expect(await main([resolve("examples/signup.mjs"), "--out", file])).toBe(0);
    const { readFile } = await import("node:fs/promises");
    expect(await readFile(file, "utf8")).toContain("<form");
  });

  it("refuses TypeScript modules, missing exports, and non-schemas with exit 2", async () => {
    const { err } = capture();
    expect(await main(["schema.ts"])).toBe(2);
    expect(err.join("")).toContain("compile the schema to .js or .mjs first");
    expect(await main([resolve("examples/signup.mjs"), "--export", "nope"])).toBe(2);
    const dir = await mkdtemp(join(tmpdir(), "zf-bad-"));
    const bad = join(dir, "bad.mjs");
    await writeFile(bad, "export const schema = { not: 'zod' };\n");
    expect(await main([bad])).toBe(2);
    const notObject = join(dir, "string.mjs");
    await writeFile(notObject, 'import { z } from "zod";\nexport const schema = z.string();\n');
    expect(await main([notObject])).toBe(2);
    expect(err.join("")).toMatch(/must be a z\.object|must be a Zod|not a Zod schema/);
  });

  it("exits 2 for usage errors", async () => {
    capture();
    expect(await main([])).toBe(2);
    expect(await main(["a.mjs", "b.mjs"])).toBe(2);
    expect(await main(["--bogus"])).toBe(2);
  });
});
