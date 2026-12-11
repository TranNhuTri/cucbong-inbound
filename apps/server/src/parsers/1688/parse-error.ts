// Thrown when the raw data cannot become an order at all (not for a single missing field).
export class ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ParseError";
  }
}
