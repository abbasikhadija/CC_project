// UI — phase strip and status bar (not a compiler phase).
// In: the CompileResult and the latest Play View. Out: the line above the
// tabs ("Lexer ✓ → Parser ✓ → Semantic ✗ 2 errors → Interpreter skipped")
// and the status bar text (counts, summary, cursor, autosave state).
// Every state is a symbol plus words, so it never depends on colour alone.

import type { CompileResult, PhaseStatus } from "../compile";
import type { Phase } from "../shared/types";
import type { View } from "../interpreter/interpreter";
import { el } from "./views";

// "2 errors", "1 warning" — a count with the right plural.
function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

// Count diagnostics of one phase and severity.
function count(result: CompileResult, phase: Phase | null, severity: "error" | "warning"): number {
  return result.diagnostics.filter((d) => (phase === null || d.phase === phase) && d.severity === severity).length;
}

// One step of the strip, e.g. "Parser ✗ 3 errors".
function step(name: string, status: PhaseStatus, result: CompileResult, phase: Phase): HTMLElement {
  if (status === "skipped") return el("span", `${name} – skipped`, "phase skipped");
  const errors = count(result, phase, "error");
  const warnings = count(result, phase, "warning");
  if (status === "errors") return el("span", `${name} ✗ ${plural(errors, "error")}`, "phase failed");
  const extra = warnings > 0 ? ` ${plural(warnings, "warning")}` : "";
  return el("span", `${name} ✓${extra}`, "phase ok");
}

// Draw the phase strip. `play` is the latest View when the story is running.
export function renderPhaseStrip(strip: HTMLElement, result: CompileResult, play: View | null): void {
  let interpreter = el("span", "Interpreter – skipped", "phase skipped");
  if (result.canRun) interpreter = el("span", "Interpreter ready (press Run)", "phase ok");
  if (result.canRun && play) {
    if (play.error) interpreter = el("span", `Interpreter ✗ ${play.error.code} on line ${play.error.line}`, "phase failed");
    else if (play.ending) interpreter = el("span", `Interpreter ✓ ended (${play.ending})`, "phase ok");
    else interpreter = el("span", `Interpreter ▶ playing scene ${play.scene}`, "phase ok");
  }
  const parts = [
    step("Lexer", result.phases.lexer, result, "lexical"),
    step("Parser", result.phases.parser, result, "syntax"),
    step("Semantic", result.phases.semantic, result, "semantic"),
    interpreter,
  ];
  strip.replaceChildren();
  parts.forEach((part, i) => {
    if (i > 0) strip.appendChild(el("span", " → ", "arrow"));
    strip.appendChild(part);
  });
}

// The left part of the status bar: counts and a one-line summary, e.g.
// "✖ 0 errors  ⚠ 0 warnings — Compiled: 6 scenes, 2 endings, 2 variables".
export function compileSummary(result: CompileResult): string {
  const errors = count(result, null, "error");
  const warnings = count(result, null, "warning");
  const counts = `✖ ${plural(errors, "error")}   ⚠ ${plural(warnings, "warning")}`;
  if (errors > 0) return `${counts} — compile failed`;
  const kinds = (kind: string) => result.symbols.filter((s) => s.kind === kind).length;
  return `${counts} — Compiled: ${plural(kinds("scene"), "scene")}, ${plural(kinds("ending"), "ending")}, ${plural(kinds("variable"), "variable")}`;
}
