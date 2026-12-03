// Semantic phase — expression type checking.
// In: an expression node and the symbol table. Out: the expression's type
// ("int", "bool", "string", or "error"), reporting E04, E06, E09 and E10.
// When an operand already has type "error" nothing more is reported, so one
// mistake gives exactly one message (cascade rule).

import type { Expr } from "../parser/ast";
import { ITEM, VARIABLE, report, use, type Context, type Type } from "./symbols";

// Work out the type of an expression (rules 4, 6, 9, 10).
export function typeOf(ctx: Context, expr: Expr): Type {
  switch (expr.kind) {
    case "Number": return "int";
    case "String": return "string";
    case "Bool": return "bool";
    case "Var": {
      const sym = use(ctx, expr.name, VARIABLE); // rule 4
      return sym ? sym.type : "error";
    }
    case "Has":
      use(ctx, expr.item, ITEM); // rule 6; the result is a bool either way
      return "bool";
    case "Random":
      // rule 10: random(a, b) needs a <= b
      if (expr.low > expr.high) {
        report(ctx, "error", "E10", `random(${expr.low}, ${expr.high}): the first bound must not be larger than the second`,
          { line: expr.line, col: expr.col, length: 6 }, `write random(${expr.high}, ${expr.low})`);
      }
      return "int";
    case "Unary": {
      // rule 9: unary minus needs an int
      const t = typeOf(ctx, expr.operand);
      if (t === "error") return "error";
      if (t !== "int") return typeError(ctx, expr.op, `unary \`-\` needs an int, but the value is ${t}`);
      return "int";
    }
    case "Not": {
      // rule 9: not needs a bool
      const t = typeOf(ctx, expr.operand);
      if (t === "error") return "error";
      if (t !== "bool") return typeError(ctx, expr.op, `\`not\` needs a bool, but the value is ${t}`);
      return "bool";
    }
    case "Binary":
      return binaryType(ctx, expr);
  }
}

// Type of a binary expression (rule 9), plus E10 for dividing by a literal 0.
function binaryType(ctx: Context, expr: Extract<Expr, { kind: "Binary" }>): Type {
  const left = typeOf(ctx, expr.left);
  const right = typeOf(ctx, expr.right);
  if (left === "error" || right === "error") return "error";
  const op = expr.op.lexeme;
  const both = `${left} and ${right}`;
  switch (op) {
    case "+": case "-": case "*": case "/":
      if (left !== "int" || right !== "int") return typeError(ctx, expr.op, `\`${op}\` needs two ints, but got ${both}`);
      // rule 10 / D5: dividing by the literal 0 is caught now; other zeros at runtime (R01)
      if (op === "/" && expr.right.kind === "Number" && expr.right.value === 0) {
        report(ctx, "error", "E10", "division by the literal 0", expr.op, "dividing by zero has no answer");
      }
      return "int";
    case "<": case ">": case "<=": case ">=":
      if (left !== "int" || right !== "int") return typeError(ctx, expr.op, `\`${op}\` needs two ints, but got ${both}`);
      return "bool";
    case "==": case "!=":
      if (left !== right) return typeError(ctx, expr.op, `\`${op}\` needs both sides to have the same type, but got ${both}`);
      return "bool";
    default: // "and", "or"
      if (left !== "bool" || right !== "bool") return typeError(ctx, expr.op, `\`${op}\` needs two bools, but got ${both}`);
      return "bool";
  }
}

// Report E09 at an operator and return "error" so callers stay quiet.
function typeError(ctx: Context, at: { line: number; col: number; length: number }, message: string): Type {
  report(ctx, "error", "E09", message, at);
  return "error";
}
