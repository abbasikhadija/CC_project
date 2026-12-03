# Team and division of work

Each phase lives in its own folder, so one member can own it, explain every line and demonstrate it alone (`npx vitest run src/<phase>`). Fill in the name slots.

## Ownership — 2 members

| Member | Name | Owns |
|---|---|---|
| A | ________________ | Lexer (`src/lexer/`), Parser (`src/parser/`), Tokens tab and AST tab (`renderTokens`, `renderAst` in `src/ui/views.ts`) |
| B | ________________ | Semantic analyzer and scene graph (`src/semantic/`), Interpreter (`src/interpreter/`), Symbol Table, Scene Graph and Play tabs (`renderSymbols` in `views.ts`, `graph.ts`, `play.ts`) |

With 2 members, the UI shell (`main.ts`, `editor.ts`, `status.ts`, Problems tab) and the test harness are shared: A explains the editor and Problems tab (syntax errors are A's), B explains the phase strip, Run and autosave.

## Ownership — 3 members

| Member | Name | Owns |
|---|---|---|
| A | ________________ | Lexer and parser: `src/lexer/`, `src/parser/`, Tokens and AST tabs |
| B | ________________ | Semantic analyzer and scene graph: `src/semantic/`, Symbol Table and Scene Graph tabs |
| C | ________________ | Interpreter, UI shell and test harness: `src/interpreter/`, `src/compile.ts`, `src/ui/main.ts`, `editor.ts`, `play.ts`, `status.ts`, Problems tab, `tests/`, `scripts/cases.ts` |

## Shared by everyone

- **Contracts** — `src/shared/types.ts` (Token, Diagnostic), `src/parser/ast.ts` (AST nodes), `CompileResult` in `src/compile.ts`, `View` in `src/interpreter/interpreter.ts`. Phases talk only through these, so a change to one needs all owners to agree.
- **Examples** — `examples/` (54 files, including the 8 "Learn StoryScript" programs). Each member keeps the files for their own phase's error codes correct.
- **Decisions** — SPEC.md D1–D15 and PROGRESS.md G1–G32. Every member should be able to say which ones touch their phase.

**Cross-testing rule:** each member writes tests for *another* member's phase (A tests the semantic analyzer, B tests the interpreter or parser, C tests the lexer). Finding a bug in someone else's phase is the best way to understand it, and it shows in the commit history.

---

## My part — Role A: Lexer and Parser

**Purpose.** Turn the raw text into tokens, then check that the tokens follow the grammar and build the AST. Report every lexical and syntax error in one run.

**Input → output.**
- Lexer: `string` → `{ tokens: Token[], diagnostics }` (always ends with EOF).
- Parser: `Token[]` → `{ ast: Program | null, diagnostics }` (AST is null if there is any syntax error).

**Key functions.**
- `src/lexer/lexer.ts`: `lex`, `Lexer.run`, `scanToken`, `scanString`, `scanNumber`, `scanWord`, `scanOperator`, `unexpectedCharacter`.
- `src/parser/cursor.ts`: `peek`, `advance`, `check`, `match`, `expect`, `report`, `synchronize`, `skipToNextTopLevel`.
- `src/parser/expressions.ts`: `parseExpr` → `parseAndExpr` → `parseNotExpr` → `parseRelExpr` → `parseAddExpr` → `parseMulExpr` → `parseUnary` → `parsePrimary`, plus `expectName` and `enter`/`leave` (nesting depth).
- `src/parser/parser.ts`: one function per nonterminal: `parseProgram`, `parseHeader`, `parseVarDecl`, `parseCharDecl`, `parseItemDecl`, `parseSceneDef`, `parseBlock`, `parseStmt`, `parseSayStmt`, `parseChoiceStmt`, `parseGotoStmt`, `parseIfStmt`, `parseGiveStmt`, `parseTakeStmt`, `parseIdStmt`, `expectSemi`.

**Algorithm in five lines.**
1. The lexer reads one character, decides the token kind from it (digit, letter, quote, `#`, operator), and reads the longest possible token (maximal munch: `->`, `>=`, `scenery`).
2. It tracks the line and where the line starts, so `col = position − lineStart + 1`; on an error it records a Diagnostic, skips at least one character and carries on.
3. The parser is recursive descent: each grammar rule is a function; it looks at the next token to choose the alternative (the grammar is LL(1) thanks to `idStmt`/`idTail` left factoring).
4. Precedence comes from the chain of expression functions (lowest `or`, highest unary `-`); `( ... )*` loops replace left recursion.
5. On a syntax error it throws a ParseError, which the block loop catches, then `synchronize()` skips to a safe point (after `;`, before `}` or the next statement on a later line).

**One design decision and its alternative.** A missing `;` (P02) is reported but parsing goes on as if it were there, *only* when the next token is on a new line (G21). Alternative: always treat it as a hard error and synchronize — simpler, but `say "Hello"` + newline would also lose the next statement and could cause a second error.

**SPEC rules and codes.** Tokens table, the whole grammar, D1 (unary minus), D2 (reserved words), D3 (strings), D4 (numbers), D10 (declarations first). Codes L01, L02, L03, P01–P08.

**Example files that show it.** `invalid/lexical/*` (5 files), `invalid/syntax/*` (9 files, especially `three-errors.story` and `missing-brace-scene2-of-4.story`), `boundary/empty-file.story`, `boundary/last-line-comment.story`, `boundary/nesting-100.story`.

---

## My part — Role B: Semantic analyzer and scene graph

**Purpose.** Check the meaning of a syntactically correct program: every name is declared once and used correctly, every expression has the right type, and the story can flow from start to an ending.

**Input → output.** `Program` AST → `{ symbols: SymbolRow[], graph: SceneGraph, diagnostics }` (errors E01–E13, warnings W14–W17). Runs only when lexing and parsing had no errors (D13).

**Key functions.**
- `src/semantic/analyzer.ts`: `analyze` (the two passes), `checkScene` (rules 12, 16), `checkBlock` (walks statements, rules 11, 13, 17), `addEdge` (rule 2 + graph edge), `checkCondition` (rule 8).
- `src/semantic/symbols.ts`: `declare` (rule 3), `use` (lookups for rules 1, 2, 4, 5, 6 with "similar name" hints), `symbolRows`.
- `src/semantic/typeCheck.ts`: `typeOf`, `binaryType` (rules 9, 10, and the cascade rule).
- `src/semantic/sceneGraph.ts`: `buildGraph`, `markReachable` (BFS), `reachabilityWarnings` (rules 14, 15).
- UI: `renderSymbols` in `src/ui/views.ts`, `toMermaid` / `renderGraph` in `src/ui/graph.ts`.

**Algorithm in five lines.**
1. Pass 1 puts every variable, character, item, scene and ending into one table; a second declaration of any name is E03.
2. Pass 2a type-checks `var` initializers top to bottom, making each variable visible only after its own line (rule 4); its type is its initial value's type.
3. Pass 2b walks every scene body (both branches of every `if`), checking names, types and flow rules, and records an edge for every `choice` and `goto`.
4. `typeOf` returns `int`, `bool`, `string` or `error`; when an operand is `error` nothing more is reported, so one mistake gives one message.
5. A breadth-first search from `start` marks reachable scenes (W14 for the others, W15 if no ending is reached); it is skipped when E01 fired.

**One design decision and its alternative.** Types use a special `"error"` type that silences every check above it (cascade rule), and an undefined variable is reported once per name (G26). Alternative: report every failing check — easier to write, but `golt > 5 and golt < 9` would give four messages for one typo.

**SPEC rules and codes.** Semantic rules 1–17; D5 (literal `/ 0` is E10), D10, D11, D12. Codes E01–E13, W14–W17.

**Example files that show it.** `invalid/semantic/*` (18 files, one per code, plus `cascade-one-error.story`), `valid/lost-key.story` (0 errors, 0 warnings), `boundary/start-is-ending.story`.

---

## My part — Role C: Interpreter, UI shell and test harness

**Purpose.** Run a correct story for the player, catch the problems that can only appear at runtime, and give the whole compiler a clear interface and an automatic test harness.

**Input → output.**
- Interpreter: `Program` → `Story` with `start()` and `choose(n)`, each returning a `View` (scene, lines, choices, ending, error, variables, inventory, path).
- `compile.ts`: source text → `CompileResult` (tokens, AST, symbols, graph, sorted diagnostics, phase status, `canRun`).

**Key functions.**
- `src/interpreter/interpreter.ts`: `createStory`, `evaluate`, `evaluateBinary`, `runBlock`, `enterScene`, `view`, `safely`, `start`, `choose`.
- `src/compile.ts`: `compile` (D13 gating).
- `src/ui/main.ts`: `runCompile`, `runStory`, autosave (`onEditorUpdate`, `restoreOrOpenSample`), Reset (`confirmAndLoad`); `src/ui/play.ts`: `createPlayer`; `src/ui/status.ts`: `renderPhaseStrip`, `compileSummary`; `src/ui/editor.ts`: `createEditor`, `select`, `showProblems`; `renderProblems` in `views.ts`.
- Harness: `tests/runExample.ts` (`runExample`, `passes`), `tests/examples.test.ts`, `scripts/cases.ts`.

**Algorithm in five lines.**
1. `start()` resets the state, evaluates every `var` initializer in order, then enters the start scene.
2. Entering a scene runs its statements in order; a choice is collected if it has no guard or its guard is true; `give`/`take` treat the inventory as a set (D6).
3. A `goto` jumps at once and discards collected choices (D7); jumps run in a loop, and 1000 in a row without a player choice is R02 (D8).
4. If the scene is an ending the story stops ("THE END (win)"); if it has no choice and no goto it is R03 (D9); division by a runtime 0 is R01 (D5).
5. Runtime errors are thrown as a `RuntimeError` and caught once in `safely()`, which turns them into `View.error` so the UI shows a banner with the line.

**One design decision and its alternative.** Gotos run in a `for (;;)` loop with a counter instead of a recursive call per scene (D8). Alternative: recursion — shorter, but a long goto chain would overflow the JavaScript call stack and crash instead of giving a clean R02.

**SPEC rules and codes.** D5, D6, D7, D8, D9, D13, D14, D15; codes R01, R02, R03; the expected play-throughs of the SPEC sample.

**Example files that show it.** `invalid/runtime/*` (3 files), every file with a `# play:` line (`valid/*`, `boundary/max-int-negative-random.story`, `boundary/start-is-ending.story`), and `docs/TEST_CASES.md` produced by `npm run cases`.
