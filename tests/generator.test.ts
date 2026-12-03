import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { generateTypes } from "../src/generator.js";

function code(schema: unknown, options?: { rootName?: string; export?: boolean; banner?: boolean }): string {
  return generateTypes(schema, { banner: false, ...options }).code;
}

describe("primitives and literals", () => {
  test("string/number/integer/boolean/null map to TS primitives", () => {
    const out = code({
      type: "object",
      properties: {
        name: { type: "string" },
        age: { type: "integer" },
        score: { type: "number" },
        active: { type: "boolean" },
        note: { type: "null" },
      },
      required: ["name", "age", "score", "active", "note"],
    });
    assert.match(out, /name: string;/);
    assert.match(out, /age: number;/);
    assert.match(out, /score: number;/);
    assert.match(out, /active: boolean;/);
    assert.match(out, /note: null;/);
  });

  test("a schema with no type becomes unknown", () => {
    const out = code({ type: "object", properties: { anything: {} }, required: ["anything"] });
    assert.match(out, /anything: unknown;/);
  });

  test("boolean schema true is unknown, false is never", () => {
    assert.match(code(true), /export type Root = unknown;/);
    assert.match(code(false), /export type Root = never;/);
  });

  test("enum of strings becomes a literal union", () => {
    const out = code({
      type: "object",
      properties: { role: { enum: ["admin", "editor", "viewer"] } },
      required: ["role"],
    });
    assert.match(out, /role: "admin" \| "editor" \| "viewer";/);
  });

  test("enum with mixed literal types and duplicates is deduplicated", () => {
    const out = code({
      type: "object",
      properties: { mixed: { enum: [1, 1, "a", true, null] } },
      required: ["mixed"],
    });
    assert.match(out, /mixed: 1 \| "a" \| true \| null;/);
  });

  test("const becomes a literal type", () => {
    const out = code({
      type: "object",
      properties: { kind: { const: "user" } },
      required: ["kind"],
    });
    assert.match(out, /kind: "user";/);
  });

  test("non-literal enum values are skipped with a warning", () => {
    const result = generateTypes(
      { type: "object", properties: { bad: { enum: [{ a: 1 }] } }, required: ["bad"] },
      { banner: false },
    );
    assert.match(result.code, /bad: unknown;/);
    assert.equal(result.warnings.length, 1);
    assert.match(result.warnings[0] as string, /non-literal enum/);
  });
});

describe("objects", () => {
  test("required properties are mandatory, others optional", () => {
    const out = code({
      type: "object",
      properties: { id: { type: "string" }, nick: { type: "string" } },
      required: ["id"],
    });
    assert.match(out, /id: string;/);
    assert.match(out, /nick\?: string;/);
  });

  test("nested objects become named interfaces with path-based names", () => {
    const out = code({
      type: "object",
      properties: {
        address: {
          type: "object",
          properties: { city: { type: "string" } },
          required: ["city"],
        },
      },
      required: ["address"],
    });
    assert.match(out, /export interface Root \{/);
    assert.match(out, /address: RootAddress;/);
    assert.match(out, /export interface RootAddress \{/);
    assert.match(out, /city: string;/);
  });

  test("schema title wins over the path-derived name", () => {
    const out = code({
      type: "object",
      properties: {
        home: {
          title: "PostalAddress",
          type: "object",
          properties: { zip: { type: "string" } },
        },
      },
      required: ["home"],
    });
    assert.match(out, /home: PostalAddress;/);
    assert.match(out, /export interface PostalAddress \{/);
  });

  test("root title becomes the root interface name", () => {
    const out = code({
      title: "User",
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    });
    assert.match(out, /export interface User \{/);
    assert.doesNotMatch(out, /export type Root/);
  });

  test("explicit rootName overrides the title", () => {
    const out = code(
      { title: "User", type: "object", properties: {} },
      { rootName: "Account" },
    );
    assert.match(out, /export interface Account \{/);
  });

  test("kebab-case and spaced property names are quoted", () => {
    const out = code({
      type: "object",
      properties: {
        "user-name": { type: "string" },
        "full name": { type: "string" },
        class: { type: "string" },
      },
      required: ["user-name", "full name", "class"],
    });
    assert.match(out, /"user-name": string;/);
    assert.match(out, /"full name": string;/);
    assert.match(out, /"class": string;/);
  });

  test("additionalProperties true adds a string index signature", () => {
    const out = code({ type: "object", additionalProperties: true });
    assert.match(out, /\[key: string\]: unknown;/);
  });

  test("additionalProperties with a schema types the index signature", () => {
    const out = code({ type: "object", additionalProperties: { type: "number" } });
    assert.match(out, /\[key: string\]: number;/);
  });

  test("additionalProperties false adds no index signature", () => {
    const out = code({
      type: "object",
      properties: { a: { type: "string" } },
      additionalProperties: false,
    });
    assert.doesNotMatch(out, /\[key: string\]/);
  });

  test("object without type keyword is inferred from properties", () => {
    const out = code({ properties: { a: { type: "string" } }, required: ["a"] });
    assert.match(out, /export interface Root \{/);
    assert.match(out, /a: string;/);
  });

  test("descriptions become JSDoc comments on interfaces and properties", () => {
    const out = code({
      description: "A user of the system.",
      type: "object",
      properties: {
        id: { type: "string", description: "The unique id." },
      },
      required: ["id"],
    });
    assert.match(out, /\/\*\* A user of the system\. \*\//);
    assert.match(out, /\/\*\* The unique id\. \*\//);
  });

  test("two properties with the same object shape get distinct interface names", () => {
    const shape = { type: "object", properties: { x: { type: "number" } } };
    const out = code({
      type: "object",
      properties: { a: shape, b: { ...shape } },
      required: ["a", "b"],
    });
    assert.match(out, /a: RootA;/);
    assert.match(out, /b: RootB;/);
    assert.match(out, /export interface RootA \{/);
    assert.match(out, /export interface RootB \{/);
  });
});

describe("arrays", () => {
  test("typed arrays become T[]", () => {
    const out = code({
      type: "object",
      properties: { tags: { type: "array", items: { type: "string" } } },
      required: ["tags"],
    });
    assert.match(out, /tags: string\[\];/);
  });

  test("arrays of objects name the item interface", () => {
    const out = code({
      type: "object",
      properties: {
        items: {
          type: "array",
          items: { type: "object", properties: { sku: { type: "string" } } },
        },
      },
      required: ["items"],
    });
    assert.match(out, /items: RootItemsItem\[\];/);
    assert.match(out, /export interface RootItemsItem \{/);
  });

  test("prefixItems become tuple types", () => {
    const out = code({
      type: "object",
      properties: {
        point: { type: "array", prefixItems: [{ type: "number" }, { type: "number" }] },
      },
      required: ["point"],
    });
    assert.match(out, /point: \[number, number\];/);
  });

  test("prefixItems with items adds a rest element", () => {
    const out = code({
      type: "object",
      properties: {
        row: {
          type: "array",
          prefixItems: [{ type: "string" }],
          items: { type: "number" },
        },
      },
      required: ["row"],
    });
    assert.match(out, /row: \[string, \.\.\.number\[\]\];/);
  });

  test("array with no items becomes unknown[]", () => {
    const out = code({
      type: "object",
      properties: { values: { type: "array" } },
      required: ["values"],
    });
    assert.match(out, /values: unknown\[\];/);
  });
});

describe("composition", () => {
  test("anyOf becomes a union", () => {
    const out = code({
      type: "object",
      properties: { value: { anyOf: [{ type: "string" }, { type: "number" }] } },
      required: ["value"],
    });
    assert.match(out, /value: string \| number;/);
  });

  test("oneOf becomes a union", () => {
    const out = code({
      type: "object",
      properties: { value: { oneOf: [{ type: "string" }, { type: "boolean" }] } },
      required: ["value"],
    });
    assert.match(out, /value: string \| boolean;/);
  });

  test("allOf becomes an intersection of named types", () => {
    const out = code({
      allOf: [
        { type: "object", properties: { a: { type: "string" } }, required: ["a"] },
        { type: "object", properties: { b: { type: "number" } }, required: ["b"] },
      ],
    });
    assert.match(out, /export type Root = Root0 & Root1;/);
    assert.match(out, /export interface Root0 \{/);
    assert.match(out, /export interface Root1 \{/);
  });

  test("type arrays become unions", () => {
    const out = code({
      type: "object",
      properties: { maybe: { type: ["string", "null"] } },
      required: ["maybe"],
    });
    assert.match(out, /maybe: string \| null;/);
  });

  test("duplicate union members are deduplicated", () => {
    const out = code({
      type: "object",
      properties: { value: { anyOf: [{ type: "string" }, { type: "string" }] } },
      required: ["value"],
    });
    assert.match(out, /value: string;/);
  });
});

describe("$ref", () => {
  test("local $ref to $defs resolves to a named interface", () => {
    const out = code({
      type: "object",
      properties: { address: { $ref: "#/$defs/Address" } },
      required: ["address"],
      $defs: {
        Address: {
          type: "object",
          properties: { city: { type: "string" } },
          required: ["city"],
        },
      },
    });
    assert.match(out, /address: Address;/);
    assert.match(out, /export interface Address \{/);
  });

  test("local $ref to definitions works too", () => {
    const out = code({
      type: "object",
      properties: { owner: { $ref: "#/definitions/Person" } },
      required: ["owner"],
      definitions: {
        Person: { type: "object", properties: { name: { type: "string" } } },
      },
    });
    assert.match(out, /owner: Person;/);
  });

  test("the same definition referenced twice is emitted once", () => {
    const out = code({
      type: "object",
      properties: {
        home: { $ref: "#/$defs/Address" },
        work: { $ref: "#/$defs/Address" },
      },
      required: ["home", "work"],
      $defs: {
        Address: { type: "object", properties: { city: { type: "string" } } },
      },
    });
    assert.equal(out.match(/export interface Address \{/g)?.length, 1);
  });

  test("recursive $refs terminate with a self-referencing interface", () => {
    const out = code({
      $defs: {
        Node: {
          type: "object",
          properties: {
            value: { type: "string" },
            next: { $ref: "#/$defs/Node" },
          },
          required: ["value"],
        },
      },
      $ref: "#/$defs/Node",
    });
    assert.match(out, /export interface Node \{/);
    assert.match(out, /next\?: Node;/);
    assert.match(out, /export type Root = Node;/);
  });

  test("unresolvable $ref becomes unknown with a warning", () => {
    const result = generateTypes(
      { type: "object", properties: { x: { $ref: "#/$defs/Missing" } }, required: ["x"] },
      { banner: false },
    );
    assert.match(result.code, /x: unknown;/);
    assert.equal(result.warnings.length, 1);
    assert.match(result.warnings[0] as string, /Unresolvable/);
  });

  test("external $ref becomes unknown with a warning", () => {
    const result = generateTypes(
      { type: "object", properties: { x: { $ref: "https://example.com/s.json" } }, required: ["x"] },
      { banner: false },
    );
    assert.match(result.code, /x: unknown;/);
    assert.match(result.warnings[0] as string, /external/);
  });

  test("unused definitions are not emitted", () => {
    const out = code({
      type: "object",
      properties: { a: { type: "string" } },
      $defs: { Unused: { type: "object", properties: { z: { type: "string" } } } },
    });
    assert.doesNotMatch(out, /Unused/);
  });

  test("$ref to a primitive definition inlines the primitive", () => {
    const out = code({
      type: "object",
      properties: { count: { $ref: "#/$defs/Count" } },
      required: ["count"],
      $defs: { Count: { type: "integer" } },
    });
    assert.match(out, /count: number;/);
    assert.doesNotMatch(out, /interface Count/);
  });
});

describe("output shape", () => {
  test("banner is emitted by default and root alias exists for non-object roots", () => {
    const result = generateTypes({ enum: ["a", "b"] });
    assert.match(result.code, /^\/\/ Generated by schema2ts/);
    assert.match(result.code, /export type Root = "a" \| "b";/);
  });

  test("export can be disabled", () => {
    const out = code(
      { type: "object", properties: { a: { type: "string" } } },
      { export: false },
    );
    assert.match(out, /^interface Root \{/m);
    assert.doesNotMatch(out, /export/);
  });

  test("invalid schema values throw SchemaError", () => {
    assert.throws(() => generateTypes(42), /Invalid schema/);
    assert.throws(() => generateTypes("nope"), /Invalid schema/);
    assert.throws(() => generateTypes(null), /Invalid schema/);
  });

  test("generated code ends with a newline", () => {
    assert.ok(code({ type: "string" }).endsWith("\n"));
  });
});
