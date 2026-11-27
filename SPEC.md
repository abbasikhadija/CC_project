# StoryScript — Language Specification

StoryScript is a language for writing interactive, choose-your-own-adventure stories. A program is a set of **scenes** joined by **choices**. The story can also keep variables, carry an inventory of items, and have named characters who speak. When you run it, the player reads a scene, picks a choice, and moves on to the next scene. The story ends when it reaches an **ending**.

## Sample program (golden test: 0 errors, 0 warnings)

```
story "The Lost Key";
start forest;

var gold = 0;
var brave = false;
character Guard "Old Guard";
item key "Rusty Key";

scene forest {
  say "You wake up in a dark forest.";
  choice "Follow the river" -> river;
  choice "Enter the cave" -> cave;
}

scene cave {
  say "Something shines in the dark...";
  give key;
  gold = gold + 10;
  brave = true;
  goto gate;
}

scene river {
  say "You find a pouch of coins!";
  gold = gold + 25;
  goto gate;
}

scene gate {
  Guard: "Halt! Who goes there?";
  if (has key) {
    choice "Unlock the gate" -> castle;
  } else {
    say "The gate is locked.";
  }
  choice "Bribe the guard" -> castle when gold >= 20;
  choice "Run away" -> lost;
}

ending castle win  { say "You enter the castle. You win!"; }
ending lost   lose { say "You wander forever..."; }
```

Expected play-throughs: choices 2,1 → castle (win), gold 10, inventory {key}; choices 1,1 → castle (win) via bribe, gold 25; choices 1,2 → lost (lose).

## Tokens (lexical analysis)

| Category | Examples |
|---|---|
| Keywords (25, all reserved, case-sensitive) | `story start var character item scene ending say choice goto if else when give take has random true false and or not win lose neutral` |
| Identifiers | `forest`, `gold`, `Guard` (an ASCII letter, then letters, digits or `_`) |
| Literals | `NUMBER` (decimal digits, e.g. `25`), `STRING` (e.g. `"text"`, one line, no escapes) |
| Operators | `= == != < > <= >= + - * / ->` |
| Punctuation | `; : , { } ( )` |
| Comments | `# to end of line` (skipped by the lexer; `#` inside a string is text) |

## Grammar (CFG)

```
program     → header decl* sceneDef+
header      → "story" STRING ";" "start" ID ";"

decl        → varDecl | charDecl | itemDecl
varDecl     → "var" ID "=" expr ";"
charDecl    → "character" ID STRING ";"
itemDecl    → "item" ID STRING ";"

sceneDef    → "scene" ID block
            | "ending" ID endType block
endType     → "win" | "lose" | "neutral"
block       → "{" stmt* "}"

stmt        → sayStmt | choiceStmt | gotoStmt | ifStmt
            | giveStmt | takeStmt | idStmt
sayStmt     → "say" STRING ";"
choiceStmt  → "choice" STRING "->" ID guard? ";"
guard       → "when" expr
gotoStmt    → "goto" ID ";"
ifStmt      → "if" "(" expr ")" block elsePart?
elsePart    → "else" ( block | ifStmt )
giveStmt    → "give" ID ";"
takeStmt    → "take" ID ";"
idStmt      → ID idTail ";"                      # left-factored
idTail      → ":" STRING                         # dialogue:   Guard: "Halt!";
            | "=" expr                           # assignment: gold = gold + 10;

expr        → andExpr ( "or" andExpr )*
andExpr     → notExpr ( "and" notExpr )*
notExpr     → "not" notExpr | relExpr
relExpr     → addExpr ( relop addExpr )?
addExpr     → mulExpr ( ("+" | "-") mulExpr )*
mulExpr     → unary ( ("*" | "/") unary )*       # changed (D1): was primary
unary       → "-" unary | primary                # added (D1): unary minus
primary     → NUMBER | STRING | "true" | "false" | ID
            | "has" ID
            | "random" "(" intLit "," intLit ")" # changed (D1): signed bounds
            | "(" expr ")"
intLit      → "-"? NUMBER                        # added (D1)
relop       → "==" | "!=" | "<" | ">" | "<=" | ">="
```

Design notes:
- **Left factoring:** dialogue and assignment both start with `ID`, so `idStmt`/`idTail` splits them after the identifier. This keeps the grammar predictive (LL(1)).
- **Operator precedence**, lowest to highest: `or` → `and` → `not` → relational → `+ -` → `* /` → unary `-`. Each level is its own production, and the repetition `( ... )*` replaces left recursion.
- **Relational operators do not chain:** `a < b < c` is a syntax error (P05).
- **Range of inputs:** nested `if / else if`, guarded choices, expressions of any length and any number of scenes all come from this small set of rules.

## Semantic rules

The semantic analyzer builds a **symbol table** (variables, characters, items, scenes, endings) and a **scene graph** (an edge for every `choice` and `goto`).

**Declarations and names (errors)**
1. The `start` scene must be defined.
2. Every target of `->` or `goto` must be a defined scene or ending.
3. No name can be declared twice, whether as a scene, ending, variable, character or item.
4. A variable must be declared with `var` before it is used or assigned (source order; a `var` initializer may use only variables declared above it).
5. The speaker in `Speaker: "..."` must be a declared `character`.
6. `give`, `take` and `has` must refer to a declared `item`.

**Types (errors).** The types are `int`, `bool` and `string`. A variable's type is fixed by its initial value.

7. An assignment must match the variable's type, so `gold = "rich";` is an error.
8. The conditions in `if (...)` and `when ...` must be `bool`.
9. `+ - * /`, unary `-`, and `< > <= >=` work only on `int`. `and`, `or` and `not` work only on `bool`. `==` and `!=` need both sides to have the same type.
10. In `random(a, b)`, `a` must be ≤ `b`. Dividing by a literal `0` is an error.

**Story flow (errors and warnings)**

11. **Error:** an `ending` cannot contain `choice` or `goto`.
12. **Error:** a normal `scene` must have at least one way out (a `choice` or a `goto` anywhere in it, including inside `if` branches).
13. **Error:** `goto` must be the last statement in its block, because anything after it would never run.
14. **Warning:** a scene that can't be reached from `start` (found by BFS over the scene graph).
15. **Warning:** no ending can be reached from `start`, so the story never finishes.
16. **Warning:** a scene with no `goto` where every choice is guarded (has `when` or sits inside an `if`), so the player could get stuck.
17. **Warning:** a `goto` that runs after a `choice` was already collected on the same path; those choices are never shown.

## Syntax error vs semantic error

| Input | Caught by | Message |
|---|---|---|
| `choice "Swim" lake;` | Parser | expected `->` after choice text but found `lake` |
| `say "Hello"` | Parser | expected `;` after say text |
| `choice "Swim" -> lake;` (no lake scene) | Semantic | undefined scene `lake` (rule 2) |
| `gold = "rich";` | Semantic | type mismatch: `gold` is int (rule 7) |
| `if (gold) { ... }` | Semantic | condition must be bool (rule 8) |
| `Wizard: "Hi";` (not declared) | Semantic | unknown character `Wizard` (rule 5) |

## Error codes

| Code | Phase | Meaning |
|---|---|---|
| L01 | lexical | unexpected character (hints: `!` → `not` or `!=`; `&&`/`||` → `and`/`or`) |
| L02 | lexical | unterminated string (reported at the opening quote) |
| L03 | lexical | number literal too large (max 2147483647) |
| P01 | syntax | expected X but found Y (generic) |
| P02 | syntax | missing `;` (reported at the end of the previous token) |
| P03 | syntax | missing `}` (names the scene and the line of its `{`) |
| P04 | syntax | keyword used as a name |
| P05 | syntax | chained comparison |
| P06 | syntax | declaration after a scene |
| P07 | syntax | nesting too deep (limit 100) |
| P08 | syntax | a story needs at least one scene |
| E01–E13 | semantic | rules 1–13 |
| W14–W17 | semantic | rules 14–17 (warnings) |
| R01 | runtime | division by zero |
| R02 | runtime | possible infinite loop: 1000 scene jumps without a player choice |
| R03 | runtime | no available choice in scene; the player is stuck |

## Resolved decisions

- **D1 Unary minus** is added through `unary` and `intLit`. Its operand must be `int` (rule 9). The lexer always emits `-` as MINUS, and the parser decides whether it is unary or binary.
- **D2 Reserved words:** all 25 keywords are reserved. `scene win { }` and `var random = 1;` give P04. `Scene` and `scenery` are ordinary identifiers.
- **D3 Strings** stay on one line and have no escape sequences. A newline or end of file before the closing quote gives L02, and the lexer resumes on the next line. Unicode is allowed inside strings. Identifiers are ASCII only, so `café` gives L01 at `é`.
- **D4 Numbers** are non-negative decimal integers. Leading zeros are allowed (`007` is 7). A literal above 2147483647 gives L03.
- **D5 Integer division** truncates toward zero (`-7 / 2` is `-3`). Dividing by a literal `0` gives E10. Dividing by a value that is 0 at runtime gives R01.
- **D6 Inventory** is a set. `give` of an item already held and `take` of an item not held do nothing. The Play log shows a muted note such as "(not carrying Rusty Key)".
- **D7 Choices before goto:** `goto` jumps immediately, and choices already collected on that path are discarded. Rule 17 warns about this.
- **D8 Step limit:** 1000 consecutive scene entries through `goto` without a player choice gives R02. Gotos run in a loop, not by recursion.
- **D9 Stuck player:** a normal scene that ends with no enabled choice and no `goto` gives R03 (the runtime twin of W16).
- **D10 Order:** declarations come before scenes (otherwise P06). Only variables are order-sensitive (rule 4). Items, characters, scenes and endings can be referenced anywhere.
- **D11 Endings:** an empty ending block is allowed, and `start` may name an ending (a valid one-scene story).
- **D12 Scene graph:** it has edges for every `choice` and `goto`, guarded or inside `if`, because the analyzer cannot know runtime values. BFS is skipped when E01 fires, to avoid a pile of W14 warnings.
- **D13 Phase gating:** lexical errors stop before parsing (fewer cascades). Syntax errors stop before semantic analysis. Any error disables Run. Warnings allow Run.
- **D14 `random(a, b)`** is inclusive at both ends. Tests inject a fixed random function.
- **D15 Display:** dialogue shows the character's display name ("Old Guard: Halt! Who goes there?"). An ending shows "THE END (win)".

## Pipeline

Source code → **Lexer** (tokens) → **Parser** (AST) → **Semantic Analyzer** (symbol table, scene graph, errors and warnings) → **Interpreter** (runs the story), with the gating rules in D13.
