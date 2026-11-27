// Shared contracts (used by every phase).
// In: nothing. Out: the Token and Diagnostic types that the lexer, parser,
// semantic analyzer, interpreter and UI use to talk to each other.

// Which compiler phase produced a diagnostic.
export type Phase = "lexical" | "syntax" | "semantic" | "runtime";

// How serious a diagnostic is. Errors block Run; warnings do not (D13).
export type Severity = "error" | "warning" | "info";

// Every token type. The 25 keywords each get their own type (SPEC "Tokens"),
// so the parser can write check("CHOICE") instead of comparing lexemes.
export type TokenType =
  // keywords
  | "STORY" | "START" | "VAR" | "CHARACTER" | "ITEM" | "SCENE" | "ENDING"
  | "SAY" | "CHOICE" | "GOTO" | "IF" | "ELSE" | "WHEN" | "GIVE" | "TAKE"
  | "HAS" | "RANDOM" | "TRUE" | "FALSE" | "AND" | "OR" | "NOT"
  | "WIN" | "LOSE" | "NEUTRAL"
  // names and literals
  | "ID" | "NUMBER" | "STRING"
  // operators: = == != < > <= >= + - * / ->
  | "ASSIGN" | "EQ" | "NEQ" | "LT" | "GT" | "LE" | "GE"
  | "PLUS" | "MINUS" | "STAR" | "SLASH" | "ARROW"
  // punctuation: ; : , { } ( )
  | "SEMI" | "COLON" | "COMMA" | "LBRACE" | "RBRACE" | "LPAREN" | "RPAREN"
  // always the last token in the list
  | "EOF";

// One token produced by the lexer. line and col are 1-based; col counts
// UTF-16 code units, the same as the editor, so underlines line up.
export interface Token {
  type: TokenType;
  lexeme: string; // the exact source text ("" for EOF)
  value?: number | string; // NUMBER → its number, STRING → text without quotes
  line: number;
  col: number;
  length: number; // number of characters to underline
}

// One problem found by any phase. code comes from SPEC.md "Error codes".
export interface Diagnostic {
  phase: Phase;
  severity: Severity;
  code: string; // e.g. "L01", "P02", "E02", "W14", "R01"
  message: string;
  hint?: string;
  line: number;
  col: number;
  length: number;
}
