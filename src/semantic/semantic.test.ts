// Unit tests for the semantic phase.
// In: small programs (lexed and parsed first). Out: one test per SPEC rule
// 1–17, plus the cascade rule, hints, the symbol table and the scene graph.

import { describe, expect, it } from "vitest";
import { lex } from "../lexer/lexer";
import { parse } from "../parser/parser";
import type { Program } from "../parser/ast";
import { analyze } from "./analyzer";
import { EXAMPLES } from "../examples";

// Lex, parse (must succeed) and analyse a program.
function check(source: string) {
  const parsed = parse(lex(source).tokens);
  expect(parsed.diagnostics).toEqual([]);
  return analyze(parsed.ast as Program);
}

// Codes with lines, e.g. "E02@4", in the order they were found.
function codes(source: string): string[] {
  return check(source).diagnostics.map((d) => `${d.code}@${d.line}`);
}

// A small valid story; tests add lines to it. Line numbers:
// 1 story, 2 start, 3 var gold, 4 character, 5 item, 6 scene a, 7 ending end.
const BASE = [
  'story "T";',
  "start a;",
  "var gold = 0;",
  'character Guard "Old Guard";',
  'item key "Rusty Key";',
  'scene a { choice "Go" -> end; }',
  "ending end win { }",
].join("\n");

// BASE with extra lines after it (they start on line 8).
function withLines(...lines: string[]): string {
  return [BASE, ...lines].join("\n");
}

describe("semantic: the sample and valid stories", () => {
  it("the SPEC sample gives 0 errors and 0 warnings", () => {
    const sample = EXAMPLES.find((e) => e.path === "valid/lost-key.story");
    expect(codes(sample?.source ?? "")).toEqual([]);
  });

  it("the base story is clean", () => {
    expect(codes(BASE)).toEqual([]);
  });
});

describe("semantic: declarations and names (rules 1–6)", () => {
  it("rule 1: E01 when start is undefined, with a similar-name hint", () => {
    const result = check(BASE.replace("start a;", "start aa;"));
    expect(result.diagnostics.map((d) => d.code)).toEqual(["E01"]);
    expect(result.diagnostics[0].hint).toBe("there is a scene with a similar name: `a`");
  });

  it("rule 1: start may name an ending (D11)", () => {
    expect(codes('story "T";\nstart fin;\nending fin neutral { }')).toEqual([]);
  });

  it("rule 1: start naming a variable is E01", () => {
    expect(codes(BASE.replace("start a;", "start gold;"))).toContainEqual("E01@2");
  });

  it("rule 2: E02 for an undefined choice or goto target", () => {
    expect(codes(withLines('scene b { if (true) { goto lake; } choice "x" -> nowhere; }'))).toEqual(["E02@8", "E02@8", "W14@8"]);
  });

  it("rule 3: E03 for a name declared twice, at the second, across kinds", () => {
    const result = check(BASE.replace('item key "Rusty Key";', 'item key "Rusty Key";\ncharacter key "Keeper";'));
    expect(result.diagnostics.map((d) => `${d.code}@${d.line}`)).toEqual(["E03@6"]);
    expect(result.diagnostics[0].hint).toContain("line 5");
  });

  it("rule 4: E04 for a variable used before its declaration", () => {
    expect(codes(BASE.replace("var gold = 0;", "var total = gold + 1;\nvar gold = 0;"))).toEqual(["E04@3"]);
    expect(codes(BASE.replace("var gold = 0;", "var gold = gold;"))).toEqual(["E04@3"]);
  });

  it("rule 4: E04 for an undeclared variable, with a hint", () => {
    const result = check(withLines('scene b { golt = 5; goto a; }'));
    expect(result.diagnostics.map((d) => d.code)).toEqual(["E04", "W14"]);
    expect(result.diagnostics[0].hint).toBe("there is a variable with a similar name: `gold`");
  });

  it("rule 5: E05 for an undeclared speaker or a speaker that is not a character", () => {
    expect(codes(withLines('scene b { Wizard: "Hi"; key: "Hi"; goto a; }')).filter((c) => c !== "W14@8")).toEqual(["E05@8", "E05@8"]);
  });

  it("rule 6: E06 for give, take and has with an undeclared item", () => {
    expect(codes(withLines('scene b { give sword; take sword; choice "x" -> a when has sword; }')))
      .toEqual(["E06@8", "E06@8", "E06@8", "W16@8", "W14@8"]);
  });
});

describe("semantic: types (rules 7–10)", () => {
  it("rule 7: E07 when an assignment changes the type", () => {
    expect(codes(withLines('scene b { gold = "rich"; goto a; }')).filter((c) => c !== "W14@8")).toEqual(["E07@8"]);
  });

  it("rule 8: E08 when an if or when condition is not bool", () => {
    expect(codes(withLines('scene b { if (gold) { } choice "x" -> a when gold + 1; }')))
      .toEqual(["E08@8", "E08@8", "W16@8", "W14@8"]);
  });

  it("rule 9: arithmetic and < need int, and/or/not need bool, == needs equal types", () => {
    const lines = [
      "var v1 = 1 + true;", "var v2 = -false;", "var v3 = 1 < \"x\";", "var v4 = 1 and true;",
      "var v5 = not 3;", "var v6 = 1 == true;", 'var v7 = "a" + "b";',
    ];
    const source = BASE.replace("var gold = 0;", lines.join("\n"));
    expect(codes(source)).toEqual(["E09@3", "E09@4", "E09@5", "E09@6", "E09@7", "E09@8", "E09@9"]);
  });

  it("rule 9: valid mixed expressions type-check", () => {
    const source = BASE.replace("var gold = 0;", 'var gold = -7 / 2;\nvar ok = not (gold < 3) or "a" != "b" and has key;');
    expect(codes(source)).toEqual([]);
  });

  it("rule 10: E10 for random(a, b) with a > b and for dividing by the literal 0", () => {
    expect(codes(BASE.replace("var gold = 0;", "var gold = random(6, 1) + 10 / (0);"))).toEqual(["E10@3", "E10@3"]);
    expect(codes(BASE.replace("var gold = 0;", "var gold = random(-5, -5) + 10 / (1 - 1);"))).toEqual([]);
  });

  it("cascade: one undefined variable used twice gives exactly one error", () => {
    expect(codes(withLines('scene b { if (golt > 5 and golt < 9) { gold = golt * 2; } goto a; }')).filter((c) => c !== "W14@8"))
      .toEqual(["E04@8"]);
  });
});

describe("semantic: story flow (rules 11–17)", () => {
  it("rule 11: E11 for choice or goto in an ending, even inside if", () => {
    expect(codes(BASE.replace("ending end win { }", 'ending end win { if (true) { goto a; } choice "x" -> a; }'))).toEqual(["E11@7", "E11@7"]);
  });

  it("rule 12: E12 for a scene with no choice or goto anywhere", () => {
    expect(codes(BASE.replace('scene a { choice "Go" -> end; }', 'scene a { say "x"; }'))).toContainEqual("E12@6");
  });

  it("rule 12: a goto inside an if is a way out", () => {
    expect(codes(BASE.replace('scene a { choice "Go" -> end; }', "scene a { if (true) { goto end; } }"))).toEqual([]);
  });

  it("rule 13: E13 when a statement follows goto in the same block", () => {
    expect(codes(BASE.replace('scene a { choice "Go" -> end; }', 'scene a { goto end;\n say "x"; }'))).toEqual(["E13@6"]);
  });

  it("rule 14: W14 for a scene not reachable from start", () => {
    expect(codes(withLines("scene lonely { goto a; }"))).toEqual(["W14@8"]);
  });

  it("rule 14/15: BFS is skipped when E01 fires (D12)", () => {
    const result = check(withLines("scene lonely { goto a; }").replace("start a;", "start zzz;"));
    expect(result.diagnostics.map((d) => d.code)).toEqual(["E01"]);
    expect(result.graph.bfsRan).toBe(false);
  });

  it("rule 15: W15 when no ending can be reached", () => {
    expect(codes('story "T";\nstart a;\nscene a { goto b; }\nscene b { choice "back" -> a; }')).toEqual(["W15@2"]);
  });

  it("rule 16: W16 when every choice is guarded and there is no goto", () => {
    expect(codes(BASE.replace('choice "Go" -> end;', 'choice "Go" -> end when gold > 1;'))).toEqual(["W16@6"]);
    expect(codes(BASE.replace('choice "Go" -> end;', 'if (true) { choice "Go" -> end; }'))).toEqual(["W16@6"]);
  });

  it("rule 17: W17 for a goto after a choice was collected on the same path", () => {
    expect(codes(BASE.replace('choice "Go" -> end;', 'choice "Go" -> end; goto end;'))).toEqual(["W17@6"]);
    expect(codes(BASE.replace('choice "Go" -> end;', 'if (true) { choice "Go" -> end; } else { goto end; }'))).toEqual([]);
    expect(codes(BASE.replace('choice "Go" -> end;', 'if (true) { choice "Go" -> end; } goto end;'))).toEqual(["W17@6"]);
  });
});

describe("semantic: symbol table and scene graph", () => {
  it("lists every symbol with kind, type, declaration line and use lines", () => {
    const result = check(withLines("scene b { gold = gold + 1; give key; Guard: \"hi\"; goto end; }").replace('choice "Go" -> end;', 'choice "Go" -> b;'));
    expect(result.symbols).toEqual([
      { name: "gold", kind: "variable", type: "int", declaredLine: 3, usedLines: [8] },
      { name: "Guard", kind: "character", type: '"Old Guard"', declaredLine: 4, usedLines: [8] },
      { name: "key", kind: "item", type: '"Rusty Key"', declaredLine: 5, usedLines: [8] },
      { name: "a", kind: "scene", type: "-", declaredLine: 6, usedLines: [2] },
      { name: "end", kind: "ending", type: "win", declaredLine: 7, usedLines: [8] },
      { name: "b", kind: "scene", type: "-", declaredLine: 8, usedLines: [6] },
    ]);
  });

  it("has an edge for every choice and goto, guarded or inside if (D12)", () => {
    const graph = check(withLines('scene b { if (true) { goto end; } choice "Back" -> a when gold > 0; choice "Stay" -> b; }')
      .replace('choice "Go" -> end;', 'choice "Go" -> b;')).graph;
    expect(graph.nodes.map((n) => `${n.id}:${n.name}:${n.kind}:${n.isStart}:${n.reachable}`))
      .toEqual(["s0:a:scene:true:true", "s1:end:ending:false:true", "s2:b:scene:false:true"]);
    expect(graph.edges.map((e) => `${e.from}->${e.to} ${e.label}`))
      .toEqual(["s0->s2 Go", "s2->s1 goto", "s2->s0 Back", "s2->s2 Stay"]);
  });
});
