# StoryScript compiler

StoryScript is a small language for writing choose-your-own-adventure stories. A program is a set of **scenes** joined by **choices**; it can keep variables, carry an inventory of items and have characters who speak. This project is a complete compiler and runner for it, built for our Compiler Construction lab:

**Source → Lexer (tokens) → Parser (AST) → Semantic analyzer (symbol table, scene graph, errors and warnings) → Interpreter (plays the story).**

The language is defined in [SPEC.md](SPEC.md) (tokens, grammar, 17 semantic rules, error codes, decisions D1–D15). Decisions we made where the spec was silent are listed in [PROGRESS.md](PROGRESS.md) (G1–G32).

## Run it

Requires Node 22.12 or newer (`.nvmrc` says 22).

```
npm install
npm run dev
```

Then open the address Vite prints (usually http://localhost:5173).

**Offline (no internet, no server):** run `npm run build` once, then double-click `dist/index.html`. Everything, including Mermaid for the scene graph, is inside that one file.

## Test it

```
npm test            # 148 tests: unit tests for every phase + all 54 example files
npm run typecheck   # TypeScript check, no output means no errors
npm run cases       # regenerates docs/TEST_CASES.md from real compiler output
```

## Using the app

1. Pick a file from **Example** (grouped into Learn StoryScript, Valid, Boundary, Invalid – Lexical / Syntax / Semantic / Runtime) or type your own story. New to the language? Start with **Learn 1: Hello World** and work down to Learn 8: each is a few lines showing one feature.
2. Press **Compile** (Ctrl+Enter). The phase strip shows how far compilation got, e.g. `Lexer ✓ → Parser ✗ 3 errors → Semantic – skipped → Interpreter – skipped`.
3. Read the tabs: **Tokens**, **AST**, **Symbol Table**, **Scene Graph**, **Problems (n)**. Clicking a row in Tokens, AST or Problems selects that place in the editor; problems are also underlined in the editor with a marker in the gutter.
4. Press **Run** (only enabled when there are no errors) and play in the **Play** tab with the buttons or keys 1–9.
5. **Reset** reloads the selected example (it asks first if you edited it). Your text is autosaved in the browser.

## Folder layout

```
SPEC.md              language specification (source of truth)
PROGRESS.md          milestones, decisions G1–G32, known limitations
src/shared/          types.ts (Token, Diagnostic), diagnostics.ts (helpers, caret line, similar-name hint)
src/lexer/           lexer.ts — phase 1, hand-written scanner (L01–L03)
src/parser/          ast.ts (node types), cursor.ts (token cursor + error recovery),
                     expressions.ts (expression rules), parser.ts (program/statement rules) — phase 2 (P01–P08)
src/semantic/        analyzer.ts (passes, statement rules), symbols.ts (symbol table, lookups),
                     typeCheck.ts (expression types), sceneGraph.ts (edges, BFS) — phase 3 (E01–E13, W14–W17)
src/interpreter/     interpreter.ts — phase 4, runs the story (R01–R03)
src/compile.ts       runs the phases in order with the D13 gating, returns CompileResult
src/examples.ts      loads examples/ for the dropdown and the tests
src/ui/              main.ts, editor.ts, highlight.ts (colours only, not the lexer), views.ts,
                     graph.ts, play.ts, status.ts, style.css — the browser interface
examples/            54 .story files with expectation headers (learn, valid, boundary, invalid/*)
tests/               examples.test.ts (runs every example), runExample.ts (shared harness)
scripts/cases.ts     generator for docs/TEST_CASES.md
docs/                TEST_CASES.md, TEAM.md, screenshots/
```

Each phase folder has its own `*.test.ts` and no DOM code, so every phase can be tested and demonstrated on its own in Node.

## 5-minute demo script

Use only the Example dropdown — these are the same files the tests run.

1. **Valid story through every tab (2 min).** Select *Valid: The Lost Key (SPEC sample)*. Compile (Ctrl+Enter). Show Tokens (click a row → editor jumps there), AST (Collapse all / Expand all), Symbol Table (gold used on lines 22, 29, 40), Scene Graph (start, endings, edge labels). Problems shows 0. Press Run, choose 2 then 1 → *THE END (win)* with gold 10 and Rusty Key in the side panel.
2. **Two boundary cases (1 min).**
   - *Boundary: 100 nested brackets (the limit)* → compiles; then *Invalid: 101 nested brackets* → P07.
   - *Boundary: start names an ending* → a valid one-scene story; Run goes straight to *THE END (neutral)*.
3. **One invalid case per phase (1.5 min).**
   - Lexical: *Invalid: unterminated string* → L02 at the opening quote **and** L01 on the next line (the lexer keeps going).
   - Syntax: *Invalid: three syntax errors in three scenes, one run* → P01, P02, P05 in one compile.
   - Semantic: *Invalid: goto to undefined scene* → E02; then *Invalid: one undefined variable used twice* → exactly one E04 with the hint "similar name: `gold`".
   - Runtime: *Runtime: goto loop with no player choice* → Run, choose 1 → R02 banner with the line; *Show line* jumps to the goto.
4. **Tests (0.5 min).** In a terminal: `npm test` → 148 passed; open `docs/TEST_CASES.md` → 54 of 54 pass.

## Team

Who owns which phase, and a one-page "My part" sheet per role for the viva: [docs/TEAM.md](docs/TEAM.md).
