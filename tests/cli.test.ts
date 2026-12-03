import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const CLI = fileURLToPath(new URL("../src/cli.js", import.meta.url));

const SCHEMA = {
  title: "User",
  type: "object",
  properties: {
    id: { type: "string" },
    role: { enum: ["admin", "member"] },
  },
  required: ["id", "role"],
};

function run(args: string[], stdin?: string) {
  return spawnSync(process.execPath, [CLI, ...args], {
    input: stdin,
    encoding: "utf-8",
  });
}

function withTempDir<T>(fn: (dir: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "schema2ts-test-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("CLI", () => {
  test("generates types from a schema file to stdout", () => {
    withTempDir((dir) => {
      const schemaPath = join(dir, "schema.json");
      writeFileSync(schemaPath, JSON.stringify(SCHEMA));
      const result = run([schemaPath]);
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /export interface User \{/);
      assert.match(result.stdout, /role: "admin" \| "member";/);
    });
  });

  test("--out writes the file and prints nothing to stdout", () => {
    withTempDir((dir) => {
      const schemaPath = join(dir, "schema.json");
      const outPath = join(dir, "types.ts");
      writeFileSync(schemaPath, JSON.stringify(SCHEMA));
      const result = run([schemaPath, "--out", outPath]);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, "");
      assert.match(readFileSync(outPath, "utf-8"), /export interface User \{/);
    });
  });

  test("--root renames the root type", () => {
    withTempDir((dir) => {
      const schemaPath = join(dir, "schema.json");
      writeFileSync(schemaPath, JSON.stringify({ type: "object", properties: {} }));
      const result = run([schemaPath, "--root", "Account"]);
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /export interface Account \{/);
    });
  });

  test("--stdin reads the schema from stdin", () => {
    const result = run(["--stdin"], JSON.stringify(SCHEMA));
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /export interface User \{/);
  });

  test("--no-export omits the export keyword", () => {
    const result = run(["--stdin", "--no-export"], JSON.stringify(SCHEMA));
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stdout, /export/);
  });

  test("warnings go to stderr but the exit code stays 0", () => {
    const result = run(
      ["--stdin"],
      JSON.stringify({ type: "object", properties: { x: { $ref: "#/$defs/Nope" } } }),
    );
    assert.equal(result.status, 0);
    assert.match(result.stdout, /x\?: unknown;/);
    assert.match(result.stderr, /warning: Unresolvable/);
  });

  test("missing file exits 1 with a clear error", () => {
    const result = run(["/does/not/exist.json"]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Cannot read input/);
  });

  test("invalid JSON exits 1 with a clear error", () => {
    const result = run(["--stdin"], "{not json");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Invalid JSON/);
  });

  test("no input exits 1 and shows usage", () => {
    const result = run([]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Missing input/);
    assert.match(result.stderr, /Usage:/);
  });

  test("unknown option exits 1", () => {
    const result = run(["--bogus"]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Unknown option/);
  });

  test("--help exits 0 and prints usage", () => {
    const result = run(["--help"]);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /Usage:/);
  });

  test("--version exits 0 and prints the version", () => {
    const result = run(["--version"]);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /schema2ts 1\.0\.0/);
  });

  test("the installed bin works via npm start-style invocation", () => {
    // Smoke test: the CLI file is directly executable through node.
    const out = execFileSync(process.execPath, [CLI, "--version"], { encoding: "utf-8" });
    assert.match(out, /schema2ts 1\.0\.0/);
  });
});
