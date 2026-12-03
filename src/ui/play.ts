// UI — Play tab (not a compiler phase).
// In: a Program AST that compiled without errors. Out: the running story on
// screen: scene text and dialogue, numbered choice buttons (keys 1–9 also
// work), a side panel with scene, variables, inventory and path, an ending
// screen, and runtime errors as a banner. Restart plays again from start.

import type { Program } from "../parser/ast";
import { createStory, type Story, type View } from "../interpreter/interpreter";
import { el, type SelectSpan } from "./views";

// How many scenes of the path to show before shortening it with "…".
const PATH_SHOWN = 12;

export interface Player {
  start(ast: Program): void;
}

// Create the player for one panel. It keeps the current story and View.
// onChange is told about every new View (the phase strip shows the story state).
export function createPlayer(panel: HTMLElement, select: SelectSpan, onChange: (view: View) => void): Player {
  let story: Story | null = null;
  let view: View | null = null;

  // Pick a choice by its number and redraw.
  function choose(index: number): void {
    if (!story || !view || view.ending || view.error) return;
    if (!view.choices.some((c) => c.index === index)) return;
    view = story.choose(index);
    render();
  }

  // Start again from the start scene.
  function restart(): void {
    if (!story) return;
    view = story.start();
    render();
  }

  // Draw the whole tab from the current View.
  function render(): void {
    if (!view) return;
    onChange(view);
    const main = el("div", "", "play-main");
    if (view.error) main.appendChild(errorBanner(view));

    let lastScene = "";
    for (const line of view.lines) {
      if (line.scene !== lastScene) {
        main.appendChild(el("div", `— ${line.scene} —`, "scene-title"));
        lastScene = line.scene;
      }
      if (line.kind === "dialogue") {
        const p = el("p", "", "dialogue");
        p.append(el("strong", `${line.speaker}: `), document.createTextNode(line.text));
        main.appendChild(p);
      } else {
        main.appendChild(el("p", line.text, line.kind === "note" ? "note" : "say"));
      }
    }

    if (view.ending) {
      const end = el("div", "", `ending-screen ${view.ending}`);
      end.appendChild(el("div", `THE END (${view.ending})`, "ending-title"));
      end.appendChild(button("Restart", restart));
      main.appendChild(end);
    } else if (!view.error) {
      const list = el("div", "", "choices");
      for (const choice of view.choices) {
        list.appendChild(button(`${choice.index}. ${choice.text}`, () => choose(choice.index)));
      }
      main.append(list, el("p", "Tip: press 1–9 to choose.", "muted small"));
    }
    panel.replaceChildren(el("div", "", "play"));
    (panel.firstChild as HTMLElement).append(main, sidePanel(view));
  }

  // The red runtime-error box with its line, message, hint and buttons.
  function errorBanner(v: View): HTMLElement {
    const d = v.error!;
    const box = el("div", "", "runtime-error");
    box.appendChild(el("div", `✖ Runtime error ${d.code} at line ${d.line}, col ${d.col}: ${d.message}`, "error-title"));
    if (d.hint) box.appendChild(el("div", `hint: ${d.hint}`, "hint"));
    const actions = el("div", "", "button-bar");
    actions.append(button("Show line", () => select(d.line, d.col, d.length)), button("Restart", restart));
    box.appendChild(actions);
    return box;
  }

  // Keys 1–9 choose, unless the user is typing in the editor or Play is hidden.
  window.addEventListener("keydown", (event) => {
    if (panel.hidden || event.ctrlKey || event.altKey || event.metaKey) return;
    if ((event.target as HTMLElement).closest(".cm-editor")) return;
    if (event.key >= "1" && event.key <= "9") choose(Number(event.key));
  });

  return {
    // Create a fresh story from the AST and show its first scene.
    start(ast: Program): void {
      story = createStory(ast);
      restart();
    },
  };
}

// A button with a click handler.
function button(text: string, onClick: () => void): HTMLElement {
  const b = el("button", text);
  b.addEventListener("click", onClick);
  return b;
}

// The side panel: current scene, variables, inventory and path taken.
function sidePanel(v: View): HTMLElement {
  const side = el("aside", "", "play-side");
  side.append(el("h4", "Scene"), el("div", v.scene, "mono"));

  side.appendChild(el("h4", "Variables"));
  const names = Object.keys(v.variables);
  if (names.length === 0) side.appendChild(el("div", "(none)", "muted"));
  for (const name of names) side.appendChild(el("div", `${name} = ${JSON.stringify(v.variables[name])}`, "mono"));

  side.appendChild(el("h4", "Inventory"));
  if (v.inventory.length === 0) side.appendChild(el("div", "(empty)", "muted"));
  for (const item of v.inventory) side.appendChild(el("div", `• ${item.name}`));

  side.appendChild(el("h4", `Path (${v.path.length} scenes)`));
  const shown = v.path.length > PATH_SHOWN ? ["…", ...v.path.slice(-PATH_SHOWN)] : v.path;
  side.appendChild(el("div", shown.join(" → "), "mono path"));
  return side;
}
