// Example corpus loader (shared by the UI dropdown, the tests and npm run cases).
// In: every examples/**/*.story file, bundled at build time by Vite.
// Out: a list of examples with their header fields parsed.
//
// Header format (comment lines at the top of each file):
//   # title: Invalid: goto to undefined scene
//   # expect: E02@8          (OK, or one or more CODE@line)
//   # play: 2 1              (optional: 1-based choice numbers)
//   # result: win            (optional: ending type, or a runtime CODE@line)

// eager + ?raw puts each file's text straight into the bundle, so the build
// stays one offline file and no file is fetched at runtime.
const files = import.meta.glob("../examples/**/*.story", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

export interface ExpectedCode {
  code: string;
  line: number;
}

export interface Example {
  path: string; // e.g. "invalid/semantic/e02-goto-undefined-scene.story"
  category: string; // dropdown group, e.g. "Invalid – Semantic"
  title: string;
  expect: ExpectedCode[]; // empty list means "OK"
  play: number[];
  result?: string; // "win" | "lose" | "neutral" | "R01@16" ...
  source: string;
}

// Dropdown groups in display order, keyed by folder.
// "Learn StoryScript" comes first: tiny programs, one feature each.
export const CATEGORIES: { folder: string; label: string }[] = [
  { folder: "learn", label: "Learn StoryScript" },
  { folder: "valid", label: "Valid" },
  { folder: "boundary", label: "Boundary" },
  { folder: "invalid/lexical", label: "Invalid – Lexical" },
  { folder: "invalid/syntax", label: "Invalid – Syntax" },
  { folder: "invalid/semantic", label: "Invalid – Semantic" },
  { folder: "invalid/runtime", label: "Invalid – Runtime" },
];

// Turn "E02@8" into { code: "E02", line: 8 }.
export function parseCodeAt(text: string): ExpectedCode {
  const [code, line] = text.split("@");
  return { code, line: Number(line) };
}

// Read the "# key: value" lines at the top of a file into an Example.
function parseExample(path: string, source: string): Example {
  const folder = path.slice(0, path.lastIndexOf("/"));
  const category = CATEGORIES.find((c) => c.folder === folder)?.label ?? folder;
  const example: Example = { path, category, title: path, expect: [], play: [], source };
  for (const line of source.split(/\r?\n/)) {
    const match = /^#\s*(title|expect|play|result):\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim();
    if (key === "title") example.title = value;
    if (key === "expect" && value !== "OK") example.expect = value.split(/\s+/).map(parseCodeAt);
    if (key === "play" && value !== "") example.play = value.split(/\s+/).map(Number);
    if (key === "result") example.result = value;
  }
  return example;
}

// All examples, grouped in CATEGORIES order and sorted by file name inside a group.
export const EXAMPLES: Example[] = Object.keys(files)
  .map((key) => parseExample(key.replace("../examples/", ""), files[key]))
  .sort((a, b) => {
    const groupA = CATEGORIES.findIndex((c) => c.label === a.category);
    const groupB = CATEGORIES.findIndex((c) => c.label === b.category);
    return groupA - groupB || a.path.localeCompare(b.path);
  });
