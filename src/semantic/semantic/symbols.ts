// Semantic phase — symbol table.
// In: declarations from the AST and every name the analyzer meets.
// Out: one table of all names (rule 3 spans all kinds), lookups that report
// E01/E02/E04/E05/E06 with "similar name" hints, and the rows for the
// Symbol Table tab.

import type { Diagnostic, Token } from "../shared/types";
import { makeDiagnostic, similarNameHint } from "../shared/diagnostics";

export type SymbolKind = "variable" | "character" | "item" | "scene" | "ending";

// "error" marks something whose type could not be worked out; whatever uses
// it reports nothing more, so one mistake gives one message.
export type Type = "int" | "bool" | "string" | "error";

export interface Sym {
  name: string;
  kind: SymbolKind;
  token: Token; // where it is declared
  detail: string; // display name for characters/items, end type for endings
  type: Type; // variables only
  usedLines: number[];
}

// One row of the Symbol Table tab.
export interface SymbolRow {
  name: string;
  kind: SymbolKind;
  type: string;
  declaredLine: number;
  usedLines: number[];
}

// State shared by every check while one program is analysed.
export interface Context {
  symbols: Map<string, Sym>; // in declaration order
  visibleVars: Set<string>; // variables declared so far (rule 4, source order)
  reportedVars: Set<string>; // undefined variables already reported (one error each)
  diagnostics: Diagnostic[];
}

// Create an empty context.
export function newContext(): Context {
  return { symbols: new Map(), visibleVars: new Set(), reportedVars: new Set(), diagnostics: [] };
}

// Record a semantic error or warning at a position.
export function report(ctx: Context, severity: "error" | "warning", code: string, message: string,
  at: { line: number; col: number; length: number }, hint?: string): void {
  ctx.diagnostics.push(makeDiagnostic("semantic", severity, code, message, at, hint));
}

// Add a name to the table. Rule 3: a name already declared (as any kind)
// is E03 at the second declaration, with a hint naming the first one's line.
export function declare(ctx: Context, token: Token, kind: SymbolKind, detail = ""): void {
  const first = ctx.symbols.get(token.lexeme);
  if (first) {
    report(ctx, "error", "E03", `\`${token.lexeme}\` is already declared as a ${first.kind} on line ${first.token.line}`, token,
      `first declared on line ${first.token.line}; choose a different name`);
    return;
  }
  ctx.symbols.set(token.lexeme, { name: token.lexeme, kind, token, detail, type: "error", usedLines: [] });
}

// What each lookup is for: which kinds are accepted, the error code, and
// the words used in the message ("undefined scene `lake`").
export interface Wanted {
  kinds: SymbolKind[];
  code: string;
  word: string;
}

export const SCENE_TARGET: Wanted = { kinds: ["scene", "ending"], code: "E02", word: "scene" }; // rule 2
export const START_SCENE: Wanted = { kinds: ["scene", "ending"], code: "E01", word: "scene" }; // rule 1
export const CHARACTER: Wanted = { kinds: ["character"], code: "E05", word: "character" }; // rule 5
export const ITEM: Wanted = { kinds: ["item"], code: "E06", word: "item" }; // rule 6
export const VARIABLE: Wanted = { kinds: ["variable"], code: "E04", word: "variable" }; // rule 4

// Look a name up and record where it is used. A missing name, or a name
// of the wrong kind, is reported with `wanted.code`; returns undefined then.
export function use(ctx: Context, token: Token, wanted: Wanted): Sym | undefined {
  const sym = ctx.symbols.get(token.lexeme);
  const rightKind = sym !== undefined && wanted.kinds.includes(sym.kind);
  // Rule 4: a variable counts only once its `var` line has been passed.
  const visible = wanted.code !== "E04" || ctx.visibleVars.has(token.lexeme);
  if (sym && rightKind && visible) {
    sym.usedLines.push(token.line);
    return sym;
  }
  if (wanted.code === "E04") {
    if (ctx.reportedVars.has(token.lexeme)) return undefined; // cascade check: report once
    ctx.reportedVars.add(token.lexeme);
  }
  let message = `undefined ${wanted.word} \`${token.lexeme}\``;
  if (sym && rightKind) message = `variable \`${token.lexeme}\` is used before its declaration on line ${sym.token.line}`;
  else if (sym) message = `\`${token.lexeme}\` is a ${sym.kind}, not a ${wanted.word}`;
  const sameKind = [...ctx.symbols.values()].filter((s) => wanted.kinds.includes(s.kind) && s.name !== token.lexeme).map((s) => s.name);
  report(ctx, "error", wanted.code, message, token, similarNameHint(token.lexeme, sameKind, wanted.word));
  return undefined;
}

// Turn the table into rows for the Symbol Table tab.
export function symbolRows(ctx: Context): SymbolRow[] {
  const rows: SymbolRow[] = [];
  for (const sym of ctx.symbols.values()) {
    let type = sym.detail;
    if (sym.kind === "variable") type = sym.type;
    if (sym.kind === "scene") type = "-";
    const usedLines = [...new Set(sym.usedLines)].sort((a, b) => a - b);
    rows.push({ name: sym.name, kind: sym.kind, type, declaredLine: sym.token.line, usedLines });
  }
  return rows;
}
