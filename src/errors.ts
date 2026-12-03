/** Error raised when a schema is malformed or cannot be turned into types. */
export class SchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SchemaError";
  }
}
