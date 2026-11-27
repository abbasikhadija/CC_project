// Parser phase — token cursor and error recovery (base class of Parser).
// In: the token list from the lexer. Out: helper methods the parser uses to
// look at tokens, consume them, report syntax errors and recover from them.
// Kept separate from parser.ts so that file holds only the grammar functions.

import type { Diagnostic, Token, TokenType } from "../shared/types";
import { makeDiagnostic } from "../shared/diagnostics";

// Thrown to abandon the current statement or declaration after an error has
// been reported. abortScene is set for P07, where the safest recovery is to
// skip the rest of the scene.
export class ParseError extends Error {
  constructor(public abortScene = false) {
    super("parse error");
  }
}

// The 25 keyword token types (used by P04 and by error messages).
export const KEYWORD_TYPES = new Set<TokenType>([
  "STORY", "START", "VAR", "CHARACTER", "ITEM", "SCENE", "ENDING", "SAY", "CHOICE", "GOTO",
  "IF", "ELSE", "WHEN", "GIVE", "TAKE", "HAS", "RANDOM", "TRUE", "FALSE", "AND", "OR", "NOT",
  "WIN", "LOSE", "NEUTRAL",
]);

// Tokens that can begin a statement; synchronize() stops in front of them.
const STATEMENT_START = new Set<TokenType>(["SAY", "CHOICE", "GOTO", "IF", "GIVE", "TAKE"]);

// Tokens that begin a declaration or scene; the top-level recovery stops at them.
const TOP_LEVEL_START = new Set<TokenType>(["VAR", "CHARACTER", "ITEM", "SCENE", "ENDING"]);

export class TokenCursor {
  protected current = 0; // index of the next token to read
  protected diagnostics: Diagnostic[] = [];

  constructor(protected tokens: Token[]) {}

  // The next token, without consuming it.
  protected peek(): Token {
    return this.tokens[this.current];
  }

  // The token after the next one (used to tell `name:`/`name =` apart).
  protected peekNext(): Token {
    return this.tokens[Math.min(this.current + 1, this.tokens.length - 1)];
  }

  // The token just consumed.
  protected previous(): Token {
    return this.tokens[Math.max(this.current - 1, 0)];
  }

  // Consume and return the next token. Never moves past EOF.
  protected advance(): Token {
    const token = this.peek();
    if (token.type !== "EOF") this.current++;
    return token;
  }

  // Is the next token of this type?
  protected check(type: TokenType): boolean {
    return this.peek().type === type;
  }

  // If the next token is one of these types, consume it and return true.
  protected match(...types: TokenType[]): boolean {
    for (const type of types) {
      if (this.check(type)) {
        this.advance();
        return true;
      }
    }
    return false;
  }

  // Consume a token of the given type, or report P01 and throw.
  // `what` completes the message: "expected <what> but found <token>".
  protected expect(type: TokenType, what: string): Token {
    if (this.check(type)) return this.advance();
    throw this.error("P01", `expected ${what} but found ${this.describe(this.peek())}`, this.peek());
  }

  // Describe a token for messages: `lake`, "text", or end of file.
  protected describe(token: Token): string {
    return token.type === "EOF" ? "end of file" : `\`${token.lexeme}\``;
  }

  // Record a syntax error, unless one was already reported at exactly the
  // same position (that would be a cascade of the same mistake).
  protected report(code: string, message: string, at: { line: number; col: number; length: number }, hint?: string): void {
    const last = this.diagnostics[this.diagnostics.length - 1];
    if (last && last.line === at.line && last.col === at.col) return;
    this.diagnostics.push(makeDiagnostic("syntax", "error", code, message, at, hint));
  }

  // Report an error at a token and return a ParseError for the caller to throw.
  protected error(code: string, message: string, token: Token, hint?: string): ParseError {
    this.report(code, message, token, hint);
    return new ParseError();
  }

  // Statement-level panic-mode recovery. Skip at least one token (so the
  // parser always moves on), then stop just after a ";", or in front of "}",
  // a declaration/scene keyword or EOF. A statement keyword, or a name
  // followed by ":" or "=", is a restart point only on a later line than the
  // error, so one broken line (`choice choice choice;`) gives one error.
  // The error token itself is kept if it is "}", scene, ending or EOF: the
  // block loop stops there, so nothing can loop forever.
  protected synchronize(): void {
    const errorLine = this.peek().line;
    const type0 = this.peek().type;
    if (type0 === "RBRACE" || type0 === "SCENE" || type0 === "ENDING") return;
    this.advance();
    while (!this.check("EOF")) {
      if (this.previous().type === "SEMI") return;
      const token = this.peek();
      if (TOP_LEVEL_START.has(token.type) || token.type === "RBRACE") return;
      if (token.line > errorLine) {
        const next = this.peekNext().type;
        if (STATEMENT_START.has(token.type)) return;
        if (token.type === "ID" && (next === "COLON" || next === "ASSIGN")) return;
      }
      this.advance();
    }
  }

  // Top-level recovery (after a broken header, declaration or scene header):
  // skip at least one token, then stop at the next var, character, item,
  // scene, ending or EOF, so the rest of a broken scene gives no extra errors.
  protected skipToNextTopLevel(): void {
    this.advance();
    while (!this.check("EOF") && !TOP_LEVEL_START.has(this.peek().type)) {
      this.advance();
    }
  }
}
