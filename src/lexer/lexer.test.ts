// Unit tests for the lexer phase.
// In: small source strings. Out: checks on token types, lexemes, values,
// line/col positions and L01–L03 diagnostics.

import { describe, expect, it } from "vitest";
import { lex } from "./lexer";

// Token types only, without EOF — keeps the expectations short.
function types(source: string): string[] {
  return lex(source).tokens.slice(0, -1).map((t) => t.type);
}

// Diagnostics as "CODE line:col" strings.
function errors(source: string): string[] {
  return lex(source).diagnostics.map((d) => `${d.code} ${d.line}:${d.col}`);
}

describe("lexer: tokens and positions", () => {
  it("tokenises a header with 1-based line and col", () => {
    const { tokens, diagnostics } = lex('story "The Lost Key";\nstart forest;\n');
    expect(diagnostics).toEqual([]);
    expect(tokens.map((t) => [t.type, t.lexeme, t.line, t.col])).toEqual([
      ["STORY", "story", 1, 1],
      ["STRING", '"The Lost Key"', 1, 7],
      ["SEMI", ";", 1, 21],
      ["START", "start", 2, 1],
      ["ID", "forest", 2, 7],
      ["SEMI", ";", 2, 13],
      ["EOF", "", 3, 1],
    ]);
    expect(tokens[1].value).toBe("The Lost Key");
  });

  it("gives an empty file just EOF at 1:1", () => {
    expect(lex("").tokens).toEqual([{ type: "EOF", lexeme: "", line: 1, col: 1, length: 0 }]);
  });

  it("uses maximal munch for two-character operators", () => {
    expect(types("-> == != <= >= = < > - + * /")).toEqual([
      "ARROW", "EQ", "NEQ", "LE", "GE", "ASSIGN", "LT", "GT", "MINUS", "PLUS", "STAR", "SLASH",
    ]);
    expect(types("a->b")).toEqual(["ID", "ARROW", "ID"]);
  });

  it("reads punctuation", () => {
    expect(types("; : , { } ( )")).toEqual(["SEMI", "COLON", "COMMA", "LBRACE", "RBRACE", "LPAREN", "RPAREN"]);
  });

  it("recognises all 25 keywords", () => {
    const words = "story start var character item scene ending say choice goto if else when give take has random true false and or not win lose neutral";
    const result = types(words);
    expect(result).toHaveLength(25);
    expect(result).not.toContain("ID");
  });

  it("treats scenery and Scene as identifiers, not the keyword scene", () => {
    expect(types("scene scenery Scene scene_2")).toEqual(["SCENE", "ID", "ID", "ID"]);
  });

  it("emits - as MINUS and leaves unary/binary to the parser (D1)", () => {
    expect(types("-5")).toEqual(["MINUS", "NUMBER"]);
  });

  it("reads numbers with leading zeros (D4)", () => {
    const tokens = lex("007 2147483647").tokens;
    expect(tokens[0].value).toBe(7);
    expect(tokens[1].value).toBe(2147483647);
  });

  it("skips comments, but # inside a string is text", () => {
    const tokens = lex('say "Room #3"; # a comment\nsay "x";').tokens;
    expect(tokens.map((t) => t.type)).toEqual(["SAY", "STRING", "SEMI", "SAY", "STRING", "SEMI", "EOF"]);
    expect(tokens[1].value).toBe("Room #3");
  });

  it("handles a comment on the last line with no newline", () => {
    const tokens = lex("say;\n# end").tokens;
    expect(tokens.map((t) => t.type)).toEqual(["SAY", "SEMI", "EOF"]);
    expect(tokens[2]).toMatchObject({ line: 2, col: 6 });
  });

  it("counts lines correctly with Windows line endings", () => {
    const tokens = lex("story\r\n  start\r\n").tokens;
    expect(tokens[1]).toMatchObject({ type: "START", line: 2, col: 3 });
  });

  it("allows Unicode inside strings (D3)", () => {
    const { tokens, diagnostics } = lex('"Café ☕" x');
    expect(diagnostics).toEqual([]);
    expect(tokens[1]).toMatchObject({ type: "ID", col: 10 });
  });
});

describe("lexer: errors", () => {
  it("L01 for an unexpected character, and keeps going", () => {
    expect(errors("a @ b $ c")).toEqual(["L01 1:3", "L01 1:7"]);
    expect(types("a @ b")).toEqual(["ID", "ID"]);
  });

  it("L01 for ! gives a hint about not and !=", () => {
    const d = lex("!ok").diagnostics[0];
    expect(d.code).toBe("L01");
    expect(d.hint).toContain("not");
    expect(lex("a != b").diagnostics).toEqual([]);
  });

  it("L01 for && and || is one error each with a hint", () => {
    const list = lex("a && b || c").diagnostics;
    expect(list.map((d) => `${d.code} ${d.col} ${d.length}`)).toEqual(["L01 3 2", "L01 8 2"]);
    expect(list[0].hint).toContain("and");
    expect(list[1].hint).toContain("or");
  });

  it("L01 at the non-ASCII letter in café (D3)", () => {
    const { tokens, diagnostics } = lex("café");
    expect(diagnostics.map((d) => `${d.code} ${d.col}`)).toEqual(["L01 4"]);
    expect(tokens[0].lexeme).toBe("caf");
  });

  it("L02 at the opening quote, then resumes on the next line", () => {
    const { tokens, diagnostics } = lex('say "never ends;\ngoto x;');
    expect(diagnostics.map((d) => `${d.code} ${d.line}:${d.col}`)).toEqual(["L02 1:5"]);
    expect(tokens.map((t) => t.type)).toEqual(["SAY", "GOTO", "ID", "SEMI", "EOF"]);
  });

  it("L02 when the file ends inside a string", () => {
    expect(errors('say "abc')).toEqual(["L02 1:5"]);
  });

  it("L03 for a number above 2147483647", () => {
    expect(errors("2147483648")).toEqual(["L03 1:1"]);
    const token = lex("2147483648").tokens[0];
    expect(token.type).toBe("NUMBER");
    expect(token.value).toBeUndefined();
  });

  it("lists every lexical error in one run", () => {
    expect(errors('@\nsay "x\n99999999999\n!')).toEqual(["L01 1:1", "L02 2:5", "L03 3:1", "L01 4:1"]);
  });
});
