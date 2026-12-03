// Unit tests for the interpreter phase.
// In: small stories (compiled first) and scripted choices. Out: checks on
// the scenes reached, text shown, variables, inventory, path and R01–R03.

import { describe, expect, it } from "vitest";
import { compile } from "../compile";
import { EXAMPLES } from "../examples";
import type { Program } from "../parser/ast";
import { createStory, type View } from "./interpreter";

// Compile a story (it must have no errors) and create it with a fixed random.
function story(source: string, random = () => 0) {
  const result = compile(source);
  expect(result.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  return createStory(result.ast as Program, { random });
}

// Start a story and make a list of choices; return the last View.
function play(source: string, picks: number[], random = () => 0): View {
  const s = story(source, random);
  let view = s.start();
  for (const pick of picks) view = s.choose(pick);
  return view;
}

const SAMPLE = EXAMPLES.find((e) => e.path === "valid/lost-key.story")?.source ?? "";

describe("interpreter: the SPEC sample play-throughs", () => {
  it("choices 2,1 → castle (win), gold 10, inventory {key}", () => {
    const view = play(SAMPLE, [2, 1]);
    expect(view.ending).toBe("win");
    expect(view.scene).toBe("castle");
    expect(view.variables.gold).toBe(10);
    expect(view.inventory).toEqual([{ id: "key", name: "Rusty Key" }]);
    expect(view.path).toEqual(["forest", "cave", "gate", "castle"]);
  });

  it("choices 1,1 → castle (win) via the bribe, gold 25", () => {
    const s = story(SAMPLE);
    s.start();
    const atGate = s.choose(1);
    expect(atGate.choices.map((c) => c.text)).toEqual(["Bribe the guard", "Run away"]);
    const view = s.choose(1);
    expect(view.ending).toBe("win");
    expect(view.variables.gold).toBe(25);
    expect(view.inventory).toEqual([]);
  });

  it("choices 1,2 → lost (lose)", () => {
    const view = play(SAMPLE, [1, 2]);
    expect(view.ending).toBe("lose");
    expect(view.scene).toBe("lost");
  });

  it("shows text across a goto chain and dialogue with the display name (D15)", () => {
    const view = play(SAMPLE, [2]);
    expect(view.scene).toBe("gate");
    expect(view.lines.map((l) => (l.speaker ? `${l.speaker}: ${l.text}` : l.text))).toEqual([
      "Something shines in the dark...",
      "Old Guard: Halt! Who goes there?",
    ]);
    expect(view.choices).toEqual([
      { index: 1, text: "Unlock the gate" },
      { index: 2, text: "Run away" },
    ]);
  });
});

describe("interpreter: values and state", () => {
  const HEAD = 'story "T";\nstart a;\n';

  it("integer division truncates toward zero (D5) and unary minus works", () => {
    const view = play(`${HEAD}var x = -7 / 2;\nvar y = 7 / -2;\nvar z = - - 4;\nending a neutral { }`, []);
    expect(view.variables).toEqual({ x: -3, y: -3, z: 4 });
  });

  it("random(a, b) is inclusive at both ends (D14), including negative bounds", () => {
    const source = `${HEAD}var r = random(-5, -1);\nending a neutral { }`;
    expect(play(source, [], () => 0).variables.r).toBe(-5);
    expect(play(source, [], () => 0.9999).variables.r).toBe(-1);
  });

  it("give and take treat the inventory as a set, with notes (D6)", () => {
    const view = play(`${HEAD}item key "Rusty Key";\nending a neutral { give key; give key; take key; take key; }`, []);
    expect(view.inventory).toEqual([]);
    expect(view.lines.filter((l) => l.kind === "note").map((l) => l.text)).toEqual(["(already carrying Rusty Key)", "(not carrying Rusty Key)"]);
  });

  it("guards are checked when the choice is collected", () => {
    const view = play(`${HEAD}var n = 0;\nscene a { choice "Early" -> b when n == 1; n = 1; choice "Late" -> b when n == 1; }\nending b win { }`, []);
    expect(view.choices.map((c) => c.text)).toEqual(["Late"]);
  });

  it("and/or stop early, so the right side may not run", () => {
    const view = play(`${HEAD}var zero = 0;\nvar ok = false and 1 / zero == 1;\nending a neutral { }`, []);
    expect(view.error).toBeUndefined();
    expect(view.variables.ok).toBe(false);
  });

  it("goto discards choices already collected (D7)", () => {
    const view = play(`${HEAD}scene a { choice "Lost" -> c; goto b; }\nscene b { choice "Kept" -> c; }\nending c win { }`, []);
    expect(view.scene).toBe("b");
    expect(view.choices.map((c) => c.text)).toEqual(["Kept"]);
  });

  it("start() restarts from a clean state", () => {
    const s = story(SAMPLE);
    s.start();
    s.choose(2);
    const again = s.start();
    expect(again.scene).toBe("forest");
    expect(again.variables).toEqual({ gold: 0, brave: false });
    expect(again.inventory).toEqual([]);
    expect(again.path).toEqual(["forest"]);
  });

  it("choose() with a wrong number, or after the end, throws", () => {
    const s = story(SAMPLE);
    s.start();
    expect(() => s.choose(3)).toThrow();
    s.choose(1);
    s.choose(2);
    expect(() => s.choose(1)).toThrow();
  });
});

describe("interpreter: runtime errors", () => {
  const HEAD = 'story "T";\nstart a;\n';

  it("R01: division by a variable holding 0, at the operator", () => {
    const view = play(`${HEAD}var zero = 0;\nscene a { choice "Go" -> b; }\nscene b {\n  zero = 5 / zero;\n  choice "x" -> c;\n}\nending c win { }`, [1]);
    expect(view.error).toMatchObject({ phase: "runtime", code: "R01", line: 6, col: 12 });
    expect(view.choices).toEqual([]);
  });

  it("R01 in a var initializer stops the story at start()", () => {
    const view = play(`${HEAD}var zero = 0;\nvar bad = 1 / zero;\nending a neutral { }`, []);
    expect(view.error?.code).toBe("R01");
  });

  it("R02: a self-loop goto stops after 1000 jumps (D8)", () => {
    const view = play(`${HEAD}scene a { goto a; }`, []);
    expect(view.error).toMatchObject({ code: "R02", line: 3, col: 11 });
    expect(view.path).toHaveLength(1000);
  });

  it("999 gotos in a row are fine", () => {
    const scenes = Array.from({ length: 999 }, (_, i) => `scene s${i} { goto s${i + 1}; }`).join("\n");
    const view = play(`story "T";\nstart s0;\n${scenes}\nending s999 win { }`, []);
    expect(view.error).toBeUndefined();
    expect(view.ending).toBe("win");
  });

  it("R03: every guard false, so the player is stuck (D9)", () => {
    const view = play(`${HEAD}var k = 0;\nscene a { choice "Open" -> b when k > 0; }\nending b win { }`, []);
    expect(view.error).toMatchObject({ code: "R03", line: 4, col: 7 });
  });
});
