// Test harness helper (used by tests/examples.test.ts and npm run cases).
// In: one Example from the corpus. Out: what the compiler really produced —
// its diagnostic codes with lines, whether Run is allowed, and where the
// "# play" choices end up — plus the expected values in the same format.

import type { Example } from "../src/examples";
import { compile } from "../src/compile";
import { createStory } from "../src/interpreter/interpreter";

export interface ExampleRun {
  expectedCodes: string[]; // e.g. ["E02@8"], sorted
  actualCodes: string[];
  expectedCanRun: boolean;
  actualCanRun: boolean;
  expectedResult: string | null; // "win", "R02@13", or null when there is no "# result"
  actualResult: string | null;
}

// Sort "CODE@line" strings by line, then by code, so order never matters.
function sortCodes(codes: string[]): string[] {
  const line = (s: string) => Number(s.split("@")[1]);
  return [...codes].sort((a, b) => line(a) - line(b) || a.localeCompare(b));
}

// Compile an example and, if it has a "# result", play its choices with a
// fixed random function (always 0, so random(a, b) gives a).
export function runExample(example: Example): ExampleRun {
  const compiled = compile(example.source);
  const run: ExampleRun = {
    expectedCodes: sortCodes(example.expect.map((e) => `${e.code}@${e.line}`)),
    actualCodes: sortCodes(compiled.diagnostics.map((d) => `${d.code}@${d.line}`)),
    expectedCanRun: !example.expect.some((e) => !e.code.startsWith("W")),
    actualCanRun: compiled.canRun,
    expectedResult: example.result ?? null,
    actualResult: null,
  };
  if (example.result === undefined || compiled.ast === null || !compiled.canRun) return run;

  const story = createStory(compiled.ast, { random: () => 0 });
  let view = story.start();
  for (const choice of example.play) {
    if (view.ending || view.error) break;
    if (!view.choices.some((c) => c.index === choice)) {
      run.actualResult = `no choice ${choice} in ${view.scene}`;
      return run;
    }
    view = story.choose(choice);
  }
  if (view.error) run.actualResult = `${view.error.code}@${view.error.line}`;
  else run.actualResult = view.ending ?? `waiting in ${view.scene}`;
  return run;
}

// True when everything the compiler did matches the example's header.
export function passes(run: ExampleRun): boolean {
  return run.expectedCodes.join(" ") === run.actualCodes.join(" ") &&
    run.expectedCanRun === run.actualCanRun &&
    run.expectedResult === run.actualResult;
}
