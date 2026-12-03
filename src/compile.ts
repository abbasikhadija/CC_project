// Compiler driver (runs every phase in order).
// In: the source text. Out: a CompileResult with tokens, AST, symbol table,
// scene graph, all diagnostics sorted by position, the status of each phase
// and whether the story may be run.
// Phase gating follows D13: lexical errors stop before parsing, syntax errors
// stop before semantic analysis, any error disables Run, warnings allow it.

import type { Diagnostic, Token } from "./shared/types";
import { sortDiagnostics } from "./shared/diagnostics";
import type { Program } from "./parser/ast";
import type { SymbolRow } from "./semantic/analyzer";
import type { SceneGraph } from "./semantic/sceneGraph";
import { lex } from "./lexer/lexer";
import { parse } from "./parser/parser";
import { analyze } from "./semantic/analyzer";

export type PhaseStatus = "ok" | "errors" | "skipped";

export interface CompileResult {
  tokens: Token[];
  ast: Program | null;
  symbols: SymbolRow[];
  graph: SceneGraph | null;
  diagnostics: Diagnostic[]; // sorted by line, then col
  phases: { lexer: PhaseStatus; parser: PhaseStatus; semantic: PhaseStatus };
  canRun: boolean;
}

// True when a list holds at least one error (warnings do not count).
function hasErrors(list: Diagnostic[]): boolean {
  return list.some((d) => d.severity === "error");
}

// Run lexer → parser → semantic analyzer with D13 gating.
export function compile(source: string): CompileResult {
  const result: CompileResult = {
    tokens: [],
    ast: null,
    symbols: [],
    graph: null,
    diagnostics: [],
    phases: { lexer: "skipped", parser: "skipped", semantic: "skipped" },
    canRun: false,
  };

  // Phase 1: lexer.
  const lexed = lex(source);
  result.tokens = lexed.tokens;
  result.diagnostics.push(...lexed.diagnostics);
  result.phases.lexer = hasErrors(lexed.diagnostics) ? "errors" : "ok";

  // Phase 2: parser, only when the lexer found no errors (D13).
  if (result.phases.lexer === "ok") {
    const parsed = parse(lexed.tokens);
    result.ast = parsed.ast;
    result.diagnostics.push(...parsed.diagnostics);
    result.phases.parser = hasErrors(parsed.diagnostics) || parsed.ast === null ? "errors" : "ok";
  }

  // Phase 3: semantic analysis, only when parsing found no errors (D13).
  if (result.phases.parser === "ok" && result.ast !== null) {
    const analyzed = analyze(result.ast);
    result.symbols = analyzed.symbols;
    result.graph = analyzed.graph;
    result.diagnostics.push(...analyzed.diagnostics);
    result.phases.semantic = hasErrors(analyzed.diagnostics) ? "errors" : "ok";
  }

  result.diagnostics = sortDiagnostics(result.diagnostics);
  result.canRun = result.phases.semantic === "ok";
  return result;
}
