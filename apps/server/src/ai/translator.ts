// Port: the rest of the app only knows this interface, so the AI provider can change in one place.
export interface Translator {
  // Returns one Vietnamese text per input text, in the same order and count.
  translateToVietnamese(texts: string[]): Promise<string[]>;
}
