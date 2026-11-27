// Parser phase — expression rules (base class of Parser).
// In: tokens, through the TokenCursor helpers. Out: Expr nodes for
// expr → andExpr → notExpr → relExpr → addExpr → mulExpr → unary → primary.
// Each precedence level is its own function, lowest (or) to highest (unary
// minus); the ( ... )* loops replace left recursion. Also holds expectName
// and the nesting counter (P07), which statements use as well.

import type { Token, TokenType } from "../shared/types";
import type * as AST from "./ast";
import { KEYWORD_TYPES, ParseError, TokenCursor } from "./cursor";

// P07: deepest allowed nesting of if blocks, brackets, `not` and unary `-`.
const MAX_DEPTH = 100;

const RELOPS: TokenType[] = ["EQ", "NEQ", "LT", "GT", "LE", "GE"];

// Tokens that can begin a primary expression.
const PRIMARY_START = new Set<TokenType>(["NUMBER", "STRING", "TRUE", "FALSE", "ID", "HAS", "RANDOM", "LPAREN"]);

export class ExpressionParser extends TokenCursor {
  protected depth = 0; // current nesting depth, for P07

  // expr → andExpr ( "or" andExpr )*
  protected parseExpr(): AST.Expr {
    let left = this.parseAndExpr();
    while (this.match("OR")) left = this.binary(left, this.previous(), this.parseAndExpr());
    return left;
  }

  // andExpr → notExpr ( "and" notExpr )*
  private parseAndExpr(): AST.Expr {
    let left = this.parseNotExpr();
    while (this.match("AND")) left = this.binary(left, this.previous(), this.parseNotExpr());
    return left;
  }

  // notExpr → "not" notExpr | relExpr
  private parseNotExpr(): AST.Expr {
    if (!this.match("NOT")) return this.parseRelExpr();
    const op = this.previous();
    this.enter(op);
    const operand = this.parseNotExpr();
    this.leave();
    return { kind: "Not", line: op.line, col: op.col, op, operand };
  }

  // relExpr → addExpr ( relop addExpr )?
  // At most one relop: a second one is a chained comparison (P05).
  private parseRelExpr(): AST.Expr {
    const left = this.parseAddExpr();
    if (!this.match(...RELOPS)) return left;
    const result = this.binary(left, this.previous(), this.parseAddExpr());
    if (RELOPS.includes(this.peek().type)) {
      throw this.error("P05", `comparisons cannot be chained: found a second \`${this.peek().lexeme}\``, this.peek(),
        "compare two values at a time, e.g. `a < b and b < c`");
    }
    return result;
  }

  // addExpr → mulExpr ( ("+" | "-") mulExpr )*
  private parseAddExpr(): AST.Expr {
    let left = this.parseMulExpr();
    while (this.match("PLUS", "MINUS")) left = this.binary(left, this.previous(), this.parseMulExpr());
    return left;
  }

  // mulExpr → unary ( ("*" | "/") unary )*
  private parseMulExpr(): AST.Expr {
    let left = this.parseUnary();
    while (this.match("STAR", "SLASH")) left = this.binary(left, this.previous(), this.parseUnary());
    return left;
  }

  // unary → "-" unary | primary      (D1)
  private parseUnary(): AST.Expr {
    if (!this.match("MINUS")) return this.parsePrimary();
    const op = this.previous();
    this.enter(op);
    const operand = this.parseUnary();
    this.leave();
    return { kind: "Unary", line: op.line, col: op.col, op, operand };
  }

  // primary → NUMBER | STRING | "true" | "false" | ID | "has" ID
  //         | "random" "(" intLit "," intLit ")" | "(" expr ")"
  private parsePrimary(): AST.Expr {
    const token = this.peek();
    if (!PRIMARY_START.has(token.type)) {
      throw this.error("P01", `expected a value (number, text, true, false, a name, has, random or \`(\`) but found ${this.describe(token)}`, token);
    }
    this.advance();
    const at = { line: token.line, col: token.col };
    switch (token.type) {
      case "NUMBER": return { kind: "Number", ...at, value: Number(token.value) };
      case "STRING": return { kind: "String", ...at, value: String(token.value) };
      case "TRUE": return { kind: "Bool", ...at, value: true };
      case "FALSE": return { kind: "Bool", ...at, value: false };
      case "ID": return { kind: "Var", ...at, name: token };
      case "HAS": return { kind: "Has", ...at, item: this.expectName("an item name after `has`") };
      case "RANDOM": {
        this.expect("LPAREN", "`(` after `random`");
        const low = this.parseIntLit();
        this.expect("COMMA", "`,` between the two random bounds");
        const high = this.parseIntLit();
        this.expect("RPAREN", "`)` after the random bounds");
        return { kind: "Random", ...at, low, high };
      }
      default: { // LPAREN: a bracketed expression makes no node of its own
        this.enter(token);
        const inner = this.parseExpr();
        this.expect("RPAREN", `\`)\` to close the \`(\` at ${token.line}:${token.col}`);
        this.leave();
        return inner;
      }
    }
  }

  // intLit → "-"? NUMBER      (D1: random bounds may be negative)
  private parseIntLit(): number {
    const negative = this.match("MINUS");
    const value = Number(this.expect("NUMBER", "a whole number as a random bound").value);
    return negative ? -value : value;
  }

  // Build a Binary node; it sits at its left operand and keeps the operator token.
  private binary(left: AST.Expr, op: Token, right: AST.Expr): AST.BinaryExpr {
    return { kind: "Binary", line: left.line, col: left.col, op, left, right };
  }

  // Expect a name (ID). A keyword in its place is P04: it is reported and
  // then used as the name, so parsing goes on without a cascade (D2).
  protected expectName(what: string): Token {
    const token = this.peek();
    if (token.type === "ID") return this.advance();
    if (KEYWORD_TYPES.has(token.type)) {
      this.report("P04", `\`${token.lexeme}\` is a keyword and cannot be used as a name`, token,
        `keywords are reserved; choose another name, e.g. \`${token.lexeme}_1\``);
      return this.advance();
    }
    throw this.error("P01", `expected ${what} but found ${this.describe(token)}`, token);
  }

  // Go one nesting level deeper; past MAX_DEPTH report P07 and abandon the
  // whole scene (or declaration), because every level below would fail too.
  protected enter(token: Token): void {
    this.depth++;
    if (this.depth > MAX_DEPTH) {
      this.report("P07", `nesting too deep: more than ${MAX_DEPTH} levels of brackets, \`not\`, \`-\` or \`if\` blocks`, token,
        "split the expression or the if blocks into smaller pieces");
      throw new ParseError(true);
    }
  }

  // Come back up one nesting level.
  protected leave(): void {
    this.depth--;
  }
}
