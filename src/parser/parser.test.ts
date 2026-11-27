// Unit tests for the parser phase.
// In: small source strings (lexed first). Out: checks on AST shapes,
// precedence, and P01–P08 diagnostics with their positions and recovery.

import { describe, expect, it } from "vitest";
import { lex } from "../lexer/lexer";
import { parse } from "./parser";
import type { Expr, Program } from "./ast";

// A minimal valid header, so tests can focus on one scene or declaration.
const HEAD = 'story "T";\nstart a;\n';

// Parse source text and return the result.
function parseText(source: string) {
  return parse(lex(source).tokens);
}

// Parse text that must be correct and return its AST.
function ast(source: string): Program {
  const result = parseText(source);
  expect(result.diagnostics).toEqual([]);
  return result.ast as Program;
}

// Diagnostics as "CODE line:col" strings.
function errors(source: string): string[] {
  return parseText(source).diagnostics.map((d) => `${d.code} ${d.line}:${d.col}`);
}

// Write an expression back as fully bracketed text, to check precedence.
function show(e: Expr): string {
  switch (e.kind) {
    case "Number": return String(e.value);
    case "String": return `"${e.value}"`;
    case "Bool": return String(e.value);
    case "Var": return e.name.lexeme;
    case "Has": return `has ${e.item.lexeme}`;
    case "Random": return `random(${e.low},${e.high})`;
    case "Unary": return `(-${show(e.operand)})`;
    case "Not": return `(not ${show(e.operand)})`;
    case "Binary": return `(${show(e.left)} ${e.op.lexeme} ${show(e.right)})`;
  }
}

// Parse one var initializer and show it bracketed.
function exprOf(text: string): string {
  const program = ast(`${HEAD}var x = ${text};\nending a win { }`);
  return show((program.decls[0] as { init: Expr }).init);
}

describe("parser: AST shapes", () => {
  it("parses header, declarations and scenes", () => {
    const p = ast('story "The Lost Key";\nstart forest;\nvar gold = 0;\ncharacter Guard "Old Guard";\nitem key "Rusty Key";\nscene forest { goto end; }\nending end win { }');
    expect(p.title).toBe("The Lost Key");
    expect(p.start.lexeme).toBe("forest");
    expect(p.decls.map((d) => d.kind)).toEqual(["VarDecl", "CharDecl", "ItemDecl"]);
    expect(p.scenes.map((s) => [s.kind, s.name.lexeme, s.endType])).toEqual([["Scene", "forest", undefined], ["Ending", "end", "win"]]);
  });

  it("parses every statement kind", () => {
    const p = ast(`${HEAD}scene a {\n say "hi";\n choice "Go" -> b when gold > 1;\n give key;\n take key;\n Guard: "Halt";\n gold = 5;\n if (true) { } else if (false) { } else { }\n goto b;\n}`);
    expect(p.scenes[0].body.map((s) => s.kind)).toEqual(["Say", "Choice", "Give", "Take", "Dialogue", "Assign", "If", "Goto"]);
  });

  it("keeps the target token of a choice with its position", () => {
    const choice = ast(`${HEAD}scene a {\n  choice "Go" -> river;\n}`).scenes[0].body[0];
    expect(choice).toMatchObject({ kind: "Choice", text: "Go", guard: null, target: { lexeme: "river", line: 4, col: 18 } });
  });

  it("stores else if as an else branch holding one If", () => {
    const stmt = ast(`${HEAD}scene a { if (true) { } else if (false) { goto a; } }`).scenes[0].body[0];
    expect(stmt.kind === "If" && stmt.else?.[0].kind).toBe("If");
  });
});

describe("parser: expressions and precedence", () => {
  it("* binds tighter than +, and both are left-associative", () => {
    expect(exprOf("1 + 2 * 3 - 4")).toBe("((1 + (2 * 3)) - 4)");
  });

  it("or < and < not < relational", () => {
    expect(exprOf("not a == 1 or b and c")).toBe("((not (a == 1)) or (b and c))");
  });

  it("brackets change the grouping and make no node", () => {
    expect(exprOf("(1 + 2) * 3")).toBe("((1 + 2) * 3)");
  });

  it("unary minus binds tightest and can repeat (D1)", () => {
    expect(exprOf("-7 / 2")).toBe("((-7) / 2)");
    expect(exprOf("- - 5")).toBe("(-(-5))");
    expect(exprOf("a * -1")).toBe("(a * (-1))");
  });

  it("random takes signed bounds (D1)", () => {
    expect(exprOf("random(-5, -1) + random(1, 6)")).toBe("(random(-5,-1) + random(1,6))");
  });

  it("has takes an item name", () => {
    expect(exprOf("has key and true")).toBe("(has key and true)");
  });
});

describe("parser: errors and recovery", () => {
  it("P01 names what was expected and what was found", () => {
    const d = parseText(`${HEAD}scene a {\n  choice "Swim" lake;\n}`).diagnostics;
    expect(d.map((x) => `${x.code} ${x.line}:${x.col}`)).toEqual(["P01 4:17"]);
    expect(d[0].message).toBe("expected `->` after choice text but found `lake`");
  });

  it("P01 says end of file when the input stops early", () => {
    expect(parseText('story "T"; start').diagnostics[0].message).toContain("found end of file");
  });

  it("P02 at the end of the previous token, then carries on", () => {
    const d = parseText(`${HEAD}scene a {\n  say "Hello"\n  goto a;\n}`).diagnostics;
    expect(d.map((x) => `${x.code} ${x.line}:${x.col}`)).toEqual(["P02 4:14"]);
    expect(d[0].message).toBe("expected `;` after say text");
  });

  it("P03 names the scene and the line of its {", () => {
    const d = parseText(`${HEAD}scene one { goto two; }\nscene two {\n  goto three;\nscene three { goto one; }\nending x win { }`).diagnostics;
    expect(d.map((x) => `${x.code} ${x.line}:${x.col}`)).toEqual(["P03 6:1"]);
    expect(d[0].message).toContain("scene `two`");
    expect(d[0].message).toContain("line 4");
  });

  it("P03 at end of file", () => {
    expect(errors(`${HEAD}scene a {\n  goto a;\n`)).toEqual(["P03 5:1"]);
  });

  it("P04 for a keyword as a name, without a cascade (D2)", () => {
    expect(errors(`${HEAD}scene win { goto a; }\nending a win { }`)).toEqual(["P04 3:7"]);
    expect(errors(`${HEAD}var random = 1;\nending a win { }`)).toEqual(["P04 3:5"]);
    expect(errors(`${HEAD}scene b { random = 1; goto a; }\nending a win { }`)).toEqual(["P04 3:11"]);
  });

  it("scenery and Scene are names, not keywords", () => {
    expect(errors(`${HEAD}var Scene = 1;\nscene scenery { goto a; }\nending a win { }`)).toEqual([]);
  });

  it("P05 for a chained comparison at the second operator", () => {
    expect(errors(`${HEAD}var ok = 1 < 2 < 3;\nending a win { }`)).toEqual(["P05 3:16"]);
  });

  it("P06 for a declaration after a scene", () => {
    expect(errors(`${HEAD}ending a win { }\nvar late = 1;`)).toEqual(["P06 4:1"]);
  });

  it("allows exactly 100 nested brackets and rejects 101 with one P07", () => {
    const deep = (n: number) => `${HEAD}var x = ${"(".repeat(n)}1${")".repeat(n)};\nending a win { }`;
    expect(errors(deep(100))).toEqual([]);
    expect(errors(deep(101))).toEqual(["P07 3:109"]);
  });

  it("gives one P07 for 101 nested if blocks and skips the rest of the scene", () => {
    const ifs = "if (true) {".repeat(101) + " goto a; " + "}".repeat(101);
    expect(errors(`${HEAD}scene b { ${ifs} }\nending a win { }`).map((e) => e.split(" ")[0])).toEqual(["P07"]);
  });

  it("P08 when there is no scene", () => {
    expect(errors(HEAD)).toEqual(["P08 3:1"]);
  });

  it("an empty file gives only P01", () => {
    expect(errors("")).toEqual(["P01 1:1"]);
  });

  it("reports three errors in three scenes in one run", () => {
    const source = `${HEAD}scene a {\n  choice "Swim" lake;\n}\nscene b {\n  say "Hi"\n  goto c;\n}\nscene c {\n  choice "x" -> a when 1 < 2 < 3;\n}`;
    expect(errors(source).map((e) => e.split(" ")[0])).toEqual(["P01", "P02", "P05"]);
  });

  it("reports at most one error per statement", () => {
    expect(errors(`${HEAD}scene b {\n  choice choice choice;\n  goto a;\n}\nending a win { }`)).toEqual(["P01 4:10"]);
    expect(errors(`${HEAD}scene b {\n  gold = = 5;\n  goto a;\n}\nending a win { }`)).toEqual(["P01 4:10"]);
  });

  it("an error at } does not swallow the end of the scene", () => {
    expect(errors(`${HEAD}scene b { say }\nending a win { }`)).toEqual(["P01 3:15"]);
  });

  it("never crashes or hangs: every cut-off and every token-dropped version of a story", () => {
    const tokens = lex(`${HEAD}var g = 1;\nscene a {\n  if (g > 0 and not false) { choice "x" -> b when g == 1; } else { say "y"; }\n  Guard: "hi";\n  g = -(g + 2) * 3;\n  goto b;\n}\nending b win { give k; }`).tokens;
    for (let i = 0; i < tokens.length - 1; i++) {
      const cut = [...tokens.slice(0, i), tokens[tokens.length - 1]];
      const dropped = tokens.filter((_, j) => j !== i);
      expect(() => parse(cut)).not.toThrow();
      expect(() => parse(dropped)).not.toThrow();
    }
  });

  it("returns no AST when there is any syntax error (D13)", () => {
    expect(parseText(`${HEAD}scene a { say "x" }`).ast).toBeNull();
  });
});
