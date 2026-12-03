# CLAUDE.md — StoryScript compiler

Read PROGRESS.md first (milestones, decisions G1–G32, next step). SPEC.md is the source of truth for the language.

## Commands

- `npm run dev` — dev server (Vite) at http://localhost:5173
- `npm test` — all tests (Vitest): phase unit tests + every file in examples/
- `npx vitest run src/lexer` — one phase's tests (also src/parser, src/semantic, src/interpreter)
- `npm run typecheck` — `tsc --noEmit`
- `npm run build` — one offline file, dist/index.html (opens by double-click)
- `npm run cases` — regenerates docs/TEST_CASES.md from real compiler output

## Comment policy (deliberate, for the viva)

- Every file starts with a header: which compiler phase, what goes in, what comes out.
- Every function has a 1–2 line comment saying what it does and why.
- Code that implements a production or rule cites it: `// choiceStmt → "choice" STRING "->" ID guard? ";"` or `// rule 13`.
- Write for a second-year student; plain names, loops and switch statements, small functions, files of ~300 lines or fewer.

## Rules

- Dependencies are only: vite, typescript, vitest, vite-plugin-singlefile, codemirror, @codemirror/lint, @codemirror/language, mermaid. Install with `--save-exact`. Propose any new dependency with a reason before adding it.
- No DOM code in src/lexer, src/parser, src/semantic, src/interpreter (they run in Node for the tests).
- Static imports only: no CDN, no dynamic import(), no web workers (the build must work from file://).
- src/ui/highlight.ts only colours text; the graded lexer is src/lexer/lexer.ts.
- Example files carry their expectation in a header (`# expect: E02@8`); tests check codes and lines, not message wording. Never special-case an example.
- Do not commit: each phase owner reviews and commits their own work.
