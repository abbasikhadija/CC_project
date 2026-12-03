// UI — Scene Graph tab (not a compiler phase).
// In: the SceneGraph from the semantic analyzer. Out: a Mermaid flowchart
// and, under it, a plain text list of every edge.
// Mermaid is bundled (no CDN) so it works offline; securityLevel "strict"
// stops story text from injecting HTML or scripts into the page.

import mermaid from "mermaid";
import type { SceneGraph } from "../semantic/sceneGraph";
import { el } from "./views";

mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "neutral" });

let renderCount = 0; // every Mermaid render needs a fresh element id

// Make text safe inside a quoted Mermaid label: "#" starts Mermaid's entity
// codes, so it is escaped first, then quotes and angle brackets.
function escapeLabel(text: string): string {
  return text.replace(/#/g, "#35;").replace(/"/g, "#quot;").replace(/</g, "#lt;").replace(/>/g, "#gt;");
}

// Write the graph in Mermaid's flowchart language. Node ids are s0, s1, ...
// so scene names can never break the syntax. Endings use the rounded
// "stadium" shape; unreachable scenes get a dashed border.
export function toMermaid(graph: SceneGraph): string {
  const lines = ["flowchart TD"];
  for (const node of graph.nodes) {
    let text = node.name;
    if (node.isStart) text += " (start)";
    if (node.kind === "ending") text += ` — ending: ${node.endType}`;
    if (!node.reachable) text += " (unreachable)";
    const label = `"${escapeLabel(text)}"`;
    lines.push(node.kind === "ending" ? `  ${node.id}([${label}])` : `  ${node.id}[${label}]`);
  }
  for (const edge of graph.edges) {
    lines.push(`  ${edge.from} -->|"${escapeLabel(edge.label)}"| ${edge.to}`);
  }
  lines.push("  classDef unreachable stroke-dasharray: 6 4");
  const unreachable = graph.nodes.filter((n) => !n.reachable).map((n) => n.id);
  if (unreachable.length > 0) lines.push(`  class ${unreachable.join(",")} unreachable`);
  return lines.join("\n");
}

// Show the diagram and the edge list in the panel.
export async function renderGraph(panel: HTMLElement, graph: SceneGraph): Promise<void> {
  const diagram = el("div", "Drawing the scene graph…", "graph-diagram");
  const names = new Map(graph.nodes.map((n) => [n.id, n.name]));
  const list = el("ol", "", "edge-list");
  for (const edge of graph.edges) {
    const how = edge.label === "goto" ? "goto" : `choice "${edge.label}"`;
    list.appendChild(el("li", `${names.get(edge.from)} → ${names.get(edge.to)}  (${how}, line ${edge.line})`));
  }
  if (graph.edges.length === 0) list.appendChild(el("li", "(no edges)"));
  panel.replaceChildren(diagram, el("h4", "Edges"), list);
  try {
    renderCount++;
    const { svg } = await mermaid.render(`scene-graph-${renderCount}`, toMermaid(graph));
    diagram.innerHTML = svg;
  } catch {
    diagram.textContent = "The diagram could not be drawn; the edge list below is complete.";
  }
}
