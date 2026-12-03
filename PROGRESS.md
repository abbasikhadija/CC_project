# PROGRESS — StoryScript compiler

Read this first in any new session. SPEC.md is the language; MASTER_PROMPT.txt is the brief.

## Milestones

- [x] **M1 Scaffold and contracts** — Vite + TS project, exact dependencies, shared types, AST types, diagnostic helpers, 45 example files, examples test, page layout.
- [x] **M2 Lexer and Tokens tab** — hand-written lexer (`src/lexer/lexer.ts`), 20 unit tests, all 5 lexical examples pass, Compile button + Ctrl+Enter, Tokens table (click a row to select the token in the editor).
- [x] **M3 Parser, AST tab, Problems tab and editor markers** — recursive-descent parser in three files (`cursor.ts` helpers and recovery, `expressions.ts` expression rules, `parser.ts` program/statement rules), 28 unit tests, all 9 syntax examples + empty-file pass, AST tree with Expand/Collapse all, Problems rows with severity, phase, code, caret and hint, gutter markers and underlines on Compile, click-to-select.
- [x] **M4 Semantic analyzer, Symbol Table and Scene Graph tabs** — analyzer in four files (`analyzer.ts` passes and statement rules, `symbols.ts` table and lookups with hints, `typeCheck.ts` expression types, `sceneGraph.ts` edges, BFS, W14/W15), 28 unit tests (one per rule), all 18 semantic examples pass, SPEC sample gives 0 errors and 0 warnings, cascade example gives one error. Symbol Table tab, Mermaid Scene Graph with edge list, blocked states.
- [x] **M5 Interpreter and Play tab** — `src/interpreter/interpreter.ts` (goto chains in a loop, R01–R03), 17 unit tests including the three SPEC play-throughs, runtime examples give R01, R02 and R03, full `npm test` green (139 tests). Play tab with numbered buttons and keys 1–9, side panel (scene, variables, inventory, path), ending screen with Restart, runtime error banner with "Show line"; Run button enabled only when there are no errors.
- [x] **M6 Usability pass and offline build** — phase strip (`src/ui/status.ts`), status bar (counts, "Compiled: N scenes…", cursor Ln/Col, autosave state), blocked states, debounced autosave with restore, Reset and example switching ask before discarding edits, opens on the SPEC sample, narrow-window layout. `npm run build` → one `dist/index.html` (5.9 MB, mostly Mermaid); opened from file:// in headless Chrome it compiles the sample, draws the graph, plays to "THE END (win)" and shows R02, with no console errors. Screenshots in `docs/screenshots/`.
- [x] **M7 Documentation** — README.md (run, offline, tests, layout, 5-minute demo script), docs/TEAM.md (2- and 3-member ownership, shared items, cross-testing rule, one "My part" sheet per role), docs/TEST_CASES.md from `npm run cases` (45 of 45 pass), CLAUDE.md. Fresh-copy check (the 99 files git would commit, in an empty folder): `npm ci`, `npm test` (139 passed), `npm run build` and `npm run cases` all succeed.

## Setup notes

- Git: `CC_project` now has its own repository (`git init -b main`, remote `origin` = github.com/abbasikhadija/CC_project). Before this, git was picking up a repository in the home folder (`C:\Users\User`, remote Face54). Nothing has been committed; commits are made by the phase owners.
- Exact versions: vite 8.4.0, vitest 5.1.2, typescript 5.9.3 (5.x chosen over 7.0 for stability), vite-plugin-singlefile 2.3.4, codemirror 6.0.2, @codemirror/language 6.13.1, @codemirror/lint 6.9.8, mermaid 12.4.0. Node 22.14 on the dev PC.
- `npm run cases` runs `scripts/cases.ts` under Vitest (`vitest.cases.config.ts`). No `@types/node` was added: `scripts/` and `vitest.cases.config.ts` are outside the `tsconfig.json` include, so `npm run typecheck` does not check them (Vitest still runs them). The shared harness `tests/runExample.ts` is type-checked.
- `.claude/launch.json` only lets the Claude desktop app start the dev server; you can ignore it.

## Decisions (spec gaps, approved defaults)

- G1 Example header expects `CODE@line` (`# expect: E02@8`, `OK` for none); `# result:` is an ending type or `R01@16`.
- G2 Columns count UTF-16 code units; tab = 1 column; `\r` is whitespace. A non-ASCII character outside a string is one L01 per code point.
- G3 EOF token sits just after the last character; messages call it "end of file".
- G4 `&&`/`||` give one L01 with a hint; lone `&`/`|` hint `and`/`or`. L02 emits no token; L03 emits a NUMBER token without a value.
- G5 P03 is reported at the token where `}` was missing (next `scene`/`ending` or EOF), naming the scene and the line of its `{`. Block loops stop at `scene`/`ending`.
- G6 P04 whenever a name is expected and a keyword is found; the parser reports it and carries on using the keyword as the name (no cascade).
- G7 P07 depth counts nested `if` blocks, `( )`, `not` and unary `-` together; limit 100. Reported once, then the parser skips to the end of that statement/scene.
- G8 On P06 the declaration is still parsed. Empty file gives only P01 (P08 at the same position is dropped by the dedup rule).
- G9 A name of the wrong kind counts as undefined for that kind (`start key;` → E01, `-> gold` → E02, `gold = key;` → E04).
- G10 E10 for `/ 0` only when the right side is the literal `0` (brackets allowed); anything else is R01 at runtime.
- G11 E13 reported at the `goto`, once per block.
- G12 W16 follows the spec literally: a choice inside an `if` counts as guarded.
- G13 W17 is static: a `goto` after a choice that may have been collected earlier in the same block (including in earlier `if` branches).
- G14 W15 is reported at the `start` name; W14 at each unreachable scene's name. E04 is reported once per undefined name (cascade rule).
- G15 Story lines accumulate across a goto chain; each line records its scene.
- G16 Choice indexes are 1-based. Guards are evaluated when the choice statement runs. R02 fires on the 1000th goto since the last player choice, at that `goto`. R03 is reported at the scene name. Bad `choose()` calls throw a plain Error.
- G17 Integers are JS numbers, `Math.trunc` division, no overflow check (known limitation).
- G18 TEST_CASES "Input (key line)" = source line of the first expected code; for OK files, the play sequence.
- G19 Mermaid's internal dynamic imports are inlined by vite-plugin-singlefile; to be verified from file:// in M6.
- G21 (M3) P02 only when the next token is on a later line (or is `}`/EOF); a wrong token on the same line, e.g. `say "x" y;`, is P01. This keeps one error per statement.
- G22 (M3) Recovery: after an error, a statement keyword counts as a restart point only on a later line than the error, and an error *at* `}`, `scene` or `ending` does not skip that token (otherwise the scene's closing brace would be lost). Errors in a header, declaration or scene header skip to the next `var/character/item/scene/ending`.
- G23 (M3) An `else if` chain does not add nesting depth (only the condition and then-block of each `if` count), so a long else-if chain is not P07.
- G24 (M3) The parser returns no AST when there is any syntax error; the AST tab then says "Fix N syntax errors to see the AST".
- G25 (M4) Message positions: E07 at the variable name, E08 at the first token of the condition, E09 at the operator, E10 at `random` or at the `/`, E11/E13/W17 at the `choice`/`goto` keyword, E12/W16 at the scene name.
- G26 (M4) Only E04 is reported once per name (the cascade rule); E02/E05/E06 are reported at every use, since each use is its own statement.
- G27 (M4) In the graph, a duplicated scene name (E03) keeps the first scene; edges to undefined targets (E02) are left out. An ending that wrongly contains a choice (E11) still gets its edge, so the diagram shows the mistake.
- G28 (M5) `and` / `or` stop early: when the left side decides the answer the right side is not evaluated (so `false and 1 / zero == 1` is not R01). The spec does not say; this is the usual rule.
- G29 (M5) A successful `give`/`take` adds no text; only the D6 no-op cases add a muted note ("(already carrying …)", "(not carrying …)"). The side panel shows the inventory.
- G30 (M5) Run compiles the current editor text again before playing, so it never plays an old version. The path panel shows the last 12 scenes after "…" (an R02 path is 1000 scenes long).
- G31 (M6) Switching examples in the dropdown also asks before discarding edits (same check as Reset), so work is never lost by accident.
- G32 (M6) Autosave keeps one text (the last one edited) plus which example was selected; on the first visit the SPEC sample opens.
- G20 localStorage access is wrapped in try/catch (some browsers block it on file://).
- Tests use `random = () => 0`, so `random(a, b)` gives `a`. Runtime formula: `a + floor(r * (b - a + 1))`.

## Known limitations

- Integer overflow is not detected (G17).
- `dist/index.html` is 5.9 MB because Mermaid is bundled for offline use; it still opens in a second or two.
- The Claude desktop browser pane cannot open file:// pages, so the offline check was done in headless Chrome; please also double-click `dist/index.html` on the lab PC once before the demo.

## Temporary (to be replaced)

- Nothing temporary is left.

## Next step

All milestones are done. Before the demo:
1. Fill in the name slots in docs/TEAM.md and pick the 2- or 3-member split.
2. Each owner reads their "My part" sheet, runs `npx vitest run src/<phase>`, and commits their phase from their own branch.
3. Each member adds a few tests for another member's phase (cross-testing rule).
4. On the lab PC: `npm ci`, `npm test`, `npm run build`, then double-click `dist/index.html` once.
5. Rehearse the 5-minute demo script in README.md.
