# ADR-056: Code in a case is coloured by CodeMirror's own parsers

- **Status:** accepted. Adds to ADR-004 and ADR-048
- **Date:** 2026-12-30
- **Deciders:** Storm (Victor Nwachukwu)

## Context
A case folder holds the tools that made its evidence: Python and JavaScript, SQL queries, shell scripts and settings. Only JSON was coloured. Everything else opened as plain grey text, which is hard to read and hard to check, and ADR-048 left code blocks in notes the same way.

## Decision
- **Python, JavaScript and TypeScript** are parsed by `@lezer/python` 1.1.22 and `@lezer/javascript` 1.5.8, so their blocks also fold.
- **SQL, shell, PowerShell, HTML and XML, CSS, YAML, TOML and Rust** are read line by line by `@codemirror/legacy-modes` 6.5.5 (it brings `@codemirror/streamparser` 6.0.0). They are coloured and don't fold.
- All four are MIT, from CodeMirror's author, and pinned exactly.
- **The file's ending picks the language.** A code block in a note takes the same colours, by the name the note gives it. A file with any other ending stays plain text.
- **The colours are the skin's**, so every theme covers them already.
- Colouring never changes a file's text and never runs it.

## Alternatives considered
- **The `@codemirror/lang-*` packages.** They wrap the same parsers and add autocomplete and lint packages for typing help. Files are read-only today. M11, which brings editing, can weigh them again.
- **Shiki.** Dropped by ADR-048: a second highlighter to keep in step with the skin, and one that can't be edited in.
- **`@codemirror/language-data`.** It covers far more languages and brings a package for each.

## Consequences
- The viewers load when a file is first opened, and that part grows from 367 kB to 576 kB before compression. What loads at the start doesn't grow.
- Another language is one line in `CodeViewer/languages.ts` when `legacy-modes` has it, and an ADR when it needs a new package.
- A line-by-line mode can colour rare syntax wrongly. The text itself is always exact.
