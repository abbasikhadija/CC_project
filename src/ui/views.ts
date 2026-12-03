// UI — result views (not a compiler phase).
// In: parts of a CompileResult. Out: HTML tables and lists in the tab panels.
// Tokens, AST, Symbol Table and Problems tabs (the Scene Graph is in graph.ts).

import type { Diagnostic, Severity, Token } from "../shared/types";
import type * as AST from "../parser/ast";
import { caretLine } from "../shared/diagnostics";
import type { SymbolRow } from "../semantic/analyzer";

// Called when the user clicks a row: move the editor cursor to that span.
export type SelectSpan = (line: number, col: number, length: number) => void;

// Create an element with optional text and class (used by every view).
export function el(tag: string, text = "", className = ""): HTMLElement {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

// Show a grey "what to do next" message in an empty panel.
export function showMessage(panel: HTMLElement, message: string): void {
  panel.replaceChildren(el("p", message, "empty-state"));
}

// Build a table with a header row; returns the <tbody> for the caller to fill.
function makeTable(panel: HTMLElement, headings: string[]): HTMLElement {
  const table = el("table", "", "data-table");
  const headRow = el("tr");
  for (const heading of headings) headRow.appendChild(el("th", heading));
  table.appendChild(el("thead")).appendChild(headRow);
  const body = table.appendChild(el("tbody"));
  panel.replaceChildren(table);
  return body;
}

// Tokens tab: one row per token with #, Type, Lexeme, Line, Col.
// Clicking a row selects that token in the editor.
export function renderTokens(panel: HTMLElement, tokens: Token[], select: SelectSpan): void {
  const body = makeTable(panel, ["#", "Type", "Lexeme", "Line", "Col"]);
  tokens.forEach((token, index) => {
    const row = el("tr", "", "clickable");
    row.append(
      el("td", String(index + 1)),
      el("td", token.type),
      el("td", token.type === "EOF" ? "(end of file)" : token.lexeme, "mono"),
      el("td", String(token.line)),
      el("td", String(token.col)),
    );
    row.addEventListener("click", () => select(token.line, token.col, token.length));
    body.appendChild(row);
  });
}

// ---------- AST tab ----------

// Any node that can appear in the tree view.
type AnyNode = AST.Program | AST.Decl | AST.SceneDef | AST.Stmt | AST.Expr;

// A labelled group of children, e.g. the "then" branch of an if.
interface Group { label: string; items: AnyNode[] }

// The one-line label of a node (kind plus its key field) and its children.
function describeNode(node: AnyNode): { label: string; children: (AnyNode | Group)[] } {
  switch (node.kind) {
    case "Program":
      return { label: `Program "${node.title}" (start ${node.start.lexeme})`, children: [{ label: "declarations", items: node.decls }, { label: "scenes", items: node.scenes }] };
    case "VarDecl": return { label: `VarDecl ${node.name.lexeme}`, children: [node.init] };
    case "CharDecl": return { label: `CharDecl ${node.name.lexeme} "${node.display}"`, children: [] };
    case "ItemDecl": return { label: `ItemDecl ${node.name.lexeme} "${node.display}"`, children: [] };
    case "Scene": return { label: `Scene ${node.name.lexeme}`, children: node.body };
    case "Ending": return { label: `Ending ${node.name.lexeme} (${node.endType})`, children: node.body };
    case "Say": return { label: `Say "${node.text}"`, children: [] };
    case "Choice": return { label: `Choice "${node.text}" -> ${node.target.lexeme}`, children: node.guard ? [{ label: "when", items: [node.guard] }] : [] };
    case "Goto": return { label: `Goto ${node.target.lexeme}`, children: [] };
    case "If": {
      const children: (AnyNode | Group)[] = [{ label: "condition", items: [node.cond] }, { label: "then", items: node.then }];
      if (node.else) children.push({ label: "else", items: node.else });
      return { label: "If", children };
    }
    case "Give": return { label: `Give ${node.item.lexeme}`, children: [] };
    case "Take": return { label: `Take ${node.item.lexeme}`, children: [] };
    case "Dialogue": return { label: `Dialogue ${node.speaker.lexeme}: "${node.text}"`, children: [] };
    case "Assign": return { label: `Assign ${node.name.lexeme}`, children: [node.value] };
    case "Number": return { label: `Number ${node.value}`, children: [] };
    case "String": return { label: `String "${node.value}"`, children: [] };
    case "Bool": return { label: `Bool ${node.value}`, children: [] };
    case "Var": return { label: `Var ${node.name.lexeme}`, children: [] };
    case "Has": return { label: `Has ${node.item.lexeme}`, children: [] };
    case "Random": return { label: `Random(${node.low}, ${node.high})`, children: [] };
    case "Unary": return { label: "Unary -", children: [node.operand] };
    case "Not": return { label: "Not", children: [node.operand] };
    case "Binary": return { label: `Binary ${node.op.lexeme}`, children: [node.left, node.right] };
  }
}

// Build the HTML for one node: a <details> if it has children, else a plain line.
function astElement(node: AnyNode | Group, select: SelectSpan): HTMLElement {
  if (!("kind" in node)) { // a Group
    const details = el("details", "", "ast-node") as HTMLDetailsElement;
    details.open = true;
    details.appendChild(el("summary", `${node.label} (${node.items.length})`, "ast-group"));
    for (const item of node.items) details.appendChild(astElement(item, select));
    return details;
  }
  const { label, children } = describeNode(node);
  const text = `${label}  · line ${node.line}`;
  const line = el(children.length > 0 ? "summary" : "div", text, "clickable ast-leaf");
  line.addEventListener("click", () => select(node.line, node.col, 1));
  if (children.length === 0) return line;
  const details = el("details", "", "ast-node") as HTMLDetailsElement;
  details.open = true;
  details.appendChild(line);
  for (const child of children) details.appendChild(astElement(child, select));
  return details;
}

// AST tab: an Expand all / Collapse all bar and the nested tree.
export function renderAst(panel: HTMLElement, program: AST.Program, select: SelectSpan): void {
  const bar = el("div", "", "button-bar");
  const expand = el("button", "Expand all");
  const collapse = el("button", "Collapse all");
  bar.append(expand, collapse);
  const tree = astElement(program, select);
  // Open or close every <details> in the tree.
  const setAll = (open: boolean) => tree.querySelectorAll("details").forEach((d) => { d.open = open; });
  expand.addEventListener("click", () => setAll(true));
  collapse.addEventListener("click", () => setAll(false));
  panel.replaceChildren(bar, tree);
}

// ---------- Problems tab ----------

// Icon and word for each severity, so meaning never depends on colour alone.
const SEVERITY_LABEL: Record<Severity, string> = { error: "✖ error", warning: "⚠ warning", info: "ℹ info" };

// Problems tab: one row per diagnostic with severity, phase, code, Ln:Col,
// message, hint and the source line with ^^^ under the span.
export function renderProblems(panel: HTMLElement, diagnostics: Diagnostic[], source: string, select: SelectSpan): void {
  if (diagnostics.length === 0) {
    showMessage(panel, "✔ No problems found.");
    return;
  }
  panel.replaceChildren();
  for (const d of diagnostics) {
    const row = el("div", "", `problem clickable ${d.severity}`);
    const head = el("div", "", "problem-head");
    head.append(
      el("span", SEVERITY_LABEL[d.severity], `severity ${d.severity}`),
      el("span", d.phase, "badge"),
      el("strong", d.code),
      el("span", `Ln ${d.line}, Col ${d.col}`, "muted"),
      el("span", d.message),
    );
    row.appendChild(head);
    if (d.hint) row.appendChild(el("div", `hint: ${d.hint}`, "hint"));
    row.appendChild(el("pre", caretLine(source, d), "caret"));
    row.addEventListener("click", () => select(d.line, d.col, d.length));
    panel.appendChild(row);
  }
}

// ---------- Symbol Table tab ----------

// Symbol Table tab: Name, Kind, Type, Declared at, Used at (lines).
export function renderSymbols(panel: HTMLElement, rows: SymbolRow[], select: SelectSpan): void {
  if (rows.length === 0) {
    showMessage(panel, "No symbols declared.");
    return;
  }
  const body = makeTable(panel, ["Name", "Kind", "Type", "Declared at", "Used at (lines)"]);
  for (const row of rows) {
    const tr = el("tr", "", "clickable");
    tr.append(
      el("td", row.name, "mono"),
      el("td", row.kind),
      el("td", row.type),
      el("td", `line ${row.declaredLine}`),
      el("td", row.usedLines.length > 0 ? row.usedLines.join(", ") : "(never used)"),
    );
    tr.addEventListener("click", () => select(row.declaredLine, 1, 0));
    body.appendChild(tr);
  }
}
