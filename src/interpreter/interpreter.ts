// Interpreter phase (runs the story).
// In: a Program AST that compiled without errors. Out: a Story object whose
// start() and choose() return a View of what the player sees. Runtime
// problems (R01 division by zero, R02 endless goto loop, R03 stuck player)
// stop the story and come back as View.error with a line and column.
// State: variable values, the inventory (a set), the current scene, the
// path taken, and the choices offered right now.

import type { Diagnostic } from "../shared/types";
import { makeDiagnostic } from "../shared/diagnostics";
import type { EndType, Expr, Program, SceneDef, Stmt } from "../parser/ast";

// One line of story output. "note" is a muted message such as "(not carrying Rusty Key)".
export interface StoryLine {
  scene: string;
  kind: "say" | "dialogue" | "note";
  speaker?: string; // display name, for dialogue (D15)
  text: string;
}

// Everything the Play tab needs to draw one moment of the story.
export interface View {
  scene: string;
  lines: StoryLine[];
  choices: { index: number; text: string }[]; // index is 1-based, as shown on the buttons
  ending?: EndType;
  error?: Diagnostic;
  variables: Record<string, number | boolean | string>;
  inventory: { id: string; name: string }[];
  path: string[];
}

export interface Story {
  start(): View;
  choose(index: number): View;
}

export interface StoryOptions {
  random?: () => number; // returns a number in [0, 1), like Math.random (D14)
}

type Value = number | boolean | string;

// D8: this many gotos in a row without a player choice is R02.
const MAX_JUMPS = 1000;

// Thrown to stop the story at a runtime error; carries the Diagnostic.
class RuntimeError extends Error {
  constructor(public diagnostic: Diagnostic) {
    super(diagnostic.message);
  }
}

// Make a runtime error at a position.
function runtimeError(code: string, message: string, at: { line: number; col: number; length: number }, hint?: string): RuntimeError {
  return new RuntimeError(makeDiagnostic("runtime", "error", code, message, at, hint));
}

// Build a runnable story. Nothing runs until start() is called.
export function createStory(ast: Program, opts: StoryOptions = {}): Story {
  const random = opts.random ?? Math.random;

  // Lookup tables, built once.
  const scenes = new Map<string, SceneDef>();
  for (const scene of ast.scenes) if (!scenes.has(scene.name.lexeme)) scenes.set(scene.name.lexeme, scene);
  const displayName = new Map<string, string>(); // characters and items
  for (const decl of ast.decls) if (decl.kind !== "VarDecl") displayName.set(decl.name.lexeme, decl.display);

  // Story state.
  let variables = new Map<string, Value>();
  let inventory = new Set<string>();
  let path: string[] = [];
  let lines: StoryLine[] = [];
  let choices: { text: string; target: string }[] = [];
  let current = "";
  let finished = false; // true after an ending or a runtime error

  // Evaluate an expression to a value. Types were already checked by the
  // semantic analyzer, so plain casts are safe here.
  function evaluate(expr: Expr): Value {
    switch (expr.kind) {
      case "Number": case "String": case "Bool": return expr.value;
      case "Var": return variables.get(expr.name.lexeme) as Value;
      case "Has": return inventory.has(expr.item.lexeme);
      // D14: inclusive at both ends
      case "Random": return expr.low + Math.floor(random() * (expr.high - expr.low + 1));
      case "Unary": return -(evaluate(expr.operand) as number);
      case "Not": return !evaluate(expr.operand);
      case "Binary": return evaluateBinary(expr);
    }
  }

  // Evaluate a binary operator. `and`/`or` stop early when the left side
  // decides the answer, so the right side may not run at all.
  function evaluateBinary(expr: Extract<Expr, { kind: "Binary" }>): Value {
    const op = expr.op.lexeme;
    if (op === "and") return (evaluate(expr.left) as boolean) && (evaluate(expr.right) as boolean);
    if (op === "or") return (evaluate(expr.left) as boolean) || (evaluate(expr.right) as boolean);
    const left = evaluate(expr.left);
    const right = evaluate(expr.right);
    switch (op) {
      case "+": return (left as number) + (right as number);
      case "-": return (left as number) - (right as number);
      case "*": return (left as number) * (right as number);
      case "/":
        // R01 (D5): the divisor is 0 only now, at runtime
        if (right === 0) throw runtimeError("R01", "division by zero", expr.op, "check the divisor before dividing, e.g. with an if");
        return Math.trunc((left as number) / (right as number)); // D5: truncate toward zero
      case "<": return left < right;
      case ">": return left > right;
      case "<=": return left <= right;
      case ">=": return left >= right;
      case "==": return left === right;
      default: return left !== right; // "!="
    }
  }

  // Run statements in order. Returns the goto statement if one ran (the
  // jump happens immediately, D7), otherwise null.
  function runBlock(stmts: Stmt[]): Extract<Stmt, { kind: "Goto" }> | null {
    for (const stmt of stmts) {
      switch (stmt.kind) {
        case "Say":
          lines.push({ scene: current, kind: "say", text: stmt.text });
          break;
        case "Dialogue": // D15: show the character's display name
          lines.push({ scene: current, kind: "dialogue", speaker: displayName.get(stmt.speaker.lexeme), text: stmt.text });
          break;
        case "Choice": // the guard is checked now, when the choice is collected
          if (stmt.guard === null || evaluate(stmt.guard) === true) choices.push({ text: stmt.text, target: stmt.target.lexeme });
          break;
        case "Goto":
          return stmt;
        case "If": {
          const branch = evaluate(stmt.cond) === true ? stmt.then : stmt.else;
          const jumped = branch ? runBlock(branch) : null;
          if (jumped) return jumped;
          break;
        }
        case "Give": // D6: inventory is a set; giving a held item does nothing
          if (inventory.has(stmt.item.lexeme)) note(`(already carrying ${displayName.get(stmt.item.lexeme)})`);
          else inventory.add(stmt.item.lexeme);
          break;
        case "Take": // D6: taking an item not held does nothing
          if (!inventory.has(stmt.item.lexeme)) note(`(not carrying ${displayName.get(stmt.item.lexeme)})`);
          else inventory.delete(stmt.item.lexeme);
          break;
        case "Assign":
          variables.set(stmt.name.lexeme, evaluate(stmt.value));
          break;
      }
    }
    return null;
  }

  // Add a muted note to the story output.
  function note(text: string): void {
    lines.push({ scene: current, kind: "note", text });
  }

  // Enter a scene and follow gotos in a loop (not recursion, D8) until the
  // story reaches an ending or a scene that offers choices.
  function enterScene(name: string): View {
    let jumps = 0;
    let sceneName = name;
    for (;;) {
      const scene = scenes.get(sceneName) as SceneDef;
      current = sceneName;
      path.push(sceneName);
      choices = []; // D7: choices collected before a goto are discarded
      const jump = runBlock(scene.body);
      if (jump) {
        jumps++;
        if (jumps >= MAX_JUMPS) {
          throw runtimeError("R02", `possible infinite loop: ${MAX_JUMPS} scene jumps through goto without a player choice`,
            { line: jump.line, col: jump.col, length: 4 }, "make sure every goto loop passes through a scene with a choice");
        }
        sceneName = jump.target.lexeme;
        continue;
      }
      if (scene.kind === "Ending") {
        finished = true;
        return view(scene.endType);
      }
      if (choices.length === 0) {
        // R03 (D9): the runtime twin of W16
        throw runtimeError("R03", `no available choice in scene \`${sceneName}\`; the player is stuck`, scene.name,
          "add a choice without a condition, or a goto");
      }
      return view();
    }
  }

  // Take a snapshot of the state for the UI.
  function view(ending?: EndType, error?: Diagnostic): View {
    const v: View = {
      scene: current,
      lines: [...lines],
      choices: choices.map((c, i) => ({ index: i + 1, text: c.text })),
      variables: Object.fromEntries(variables),
      inventory: [...inventory].map((id) => ({ id, name: displayName.get(id) ?? id })),
      path: [...path],
    };
    if (ending) v.ending = ending;
    if (error) {
      v.error = error;
      v.choices = [];
    }
    return v;
  }

  // Run one step; a runtime error ends the story with an error View.
  function safely(step: () => View): View {
    try {
      return step();
    } catch (e) {
      if (!(e instanceof RuntimeError)) throw e;
      finished = true;
      return view(undefined, e.diagnostic);
    }
  }

  return {
    // Start (or restart) from a clean state: set every variable from its
    // initializer in source order, then enter the start scene.
    start(): View {
      variables = new Map();
      inventory = new Set();
      path = [];
      lines = [];
      choices = [];
      current = ast.start.lexeme;
      finished = false;
      return safely(() => {
        for (const decl of ast.decls) {
          if (decl.kind === "VarDecl") variables.set(decl.name.lexeme, evaluate(decl.init));
        }
        return enterScene(ast.start.lexeme);
      });
    },

    // Pick choice number `index` (1-based, as shown) and move on.
    choose(index: number): View {
      if (finished) throw new Error("the story has finished; call start() to play again");
      const choice = choices[index - 1];
      if (!choice) throw new Error(`there is no choice number ${index}`);
      lines = [];
      return safely(() => enterScene(choice.target));
    },
  };
}

