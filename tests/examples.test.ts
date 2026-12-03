// End-to-end tests over the example corpus (all phases together).
// In: every examples/**/*.story file and its header. Out: one test per file
// that checks exactly the expected diagnostic codes and lines (not wording),
// whether Run is allowed, and where the "# play" choices end.

import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { runExample } from "./runExample";

describe("example corpus", () => {
  it("has at least 40 examples", () => {
    expect(EXAMPLES.length).toBeGreaterThanOrEqual(40);
  });

  for (const example of EXAMPLES) {
    it(`${example.path} — ${example.title}`, () => {
      const run = runExample(example);
      expect(run.actualCodes).toEqual(run.expectedCodes);
      expect(run.actualCanRun).toBe(run.expectedCanRun);
      expect(run.actualResult).toBe(run.expectedResult);
    });
  }
});
