// Shared helpers for diagnostics (used by every phase and the UI).
// In: positions, codes and messages. Out: Diagnostic objects, a printable
// form with a caret line, and "did you mean" hints for misspelled names.

import type { Diagnostic, Phase, Severity, Token } from "./types";

// Build a Diagnostic at a token's position, so the error underlines exactly
// that token. Every phase uses this instead of writing the object by hand.
export function makeDiagnostic(
  phase: Phase,
  severity: Severity,
  code: string,
  message: string,
  at: { line: number; col: number; length: number },
  hint?: string,
): Diagnostic {
  const d: Diagnostic = { phase, severity, code, message, line: at.line, col: at.col, length: Math.max(1, at.length) };
  if (hint !== undefined) d.hint = hint;
  return d;
}

// Shortcut for the common case: an error located at a token.
export function errorAt(phase: Phase, code: string, message: string, token: Token, hint?: string): Diagnostic {
  return makeDiagnostic(phase, "error", code, message, token, hint);
}

// Sort diagnostics by line, then column, as CompileResult requires.
// Array.sort is stable, so equal positions keep the order they were found in.
export function sortDiagnostics(list: Diagnostic[]): Diagnostic[] {
  return [...list].sort((a, b) => a.line - b.line || a.col - b.col);
}

// Return the source line under a diagnostic followed by ^^^ under its span,
// e.g.   choice "Swim" lake;
//                      ^^^^
export function caretLine(source: string, d: Diagnostic): string {
  const lines = source.split(/\r?\n/);
  const text = lines[d.line - 1] ?? "";
  const width = Math.max(1, Math.min(d.length, text.length - d.col + 1));
  return text + "\n" + " ".repeat(Math.max(0, d.col - 1)) + "^".repeat(width);
}

// Format one diagnostic as plain text (used by tests, docs and the console):
// "error P01 [syntax] 18:17 expected `->` ... (hint: ...)"
export function formatDiagnostic(d: Diagnostic): string {
  const hint = d.hint ? ` (hint: ${d.hint})` : "";
  return `${d.severity} ${d.code} [${d.phase}] ${d.line}:${d.col} ${d.message}${hint}`;
}

// Levenshtein edit distance: the fewest single-letter inserts, deletes or
// changes that turn a into b. Uses the classic two-row dynamic programme.
export function editDistance(a: string, b: string): number {
  let prev: number[] = [];
  for (let j = 0; j <= b.length; j++) prev.push(j);
  for (let i = 1; i <= a.length; i++) {
    const cur: number[] = [i];
    for (let j = 1; j <= b.length; j++) {
      const change = a[i - 1] === b[j - 1] ? 0 : 1;
      cur.push(Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + change));
    }
    prev = cur;
  }
  return prev[b.length];
}

// Find the closest declared name within edit distance 2 and turn it into a
// hint, e.g. "there is a scene with a similar name: `river`". Returns
// undefined when nothing is close, so the caller simply gives no hint.
export function similarNameHint(name: string, candidates: string[], kindWord: string): string | undefined {
  let best: string | undefined;
  let bestDistance = 3;
  for (const candidate of candidates) {
    const distance = editDistance(name, candidate);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best === undefined ? undefined : `there is a ${kindWord} with a similar name: \`${best}\``;
}
