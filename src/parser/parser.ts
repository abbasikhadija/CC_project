// Parser phase (syntax analysis, recursive descent).
// In: the token list from the lexer. Out: a Program AST plus syntax
// Diagnostics (P01–P08). The AST is null when there is any syntax error,
// because later phases only run on a correct tree (D13).
// There is one parse function per grammar nonterminal in SPEC.md, named
// after it. Cursor helpers (peek, advance, expect, synchronize ...) are in
// cursor.ts; the expression rules and expectName are in expressions.ts.

import type { Diagnostic, Token } from "../shared/types";
import type * as AST from "./ast";
import { KEYWORD_TYPES, ParseError } from "./cursor";
import { ExpressionParser } from "./expressions";

export interface ParseResult {
  ast: AST.Program | null;
  diagnostics: Diagnostic[];
}

// Parse a whole token list.
export function parse(tokens: Token[]): ParseResult {
  return new Parser(tokens).run();
}

class Parser extends ExpressionParser {
  // Parse the program; hand back the tree only if no error was found.
  run(): ParseResult {
    const program = this.parseProgram();
    return { ast: this.diagnostics.length === 0 ? program : null, diagnostics: this.diagnostics };
  }

  // program → header decl* sceneDef+
  private parseProgram(): AST.Program {
    const first = this.peek();
    const program: AST.Program = { kind: "Program", line: first.line, col: first.col, title: "", start: first, decls: [], scenes: [] };
    try {
      this.parseHeader(program);
    } catch (e) {
      this.recoverTopLevel(e);
    }
    while (this.check("VAR") || this.check("CHARACTER") || this.check("ITEM")) {
      this.tryTopLevel(() => program.decls.push(this.parseDecl()));
    }
    while (!this.check("EOF")) {
      const token = this.peek();
      if (token.type === "SCENE" || token.type === "ENDING") {
        this.tryTopLevel(() => program.scenes.push(this.parseSceneDef()));
      } else if (token.type === "VAR" || token.type === "CHARACTER" || token.type === "ITEM") {
        // P06 (D10): report, then still parse the declaration so nothing cascades.
        this.report("P06", `declarations must come before the first scene, but found \`${token.lexeme}\``, token,
          "move this declaration above the first scene");
        this.tryTopLevel(() => program.decls.push(this.parseDecl()));
      } else {
        this.tryTopLevel(() => {
          throw this.error("P01", `expected \`scene\` or \`ending\` but found ${this.describe(token)}`, token);
        });
      }
    }
    // P08: sceneDef+ needs at least one scene.
    if (program.scenes.length === 0) {
      this.report("P08", "a story needs at least one scene or ending, but found end of file", this.peek());
    }
    return program;
  }

  // Run one top-level parse step; on a ParseError skip to the next declaration or scene.
  private tryTopLevel(step: () => void): void {
    try {
      step();
    } catch (e) {
      this.recoverTopLevel(e);
    }
  }

  // Top-level recovery: rethrow real bugs, otherwise skip ahead.
  private recoverTopLevel(e: unknown): void {
    if (!(e instanceof ParseError)) throw e;
    this.depth = 0; // the throw skipped the leave() calls
    this.skipToNextTopLevel();
  }

  // header → "story" STRING ";" "start" ID ";"
  private parseHeader(program: AST.Program): void {
    this.expect("STORY", "`story` at the start of the program");
    program.title = String(this.expect("STRING", "the story title in quotes after `story`").value);
    this.expectSemi("the story title");
    this.expect("START", "`start` after the story title");
    program.start = this.expectName("the start scene name after `start`");
    this.expectSemi("the start scene name");
  }

  // decl → varDecl | charDecl | itemDecl
  private parseDecl(): AST.Decl {
    if (this.check("VAR")) return this.parseVarDecl();
    if (this.check("CHARACTER")) return this.parseCharDecl();
    return this.parseItemDecl();
  }

  // varDecl → "var" ID "=" expr ";"
  private parseVarDecl(): AST.VarDecl {
    const keyword = this.advance();
    const name = this.expectName("a variable name after `var`");
    this.expect("ASSIGN", `\`=\` after the variable name \`${name.lexeme}\``);
    const init = this.parseExpr();
    this.expectSemi("the variable declaration");
    return { kind: "VarDecl", line: keyword.line, col: keyword.col, name, init };
  }

  // charDecl → "character" ID STRING ";"
  private parseCharDecl(): AST.CharDecl {
    const keyword = this.advance();
    const name = this.expectName("a character name after `character`");
    const display = String(this.expect("STRING", "the character's display name in quotes").value);
    this.expectSemi("the character declaration");
    return { kind: "CharDecl", line: keyword.line, col: keyword.col, name, display };
  }

  // itemDecl → "item" ID STRING ";"
  private parseItemDecl(): AST.ItemDecl {
    const keyword = this.advance();
    const name = this.expectName("an item name after `item`");
    const display = String(this.expect("STRING", "the item's display name in quotes").value);
    this.expectSemi("the item declaration");
    return { kind: "ItemDecl", line: keyword.line, col: keyword.col, name, display };
  }

  // sceneDef → "scene" ID block | "ending" ID endType block
  private parseSceneDef(): AST.SceneDef {
    const keyword = this.advance();
    const isEnding = keyword.type === "ENDING";
    const name = this.expectName(`a name after \`${keyword.lexeme}\``);
    let endType: AST.EndType | undefined;
    if (isEnding) endType = this.parseEndType();
    const label = `${keyword.lexeme} \`${name.lexeme}\``;
    const block = this.parseBlock(label);
    const scene: AST.SceneDef = { kind: isEnding ? "Ending" : "Scene", line: keyword.line, col: keyword.col, name, openBrace: block.open, body: block.body };
    if (endType) scene.endType = endType;
    return scene;
  }

  // endType → "win" | "lose" | "neutral"
  private parseEndType(): AST.EndType {
    if (this.match("WIN", "LOSE", "NEUTRAL")) return this.previous().lexeme as AST.EndType;
    throw this.error("P01", `expected \`win\`, \`lose\` or \`neutral\` after the ending name but found ${this.describe(this.peek())}`, this.peek());
  }

  // block → "{" stmt* "}"
  // The loop also stops at `scene`/`ending` (they cannot appear inside a
  // block) and at EOF; then the "}" is missing (P03) and parsing continues
  // as if it were there.
  private parseBlock(label: string): { open: Token; body: AST.Stmt[] } {
    const open = this.expect("LBRACE", `\`{\` to start ${label}`);
    const body: AST.Stmt[] = [];
    while (!this.check("RBRACE") && !this.check("EOF") && !this.check("SCENE") && !this.check("ENDING")) {
      const depthBefore = this.depth;
      try {
        body.push(this.parseStmt());
      } catch (e) {
        if (!(e instanceof ParseError) || e.abortScene) throw e;
        this.depth = depthBefore; // the throw skipped the leave() calls
        this.synchronize();
      }
    }
    if (!this.match("RBRACE")) {
      this.report("P03", `missing \`}\` to close ${label} (its \`{\` is on line ${open.line}); found ${this.describe(this.peek())}`, this.peek());
    }
    return { open, body };
  }

  // stmt → sayStmt | choiceStmt | gotoStmt | ifStmt | giveStmt | takeStmt | idStmt
  // The next token decides which one (the grammar is LL(1)).
  private parseStmt(): AST.Stmt {
    const token = this.peek();
    switch (token.type) {
      case "SAY": return this.parseSayStmt();
      case "CHOICE": return this.parseChoiceStmt();
      case "GOTO": return this.parseGotoStmt();
      case "IF": return this.parseIfStmt();
      case "GIVE": return this.parseGiveStmt();
      case "TAKE": return this.parseTakeStmt();
      case "ID": return this.parseIdStmt();
    }
    // A keyword followed by ":" or "=" was meant as a name: parse it as an
    // idStmt so expectName reports P04 (e.g. `random = 1;`).
    const next = this.peekNext().type;
    if (KEYWORD_TYPES.has(token.type) && (next === "COLON" || next === "ASSIGN")) return this.parseIdStmt();
    throw this.error("P01", `expected a statement (say, choice, goto, if, give, take, or a name) but found ${this.describe(token)}`, token);
  }

  // sayStmt → "say" STRING ";"
  private parseSayStmt(): AST.SayStmt {
    const keyword = this.advance();
    const text = String(this.expect("STRING", "text in quotes after `say`").value);
    this.expectSemi("say text");
    return { kind: "Say", line: keyword.line, col: keyword.col, text };
  }

  // choiceStmt → "choice" STRING "->" ID guard? ";"     guard → "when" expr
  private parseChoiceStmt(): AST.ChoiceStmt {
    const keyword = this.advance();
    const text = String(this.expect("STRING", "the choice text in quotes after `choice`").value);
    this.expect("ARROW", "`->` after choice text");
    const target = this.expectName("a scene name after `->`");
    const guard = this.match("WHEN") ? this.parseExpr() : null;
    this.expectSemi("the choice");
    return { kind: "Choice", line: keyword.line, col: keyword.col, text, target, guard };
  }

  // gotoStmt → "goto" ID ";"
  private parseGotoStmt(): AST.GotoStmt {
    const keyword = this.advance();
    const target = this.expectName("a scene name after `goto`");
    this.expectSemi("the goto target");
    return { kind: "Goto", line: keyword.line, col: keyword.col, target };
  }

  // ifStmt → "if" "(" expr ")" block elsePart?     elsePart → "else" ( block | ifStmt )
  // The if counts one nesting level for its condition and then-block; the
  // depth is restored before `else`, so a long else-if chain is not "deep".
  private parseIfStmt(): AST.IfStmt {
    const keyword = this.advance();
    this.enter(keyword);
    this.expect("LPAREN", "`(` after `if`");
    const cond = this.parseExpr();
    this.expect("RPAREN", "`)` after the if condition");
    const then = this.parseBlock("the if block").body;
    this.leave();
    let elseBody: AST.Stmt[] | null = null;
    if (this.match("ELSE")) {
      elseBody = this.check("IF") ? [this.parseIfStmt()] : this.parseBlock("the else block").body;
    }
    return { kind: "If", line: keyword.line, col: keyword.col, cond, then, else: elseBody };
  }

  // giveStmt → "give" ID ";"
  private parseGiveStmt(): AST.GiveStmt {
    const keyword = this.advance();
    const item = this.expectName("an item name after `give`");
    this.expectSemi("the item name");
    return { kind: "Give", line: keyword.line, col: keyword.col, item };
  }

  // takeStmt → "take" ID ";"
  private parseTakeStmt(): AST.TakeStmt {
    const keyword = this.advance();
    const item = this.expectName("an item name after `take`");
    this.expectSemi("the item name");
    return { kind: "Take", line: keyword.line, col: keyword.col, item };
  }

  // idStmt → ID idTail ";"     idTail → ":" STRING | "=" expr   (left-factored)
  private parseIdStmt(): AST.DialogueStmt | AST.AssignStmt {
    const name = this.expectName("a name");
    if (this.match("COLON")) {
      const text = String(this.expect("STRING", `dialogue text in quotes after \`${name.lexeme}:\``).value);
      this.expectSemi("the dialogue text");
      return { kind: "Dialogue", line: name.line, col: name.col, speaker: name, text };
    }
    if (this.match("ASSIGN")) {
      const value = this.parseExpr();
      this.expectSemi("the assignment");
      return { kind: "Assign", line: name.line, col: name.col, name, value };
    }
    throw this.error("P01", `expected \`:\` (dialogue) or \`=\` (assignment) after \`${name.lexeme}\` but found ${this.describe(this.peek())}`, this.peek());
  }

  // Expect the ";" that ends a statement or declaration.
  // If the next token is on a later line (or is "}" or EOF) the ";" was
  // simply forgotten: report P02 at the end of the previous token and carry
  // on as if it were there. Otherwise something unexpected follows on the
  // same line, which is a general P01.
  private expectSemi(after: string): void {
    if (this.match("SEMI")) return;
    const prev = this.previous();
    const next = this.peek();
    if (next.line > prev.line || next.type === "RBRACE" || next.type === "EOF") {
      this.report("P02", `expected \`;\` after ${after}`, { line: prev.line, col: prev.col + prev.length, length: 1 });
      return;
    }
    throw this.error("P01", `expected \`;\` after ${after} but found ${this.describe(next)}`, next);
  }
}
