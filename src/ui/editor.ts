// UI — source editor (not a compiler phase).
// In: a container element and starting text. Out: a small wrapper around a
// CodeMirror 6 editor with line numbers and StoryScript colouring.
// Lint markers and "select this span" are added in milestone M3.

import { EditorView, basicSetup } from "codemirror";
import { lintGutter, setDiagnostics } from "@codemirror/lint";
import type { Diagnostic } from "../shared/types";
import { storyScriptHighlight } from "./highlight";

export interface Editor {
  getText(): string;
  setText(text: string): void;
  select(line: number, col: number, length: number): void;
  showProblems(list: Diagnostic[]): void;
}

// Told about every edit and cursor move (for autosave and the status bar).
export type OnUpdate = (docChanged: boolean, line: number, col: number) => void;

// Create the editor inside a container and return simple helpers.
// lintGutter() draws a marker next to each line that has a problem.
export function createEditor(parent: HTMLElement, text: string, onUpdate: OnUpdate): Editor {
  // Report the cursor position (1-based) after each change or selection move.
  const listener = EditorView.updateListener.of((update) => {
    if (!update.docChanged && !update.selectionSet) return;
    const head = update.state.selection.main.head;
    const line = update.state.doc.lineAt(head);
    onUpdate(update.docChanged, line.number, head - line.from + 1);
  });
  const view = new EditorView({ doc: text, extensions: [basicSetup, storyScriptHighlight, lintGutter(), listener], parent });

  // Turn a 1-based line and col into a document offset, kept inside the text.
  function offsetOf(line: number, col: number): number {
    const doc = view.state.doc;
    const safeLine = doc.line(Math.min(Math.max(line, 1), doc.lines));
    return Math.min(safeLine.from + col - 1, safeLine.to);
  }

  return {
    getText: () => view.state.doc.toString(),
    // Replace the whole document in one transaction.
    setText: (newText) => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: newText } }),
    // Select a span (from a clicked row), scroll to it and focus the editor.
    select: (line, col, length) => {
      const from = offsetOf(line, col);
      const to = Math.min(from + length, view.state.doc.length);
      view.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true });
      view.focus();
    },
    // Underline each diagnostic's span and put a marker in the gutter.
    // Called on Compile only, not on every keystroke.
    showProblems: (list) => {
      const marks = list.map((d) => {
        const from = offsetOf(d.line, d.col);
        return { from, to: Math.min(from + d.length, view.state.doc.length), severity: d.severity, message: `${d.code}: ${d.message}` };
      });
      view.dispatch(setDiagnostics(view.state, marks));
    },
  };
}
