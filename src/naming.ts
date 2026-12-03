/** Helpers for turning arbitrary schema names into valid TypeScript identifiers. */

const RESERVED = new Set([
  "await", "break", "case", "catch", "class", "const", "continue", "debugger",
  "default", "delete", "do", "else", "enum", "export", "extends", "false",
  "finally", "for", "function", "if", "import", "in", "instanceof", "new",
  "null", "return", "super", "switch", "this", "throw", "true", "try",
  "typeof", "var", "void", "while", "with", "yield", "let", "static",
  "implements", "interface", "package", "private", "protected", "public",
  "abstract", "boolean", "byte", "char", "double", "final", "float", "goto",
  "int", "long", "native", "short", "synchronized", "throws", "transient",
  "volatile", "type", "string", "number", "object", "any", "unknown", "never",
]);

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** "user-address" / "userAddress" / "USER_ADDRESS" -> "UserAddress". */
export function toPascalCase(value: string): string {
  const parts = value.split(/[^A-Za-z0-9]+/).filter((part) => part.length > 0);
  if (parts.length === 0) return "";
  return parts
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

/** True when `name` can be used bare as a TypeScript identifier. */
export function isValidIdentifier(name: string): boolean {
  return IDENTIFIER.test(name) && !RESERVED.has(name);
}

/**
 * Render a property name for an interface member: bare when it is a safe
 * identifier, otherwise a quoted string literal (`"user-name": string`).
 */
export function quoteProperty(name: string): string {
  return isValidIdentifier(name) ? name : JSON.stringify(name);
}
