// UI entry point (not a compiler phase).
// In: the page in index.html and the bundled examples. Out: the working app —
// Examples dropdown, editor, Compile (button and Ctrl+Enter), Run, Reset,
// the result tabs, the phase strip, the status bar and autosave.
// The UI reads only CompileResult (from compile.ts) and View (from the interpreter).

import "./style.css";
import { CATEGORIES, EXAMPLES } from "../examples";
import { compile, type CompileResult } from "../compile";
import type { Phase } from "../shared/types";
import type { View } from "../interpreter/interpreter";
import { createEditor } from "./editor";
import { renderAst, renderProblems, renderSymbols, renderTokens, showMessage } from "./views";
import { renderGraph } from "./graph";
import { createPlayer } from "./play";
import { compileSummary, renderPhaseStrip } from "./status";

// localStorage keys for autosave.
const SAVED_TEXT = "storyscript.source";
const SAVED_EXAMPLE = "storyscript.example";
const SAMPLE_PATH = "valid/lost-key.story"; // opened on the very first visit

// Look up an element by id; the ids are fixed in index.html.
function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

// Find a tab panel by its name (tokens, ast, symbols, graph, problems, play).
function panel(name: string): HTMLElement {
  return document.querySelector<HTMLElement>(`.tab-panel[data-panel="${name}"]`) as HTMLElement;
}

const select = byId<HTMLSelectElement>("examples");
const runButton = byId<HTMLButtonElement>("run");
const statusLeft = byId("status-left");
const statusRight = byId("status-right");
const editor = createEditor(byId("editor"), "", onEditorUpdate);
const player = createPlayer(panel("play"), editor.select, onPlay);

let lastResult: CompileResult | null = null;
let cursorText = "Ln 1, Col 1";
let saveText = "Autosave: on";
let saveTimer = 0;

// ---------- examples, Reset and autosave ----------

// Fill the Examples dropdown with one optgroup per category.
function fillExamples(): void {
  for (const category of CATEGORIES) {
    const group = document.createElement("optgroup");
    group.label = category.label;
    EXAMPLES.forEach((example, index) => {
      if (example.category !== category.label) return;
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = example.title;
      group.appendChild(option);
    });
    select.appendChild(group);
  }
}

// True when the editor text differs from the selected example's file.
function hasUnsavedEdits(): boolean {
  const example = EXAMPLES[Number(select.value)];
  return example !== undefined && editor.getText() !== example.source;
}

// Put the selected example's text into the editor and clear old results.
function loadSelectedExample(): void {
  const example = EXAMPLES[Number(select.value)];
  if (!example) return;
  editor.setText(example.source);
  editor.showProblems([]);
  lastResult = null;
  showEmptyStates();
}

// Reset (and switching examples): reload the example, asking first if the
// user has edited it, so work is never thrown away by accident.
function confirmAndLoad(previousValue: string): void {
  const chosen = select.value;
  select.value = previousValue;
  if (hasUnsavedEdits() && !window.confirm("Discard your edits and load the example?")) return;
  select.value = chosen;
  loadSelectedExample();
}

// Write a value to localStorage; some browsers block it (e.g. on file://),
// so failure just turns autosave off instead of breaking the page.
function store(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

// Read a value from localStorage, or null if it is missing or blocked.
function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// Called by the editor on every change and cursor move.
function onEditorUpdate(docChanged: boolean, line: number, col: number): void {
  cursorText = `Ln ${line}, Col ${col}`;
  if (docChanged) {
    // Debounced autosave: wait until typing pauses for half a second.
    saveText = "Autosave: saving…";
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      // The example is saved by its file path, not its list position, so
      // adding new example files never makes the page reopen the wrong one.
      const example = EXAMPLES[Number(select.value)];
      const ok = store(SAVED_TEXT, editor.getText()) && store(SAVED_EXAMPLE, example ? example.path : SAMPLE_PATH);
      saveText = ok ? "Autosave: saved" : "Autosave: off (browser storage blocked)";
      updateStatus();
    }, 500);
  }
  updateStatus();
}

// On start-up: restore the last text if there is one, else open the SPEC sample.
function restoreOrOpenSample(): void {
  const savedText = load(SAVED_TEXT);
  const savedIndex = EXAMPLES.findIndex((e) => e.path === load(SAVED_EXAMPLE));
  const sampleIndex = EXAMPLES.findIndex((e) => e.path === SAMPLE_PATH);
  select.value = String(savedIndex >= 0 ? savedIndex : sampleIndex);
  if (savedText !== null) {
    editor.setText(savedText);
    saveText = "Autosave: restored your last text";
  } else {
    loadSelectedExample();
  }
}

// ---------- compile, run and the result tabs ----------

// Before a compile every tab says what to do next.
function showEmptyStates(): void {
  document.querySelectorAll<HTMLElement>(".tab-panel").forEach((p) => {
    showMessage(p, `Press Compile (Ctrl+Enter) to see the ${p.dataset.panel} output.`);
  });
  byId("phase-strip").textContent = "Lexer → Parser → Semantic → Interpreter (press Compile)";
  runButton.disabled = true;
  runButton.title = "Press Compile (Ctrl+Enter) first.";
  setProblemCount(0);
  updateStatus();
}

// Count the errors one phase produced.
function errorCount(result: CompileResult, phase: Phase): number {
  return result.diagnostics.filter((d) => d.phase === phase && d.severity === "error").length;
}

// The first phase with errors, as "2 syntax errors", or null.
function firstFailure(result: CompileResult, phases: Phase[]): string | null {
  for (const phase of phases) {
    const n = errorCount(result, phase);
    if (n > 0) return `${n} ${phase} error${n === 1 ? "" : "s"}`;
  }
  return null;
}

// Blocked-state text for a tab, e.g. "Fix 2 syntax errors to see the AST."
function blockedMessage(result: CompileResult, what: string): string {
  const failure = firstFailure(result, ["lexical", "syntax"]);
  return failure ? `Fix ${failure} to see ${what}.` : `No ${what}.`;
}

// Why Run is disabled, e.g. "Run is disabled: fix 1 semantic error."
function runBlockedMessage(result: CompileResult): string {
  const failure = firstFailure(result, ["lexical", "syntax", "semantic"]);
  return failure ? `Run is disabled: fix ${failure}.` : "Press Compile (Ctrl+Enter) first.";
}

// Show the number of problems on the Problems tab button.
function setProblemCount(n: number): void {
  const tab = document.querySelector<HTMLButtonElement>('.tabs button[data-tab="problems"]');
  if (tab) tab.textContent = `Problems (${n})`;
}

// Compile the editor text and show the results in every tab.
function runCompile(): CompileResult {
  const source = editor.getText();
  const result = compile(source);
  lastResult = result;
  renderTokens(panel("tokens"), result.tokens, editor.select);
  if (result.ast) renderAst(panel("ast"), result.ast, editor.select);
  else showMessage(panel("ast"), blockedMessage(result, "the AST"));
  if (result.graph) {
    renderSymbols(panel("symbols"), result.symbols, editor.select);
    void renderGraph(panel("graph"), result.graph);
  } else {
    showMessage(panel("symbols"), blockedMessage(result, "the symbol table"));
    showMessage(panel("graph"), blockedMessage(result, "the scene graph"));
  }
  renderProblems(panel("problems"), result.diagnostics, source, editor.select);
  editor.showProblems(result.diagnostics);
  setProblemCount(result.diagnostics.length);

  // Run is allowed only when no phase found an error (D13); warnings are fine.
  runButton.disabled = !result.canRun;
  runButton.title = result.canRun ? "Play the story" : runBlockedMessage(result);
  showMessage(panel("play"), result.canRun ? "Press Run to play the story." : runBlockedMessage(result));
  renderPhaseStrip(byId("phase-strip"), result, null);
  updateStatus();
  return result;
}

// Run: compile the current text again and, if it has no errors, play it.
function runStory(): void {
  const result = runCompile();
  if (result.canRun && result.ast) player.start(result.ast);
  showTab("play");
}

// Called by the player after every step, to keep the phase strip current.
function onPlay(view: View): void {
  if (lastResult) renderPhaseStrip(byId("phase-strip"), lastResult, view);
}

// Show one tab panel and mark its button active.
function showTab(name: string): void {
  document.querySelectorAll<HTMLButtonElement>(".tabs button").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === name);
  });
  document.querySelectorAll<HTMLElement>(".tab-panel").forEach((p) => {
    p.hidden = p.dataset.panel !== name;
  });
}

// Redraw the status bar: compile summary on the left, cursor and autosave on the right.
function updateStatus(): void {
  statusLeft.textContent = lastResult ? compileSummary(lastResult) : "Not compiled yet — press Compile (Ctrl+Enter)";
  statusRight.textContent = `${cursorText}   ·   ${saveText}`;
}

// ---------- start-up ----------

fillExamples();
restoreOrOpenSample();
showEmptyStates();
let previousExample = select.value;
select.addEventListener("focus", () => { previousExample = select.value; });
select.addEventListener("change", () => { confirmAndLoad(previousExample); previousExample = select.value; });
byId("reset").addEventListener("click", () => confirmAndLoad(select.value));
byId("compile").addEventListener("click", runCompile);
runButton.addEventListener("click", runStory);
// Ctrl+Enter compiles. Listening in the capture phase runs this before the
// editor, which would otherwise insert a blank line.
window.addEventListener("keydown", (event) => {
  if (event.ctrlKey && event.key === "Enter") {
    event.preventDefault();
    event.stopPropagation();
    runCompile();
  }
}, true);
document.querySelectorAll<HTMLButtonElement>(".tabs button").forEach((button) => {
  button.addEventListener("click", () => showTab(button.dataset.tab ?? "tokens"));
});
