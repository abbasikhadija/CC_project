// Semantic phase — analyzer (runs only when lexing and parsing found no errors).
// In: the Program AST. Out: symbol table rows, the scene graph and semantic
// Diagnostics: errors E01–E13 and warnings W14–W17 (SPEC "Semantic rules").
// Pass 1 declares every name; pass 2 type-checks the var initializers in
// source order and then walks every scene, collecting graph edges.
// Helpers: symbols.ts (table and lookups), typeCheck.ts (expression types),
// sceneGraph.ts (graph, BFS, W14/W15).

import type { Diagnostic, Token } from "../shared/types";
import type { Expr, Program, SceneDef, Stmt } from "../parser/ast";
import { buildGraph, reachabilityWarnings, type NamedEdge, type SceneGraph } from "./sceneGraph";
import { CHARACTER, ITEM, SCENE_TARGET, START_SCENE, VARIABLE, declare, newContext, report, symbolRows, use,
  type Context, type SymbolRow } from "./symbols";
import { typeOf } from "./typeCheck";

export type { SymbolRow } from "./symbols";

export interface AnalyzeResult {
  symbols: SymbolRow[];
  graph: SceneGraph;
  diagnostics: Diagnostic[];
}

// What the walk over one scene finds out, for rules 12 and 16.
interface SceneInfo {
  scene: SceneDef;
  edges: NamedEdge[];
  choices: number;
  unguardedChoices: number; // no `when` and not inside an `if`
  gotos: number;
}

// Check a whole program.
export function analyze(ast: Program): AnalyzeResult {
  const ctx = newContext();

  // Pass 1: put every name in one table (rule 3 spans all kinds).
  for (const decl of ast.decls) {
    if (decl.kind === "VarDecl") declare(ctx, decl.name, "variable");
    else if (decl.kind === "CharDecl") declare(ctx, decl.name, "character", `"${decl.display}"`);
    else declare(ctx, decl.name, "item", `"${decl.display}"`);
  }
  for (const scene of ast.scenes) {
    declare(ctx, scene.name, scene.kind === "Ending" ? "ending" : "scene", scene.endType ?? "");
  }

  // Pass 2a: var initializers in source order (rule 4). A variable becomes
  // visible only after its own initializer, so `var x = x + 1;` is E04.
  // Its type is the type of its initial value (rule 7).
  for (const decl of ast.decls) {
    if (decl.kind !== "VarDecl") continue;
    const type = typeOf(ctx, decl.init);
    const sym = ctx.symbols.get(decl.name.lexeme);
    if (sym && sym.token === decl.name) sym.type = type; // not for a duplicate (E03)
    ctx.visibleVars.add(decl.name.lexeme);
  }

  // Rule 1: the start scene must be defined (a scene or an ending, D11).
  const startSym = use(ctx, ast.start, START_SCENE);

  // Pass 2b: every scene body, collecting the scene graph edges (D12).
  const edges: NamedEdge[] = [];
  for (const scene of ast.scenes) checkScene(ctx, scene, edges);

  // Rules 14 and 15 need the whole graph; BFS is skipped when E01 fired.
  const graph = buildGraph(ast.scenes, edges, ast.start, startSym !== undefined);
  ctx.diagnostics.push(...reachabilityWarnings(graph, ast.scenes, ast.start));
  return { symbols: symbolRows(ctx), graph, diagnostics: ctx.diagnostics };
}

// Check one scene or ending, then apply the whole-scene rules 12 and 16.
function checkScene(ctx: Context, scene: SceneDef, edges: NamedEdge[]): void {
  const info: SceneInfo = { scene, edges, choices: 0, unguardedChoices: 0, gotos: 0 };
  checkBlock(ctx, scene.body, info, false, false);
  if (scene.kind === "Ending") return;
  const name = scene.name.lexeme;
  if (info.choices === 0 && info.gotos === 0) {
    // rule 12
    report(ctx, "error", "E12", `scene \`${name}\` has no way out: it needs at least one \`choice\` or \`goto\``, scene.name,
      "add a choice or a goto, or make it an `ending`");
  } else if (info.gotos === 0 && info.unguardedChoices === 0) {
    // rule 16
    report(ctx, "warning", "W16", `every choice in scene \`${name}\` is guarded (by \`when\` or inside an \`if\`), so the player could get stuck`,
      scene.name, "add one choice without a condition");
  }
}

// Check the statements of one block, in order. `insideIf` says whether the
// block is an if/else branch (its choices count as guarded, rule 16).
// `choiceBefore` says whether a choice may already have been collected on
// this path (rule 17). Returns that flag for the end of the block.
function checkBlock(ctx: Context, stmts: Stmt[], info: SceneInfo, insideIf: boolean, choiceBefore: boolean): boolean {
  let choiceSeen = choiceBefore;
  stmts.forEach((stmt, index) => {
    switch (stmt.kind) {
      case "Say":
        break;
      case "Choice":
        info.choices++;
        if (stmt.guard === null && !insideIf) info.unguardedChoices++;
        notInEnding(ctx, info, stmt, "choice");
        addEdge(ctx, info, stmt.target, stmt.text);
        if (stmt.guard) checkCondition(ctx, stmt.guard, "`when`");
        choiceSeen = true;
        break;
      case "Goto":
        info.gotos++;
        notInEnding(ctx, info, stmt, "goto");
        addEdge(ctx, info, stmt.target, "goto");
        if (index < stmts.length - 1) {
          // rule 13
          report(ctx, "error", "E13", `\`goto\` must be the last statement in its block: the statement on line ${stmts[index + 1].line} would never run`,
            { line: stmt.line, col: stmt.col, length: 4 }, "move the goto to the end, or remove the statements after it");
        }
        if (choiceSeen) {
          // rule 17 (D7)
          report(ctx, "warning", "W17", "this goto runs after a choice was already collected, so that choice is never shown",
            { line: stmt.line, col: stmt.col, length: 4 }, "put the goto and the choice in different if/else branches, or remove one");
        }
        break;
      case "If": {
        checkCondition(ctx, stmt.cond, "`if (...)`");
        const afterThen = checkBlock(ctx, stmt.then, info, true, choiceSeen);
        const afterElse = stmt.else ? checkBlock(ctx, stmt.else, info, true, choiceSeen) : choiceSeen;
        choiceSeen = afterThen || afterElse;
        break;
      }
      case "Give":
      case "Take":
        use(ctx, stmt.item, ITEM); // rule 6
        break;
      case "Dialogue":
        use(ctx, stmt.speaker, CHARACTER); // rule 5
        break;
      case "Assign": {
        const sym = use(ctx, stmt.name, VARIABLE); // rule 4
        const type = typeOf(ctx, stmt.value);
        if (sym && sym.type !== "error" && type !== "error" && type !== sym.type) {
          // rule 7
          report(ctx, "error", "E07", `type mismatch: \`${sym.name}\` is ${sym.type} but the value is ${type}`, stmt.name,
            "a variable keeps the type of its initial value");
        }
        break;
      }
    }
  });
  return choiceSeen;
}

// Rule 11: an ending cannot contain `choice` or `goto`.
function notInEnding(ctx: Context, info: SceneInfo, stmt: Stmt, keyword: string): void {
  if (info.scene.kind !== "Ending") return;
  report(ctx, "error", "E11", `an ending cannot contain \`${keyword}\` (ending \`${info.scene.name.lexeme}\`)`,
    { line: stmt.line, col: stmt.col, length: keyword.length }, "the story stops at an ending; use a normal `scene` instead");
}

// Rule 2: a choice or goto target must be a scene or ending; if it is,
// record a graph edge from the current scene (D12).
function addEdge(ctx: Context, info: SceneInfo, target: Token, label: string): void {
  if (use(ctx, target, SCENE_TARGET)) {
    info.edges.push({ from: info.scene.name.lexeme, to: target.lexeme, label, line: target.line });
  }
}

// Rule 8: the condition of `if` and `when` must be bool.
function checkCondition(ctx: Context, expr: Expr, where: string): void {
  const type = typeOf(ctx, expr);
  if (type === "bool" || type === "error") return;
  report(ctx, "error", "E08", `the condition in ${where} must be bool, but it is ${type}`, startOf(expr),
    "compare it, e.g. `gold > 0`");
}

// Where an expression starts, for underlining: its leftmost token.
function startOf(expr: Expr): { line: number; col: number; length: number } {
  if (expr.kind === "Var") return expr.name;
  if (expr.kind === "Binary") return startOf(expr.left);
  return { line: expr.line, col: expr.col, length: 1 };
}
