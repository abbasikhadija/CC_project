// UI — syntax colouring for the editor. NOT the graded lexer.
// This file only colours text on screen; it never produces tokens for the
// compiler and its mistakes cannot cause compile errors. The real lexer is
// src/lexer/lexer.ts.
// In: characters of each editor line. Out: a style name per piece of text.

import { StreamLanguage } from "@codemirror/language";

// The 25 reserved keywords from SPEC.md "Tokens".
const KEYWORDS = new Set([
  "story", "start", "var", "character", "item", "scene", "ending", "say", "choice",
  "goto", "if", "else", "when", "give", "take", "has", "random", "true", "false",
  "and", "or", "not", "win", "lose", "neutral",
]);

// A simple line-by-line colourer: comments, strings, numbers, keywords, names.
export const storyScriptHighlight = StreamLanguage.define({
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.peek() === "#") {
      stream.skipToEnd();
      return "comment";
    }
    if (stream.peek() === '"') {
      stream.next();
      // Strings stay on one line; stop at the closing quote or end of line.
      while (!stream.eol() && stream.next() !== '"') { /* keep reading */ }
      return "string";
    }
    if (stream.match(/^[0-9]+/)) return "number";
    if (stream.match(/^[A-Za-z][A-Za-z0-9_]*/)) {
      return KEYWORDS.has(stream.current()) ? "keyword" : "variableName";
    }
    stream.next();
    return "operator";
  },
});
