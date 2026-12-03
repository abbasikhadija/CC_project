// Semantic phase — scene graph.
// In: the scenes of the Program AST, the edges the analyzer collected and
// the start scene. Out: a graph with one node per scene/ending and one edge
// per choice and goto (D12), with reachability found by BFS from start, plus
// the W14 (unreachable scene) and W15 (no ending reachable) warnings.

import type { Diagnostic, Token } from "../shared/types";
import { makeDiagnostic } from "../shared/diagnostics";
import type { EndType, SceneDef } from "../parser/ast";

// One scene or ending. id is a safe Mermaid id: s0, s1, ...
export interface GraphNode {
  id: string;
  name: string;
  kind: "scene" | "ending";
  endType?: EndType;
  isStart: boolean;
  reachable: boolean; // stays true for every node when BFS was skipped
}

// One choice or goto. label is the choice text, or "goto".
export interface GraphEdge {
  from: string;
  to: string;
  label: string;
  line: number;
}

export interface SceneGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  bfsRan: boolean; // false when E01 fired (D12)
}

// An edge as the analyzer collects it, by scene name.
export interface NamedEdge {
  from: string;
  to: string;
  label: string;
  line: number;
}

// Build the graph. Duplicate scene names (E03) keep the first scene.
export function buildGraph(scenes: SceneDef[], namedEdges: NamedEdge[], start: Token, startIsValid: boolean): SceneGraph {
  const idOf = new Map<string, string>();
  const nodes: GraphNode[] = [];
  for (const scene of scenes) {
    if (idOf.has(scene.name.lexeme)) continue;
    const node: GraphNode = {
      id: `s${nodes.length}`,
      name: scene.name.lexeme,
      kind: scene.kind === "Ending" ? "ending" : "scene",
      isStart: scene.name.lexeme === start.lexeme,
      reachable: true,
    };
    if (scene.endType) node.endType = scene.endType;
    idOf.set(node.name, node.id);
    nodes.push(node);
  }
  const edges: GraphEdge[] = [];
  for (const e of namedEdges) {
    const from = idOf.get(e.from);
    const to = idOf.get(e.to);
    if (from && to) edges.push({ from, to, label: e.label, line: e.line });
  }
  const graph: SceneGraph = { nodes, edges, bfsRan: false };
  // D12: skip the BFS when the start scene is undefined (E01).
  if (startIsValid) markReachable(graph, idOf.get(start.lexeme) as string);
  return graph;
}

// Breadth-first search from the start node: every node that a chain of
// edges leads to is reachable; all others get reachable = false.
function markReachable(graph: SceneGraph, startId: string): void {
  const seen = new Set<string>([startId]);
  const queue: string[] = [startId];
  while (queue.length > 0) {
    const current = queue.shift() as string;
    for (const edge of graph.edges) {
      if (edge.from === current && !seen.has(edge.to)) {
        seen.add(edge.to);
        queue.push(edge.to);
      }
    }
  }
  for (const node of graph.nodes) node.reachable = seen.has(node.id);
  graph.bfsRan = true;
}

// Rules 14 and 15: warn about unreachable scenes and about a story where no
// ending can be reached. Nothing is reported when BFS was skipped.
export function reachabilityWarnings(graph: SceneGraph, scenes: SceneDef[], start: Token): Diagnostic[] {
  if (!graph.bfsRan) return [];
  const warnings: Diagnostic[] = [];
  for (const node of graph.nodes) {
    if (node.reachable) continue;
    const scene = scenes.find((s) => s.name.lexeme === node.name) as SceneDef;
    // rule 14
    warnings.push(makeDiagnostic("semantic", "warning", "W14", `${node.kind} \`${node.name}\` can never be reached from the start scene \`${start.lexeme}\``,
      scene.name, "add a choice or goto that leads here, or remove it"));
  }
  // rule 15
  if (!graph.nodes.some((n) => n.kind === "ending" && n.reachable)) {
    warnings.push(makeDiagnostic("semantic", "warning", "W15", `no ending can be reached from \`${start.lexeme}\`, so the story never finishes`,
      start, "add an `ending` and a choice or goto that leads to it"));
  }
  return warnings;
}
