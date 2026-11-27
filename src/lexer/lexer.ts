// Lexer phase (lexical analysis).
// In: the source text. Out: a list of Tokens that always ends with EOF, plus
// lexical Diagnostics (L01 unexpected character, L02 unterminated string,
// L03 number too large).
// The lexer reads the text left to right one character at a time. It keeps
// going after an error, so one run lists every lexical error.

import type { Diagnostic, Token, TokenType } from "../shared/types";
import { makeDiagnostic } from "../shared/diagnostics";

export interface LexResult {
  tokens: Token[];
  diagnostics: Diagnostic[];
}

// The 25 reserved keywords (SPEC "Tokens", D2). Case-sensitive, so "Scene"
// and "scenery" are not in here and become identifiers.
const KEYWORDS: Record<string, TokenType> = {
  story: "STORY", start: "START", var: "VAR", character: "CHARACTER", item: "ITEM",
  scene: "SCENE", ending: "ENDING", say: "SAY", choice: "CHOICE", goto: "GOTO",
  if: "IF", else: "ELSE", when: "WHEN", give: "GIVE", take: "TAKE", has: "HAS",
  random: "RANDOM", true: "TRUE", false: "FALSE", and: "AND", or: "OR", not: "NOT",
  win: "WIN", lose: "LOSE", neutral: "NEUTRAL",
};

// Two-character operators. They are tried before the one-character ones
// (maximal munch), so "->" is one ARROW and not MINUS then GT.
const TWO_CHAR: Record<string, TokenType> = {
  "->": "ARROW", "==": "EQ", "!=": "NEQ", "<=": "LE", ">=": "GE",
};

// One-character operators and punctuation.
const ONE_CHAR: Record<string, TokenType> = {
  "=": "ASSIGN", "<": "LT", ">": "GT", "+": "PLUS", "-": "MINUS", "*": "STAR", "/": "SLASH",
  ";": "SEMI", ":": "COLON", ",": "COMMA", "{": "LBRACE", "}": "RBRACE", "(": "LPAREN", ")": "RPAREN",
};

// Largest number literal allowed (D4, L03).
const MAX_INT = 2147483647;

// Run the lexer over the whole source text.
export function lex(source: string): LexResult {
  return new Lexer(source).run();
}

// True for an ASCII letter (identifiers are ASCII only, D3).
function isLetter(c: string): boolean {
  return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z");
}

// True for a decimal digit.
function isDigit(c: string): boolean {
  return c >= "0" && c <= "9";
}

// The lexer's cursor. A class keeps the position, line and line start
// together, because every scan function moves them.
class Lexer {
  private pos = 0; // index of the next character to read
  private line = 1; // current line number (1-based)
  private lineStart = 0; // index where the current line begins, used for col
  private tokens: Token[] = [];
  private diagnostics: Diagnostic[] = [];

  constructor(private source: string) {}

  // Scan tokens until the end of the text, then add the EOF token.
  run(): LexResult {
    while (this.pos < this.source.length) {
      this.scanToken();
    }
    this.tokens.push({ type: "EOF", lexeme: "", line: this.line, col: this.colOf(this.pos), length: 0 });
    return { tokens: this.tokens, diagnostics: this.diagnostics };
  }

  // Column (1-based) of a position on the current line.
  private colOf(offset: number): number {
    return offset - this.lineStart + 1;
  }

  // Add a token that covers source[start .. pos).
  private addToken(type: TokenType, start: number, value?: number | string): void {
    const token: Token = {
      type,
      lexeme: this.source.slice(start, this.pos),
      line: this.line,
      col: this.colOf(start),
      length: this.pos - start,
    };
    if (value !== undefined) token.value = value;
    this.tokens.push(token);
  }

  // Record a lexical error covering source[start .. pos).
  private addError(code: string, message: string, start: number, hint?: string): void {
    const at = { line: this.line, col: this.colOf(start), length: this.pos - start };
    this.diagnostics.push(makeDiagnostic("lexical", "error", code, message, at, hint));
  }

  // Read one token (or skip one piece of whitespace or a comment).
  // Every branch consumes at least one character, so the loop always advances.
  private scanToken(): void {
    const c = this.source[this.pos];
    if (c === "\n") {
      this.pos++;
      this.line++;
      this.lineStart = this.pos;
    } else if (c === " " || c === "\t" || c === "\r") {
      this.pos++; // whitespace; "\r" makes Windows line endings work
    } else if (c === "#") {
      this.skipComment();
    } else if (c === '"') {
      this.scanString();
    } else if (isDigit(c)) {
      this.scanNumber();
    } else if (isLetter(c)) {
      this.scanWord();
    } else {
      this.scanOperator();
    }
  }

  // Comment: "#" to the end of the line. The newline itself is left for
  // scanToken so the line counter is updated in one place only.
  private skipComment(): void {
    while (this.pos < this.source.length && this.source[this.pos] !== "\n") {
      this.pos++;
    }
  }

  // STRING: a double quote, any characters on the same line, a double quote.
  // No escapes (D3). A newline or end of file first gives L02 at the opening
  // quote; the newline is not consumed, so scanning resumes on the next line.
  private scanString(): void {
    const start = this.pos;
    this.pos++; // opening quote
    while (this.pos < this.source.length && this.source[this.pos] !== '"' &&
           this.source[this.pos] !== "\n" && this.source[this.pos] !== "\r") {
      this.pos++;
    }
    if (this.source[this.pos] === '"') {
      this.pos++; // closing quote
      this.addToken("STRING", start, this.source.slice(start + 1, this.pos - 1));
      return;
    }
    this.addError("L02", "unterminated string: missing closing `\"` before the end of the line", start,
      "strings must start and end on the same line");
  }

  // NUMBER: one or more digits. Leading zeros are fine ("007" is 7, D4).
  // A value above 2147483647 gives L03; the token is still added (with no
  // value) so the Tokens tab can show it.
  private scanNumber(): void {
    const start = this.pos;
    while (this.pos < this.source.length && isDigit(this.source[this.pos])) {
      this.pos++;
    }
    const value = Number(this.source.slice(start, this.pos));
    if (value > MAX_INT) {
      this.addError("L03", `number literal too large (the maximum is ${MAX_INT})`, start);
      this.addToken("NUMBER", start);
    } else {
      this.addToken("NUMBER", start, value);
    }
  }

  // Keyword or identifier: an ASCII letter, then letters, digits or "_".
  // The whole word is read first (maximal munch), then looked up, so
  // "scenery" is an identifier and not the keyword "scene" followed by "ry".
  private scanWord(): void {
    const start = this.pos;
    while (this.pos < this.source.length) {
      const c = this.source[this.pos];
      if (!isLetter(c) && !isDigit(c) && c !== "_") break;
      this.pos++;
    }
    const word = this.source.slice(start, this.pos);
    this.addToken(KEYWORDS[word] ?? "ID", start);
  }

  // Operators and punctuation; anything else is L01.
  private scanOperator(): void {
    const start = this.pos;
    const two = this.source.slice(this.pos, this.pos + 2);
    if (TWO_CHAR[two]) {
      this.pos += 2;
      this.addToken(TWO_CHAR[two], start);
      return;
    }
    const c = this.source[this.pos];
    if (ONE_CHAR[c]) {
      this.pos++;
      this.addToken(ONE_CHAR[c], start);
      return;
    }
    this.unexpectedCharacter();
  }

  // L01: report one unexpected character, with a hint for common mistakes
  // from other languages. "&&" and "||" are consumed as one error.
  private unexpectedCharacter(): void {
    const start = this.pos;
    const two = this.source.slice(this.pos, this.pos + 2);
    if (two === "&&" || two === "||") {
      this.pos += 2;
      const word = two === "&&" ? "and" : "or";
      this.addError("L01", `unexpected characters \`${two}\``, start, `StoryScript writes this as \`${word}\``);
      return;
    }
    // Read one whole Unicode character (an emoji takes two UTF-16 units).
    const char = String.fromCodePoint(this.source.codePointAt(this.pos) ?? 0);
    this.pos += char.length;
    let hint: string | undefined;
    if (char === "!") hint = "use `not` for negation, or `!=` for not-equal";
    else if (char === "&") hint = "StoryScript writes this as `and`";
    else if (char === "|") hint = "StoryScript writes this as `or`";
    else if (/\p{L}/u.test(char)) hint = "names may use only ASCII letters, digits and `_`";
    this.addError("L01", `unexpected character \`${char}\``, start, hint);
  }
}
