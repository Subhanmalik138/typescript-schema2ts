#!/usr/bin/env node
/**
 * schema2ts — generate TypeScript types from a JSON Schema file.
 *
 *   schema2ts schema.json [--out types.ts] [--root RootName] [--stdin]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { generateTypes } from "./generator.js";
import { SchemaError } from "./errors.js";

const VERSION = "1.0.0";

const HELP = `schema2ts ${VERSION} — generate TypeScript types from JSON Schema

Usage:
  schema2ts <schema.json> [--out <file.ts>] [--root <Name>] [--stdin] [--no-export]

Arguments:
  <schema.json>        Path to a JSON Schema file (omit with --stdin).

Options:
  --out <file.ts>      Write the generated types to a file instead of stdout.
  --root <Name>        Name of the root type (default: schema title, else "Root").
  --stdin              Read the schema from stdin instead of a file.
  --no-export          Emit declarations without the export keyword.
  --help               Show this help.
  --version            Print the version.

Exit codes:
  0  success (warnings, if any, are printed to stderr)
  1  unreadable input, invalid JSON, or an invalid schema
`;

interface CliOptions {
  inputFile: string | undefined;
  outFile: string | undefined;
  rootName: string | undefined;
  stdin: boolean;
  doExport: boolean;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    inputFile: undefined,
    outFile: undefined,
    rootName: undefined,
    stdin: false,
    doExport: true,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] as string;
    if (arg === "--help" || arg === "-h") {
      process.stdout.write(HELP);
      process.exit(0);
    }
    if (arg === "--version" || arg === "-v") {
      process.stdout.write(`schema2ts ${VERSION}\n`);
      process.exit(0);
    }
    if (arg === "--stdin") {
      options.stdin = true;
    } else if (arg === "--no-export") {
      options.doExport = false;
    } else if (arg === "--out") {
      const value = argv[i + 1];
      if (value === undefined) fail("--out requires a file path.");
      options.outFile = value;
      i += 1;
    } else if (arg === "--root") {
      const value = argv[i + 1];
      if (value === undefined) fail("--root requires a name.");
      options.rootName = value;
      i += 1;
    } else if (arg.startsWith("--")) {
      fail(`Unknown option: ${arg}`);
    } else if (options.inputFile !== undefined) {
      fail(`Unexpected argument: ${arg}`);
    } else {
      options.inputFile = arg;
    }
  }
  if (!options.stdin && options.inputFile === undefined) {
    fail("Missing input: pass a schema file or use --stdin.\n\n" + HELP);
  }
  if (options.stdin && options.inputFile !== undefined) {
    fail("Pass either a schema file or --stdin, not both.");
  }
  return options;
}

function fail(message: string): never {
  process.stderr.write(`schema2ts: ${message}\n`);
  process.exit(1);
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  let raw: string;
  try {
    raw = options.stdin
      ? readFileSync(0, "utf-8")
      : readFileSync(options.inputFile as string, "utf-8");
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    fail(`Cannot read input: ${detail}`);
  }

  let schema: unknown;
  try {
    schema = JSON.parse(raw as string) as unknown;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    fail(`Invalid JSON: ${detail}`);
  }

  let result;
  try {
    result = generateTypes(schema, {
      ...(options.rootName !== undefined ? { rootName: options.rootName } : {}),
      export: options.doExport,
    });
  } catch (error) {
    if (error instanceof SchemaError) fail(error.message);
    throw error;
  }

  for (const warning of result.warnings) {
    process.stderr.write(`schema2ts: warning: ${warning}\n`);
  }
  if (options.outFile !== undefined) {
    writeFileSync(options.outFile, result.code, "utf-8");
  } else {
    process.stdout.write(result.code);
  }
}

main();
