// Parser phase — AST node types.
// In: nothing (types only). Out: the tree shapes the parser builds and the
// semantic analyzer and interpreter read. One node type per grammar construct.
// Every node has kind, line and col. Name references keep their Token so an
// error can underline exactly the name; Binary/Unary/Not keep the operator Token.

import type { Token } from "../shared/types";

// program → header decl* sceneDef+
export interface Program {
  kind: "Program";
  line: number;
  col: number;
  title: string; // header → "story" STRING ";" ...
  start: Token; // ... "start" ID ";"
  decls: Decl[];
  scenes: SceneDef[];
}

// decl → varDecl | charDecl | itemDecl
export type Decl = VarDecl | CharDecl | ItemDecl;

// varDecl → "var" ID "=" expr ";"
export interface VarDecl { kind: "VarDecl"; line: number; col: number; name: Token; init: Expr }

// charDecl → "character" ID STRING ";"
export interface CharDecl { kind: "CharDecl"; line: number; col: number; name: Token; display: string }

// itemDecl → "item" ID STRING ";"
export interface ItemDecl { kind: "ItemDecl"; line: number; col: number; name: Token; display: string }

export type EndType = "win" | "lose" | "neutral";

// sceneDef → "scene" ID block | "ending" ID endType block
// kind tells the two apart; endType is set only for endings.
export interface SceneDef {
  kind: "Scene" | "Ending";
  line: number;
  col: number;
  name: Token;
  endType?: EndType;
  openBrace: Token; // the "{" of the block, used by P03 messages
  body: Stmt[];
}

// stmt → sayStmt | choiceStmt | gotoStmt | ifStmt | giveStmt | takeStmt | idStmt
export type Stmt = SayStmt | ChoiceStmt | GotoStmt | IfStmt | GiveStmt | TakeStmt | DialogueStmt | AssignStmt;

// sayStmt → "say" STRING ";"
export interface SayStmt { kind: "Say"; line: number; col: number; text: string }

// choiceStmt → "choice" STRING "->" ID guard? ";"    guard → "when" expr
export interface ChoiceStmt { kind: "Choice"; line: number; col: number; text: string; target: Token; guard: Expr | null }

// gotoStmt → "goto" ID ";"
export interface GotoStmt { kind: "Goto"; line: number; col: number; target: Token }

// ifStmt → "if" "(" expr ")" block elsePart?    elsePart → "else" ( block | ifStmt )
// An `else if` is stored as an else branch holding a single IfStmt.
export interface IfStmt { kind: "If"; line: number; col: number; cond: Expr; then: Stmt[]; else: Stmt[] | null }

// giveStmt → "give" ID ";"
export interface GiveStmt { kind: "Give"; line: number; col: number; item: Token }

// takeStmt → "take" ID ";"
export interface TakeStmt { kind: "Take"; line: number; col: number; item: Token }

// idStmt → ID ":" STRING ";"   (dialogue)
export interface DialogueStmt { kind: "Dialogue"; line: number; col: number; speaker: Token; text: string }

// idStmt → ID "=" expr ";"     (assignment)
export interface AssignStmt { kind: "Assign"; line: number; col: number; name: Token; value: Expr }

// Expressions. Parentheses do not get a node of their own.
export type Expr = NumberLit | StringLit | BoolLit | VarRef | HasExpr | RandomExpr | UnaryExpr | NotExpr | BinaryExpr;

// primary → NUMBER
export interface NumberLit { kind: "Number"; line: number; col: number; value: number }

// primary → STRING
export interface StringLit { kind: "String"; line: number; col: number; value: string }

// primary → "true" | "false"
export interface BoolLit { kind: "Bool"; line: number; col: number; value: boolean }

// primary → ID
export interface VarRef { kind: "Var"; line: number; col: number; name: Token }

// primary → "has" ID
export interface HasExpr { kind: "Has"; line: number; col: number; item: Token }

// primary → "random" "(" intLit "," intLit ")"    intLit → "-"? NUMBER
export interface RandomExpr { kind: "Random"; line: number; col: number; low: number; high: number }

// unary → "-" unary
export interface UnaryExpr { kind: "Unary"; line: number; col: number; op: Token; operand: Expr }

// notExpr → "not" notExpr
export interface NotExpr { kind: "Not"; line: number; col: number; op: Token; operand: Expr }

// or / and / relop / + - / * /  — all binary operators share one node shape.
export interface BinaryExpr { kind: "Binary"; line: number; col: number; op: Token; left: Expr; right: Expr }
