# ADR-048: Notes are read, and later edited, on one CodeMirror page

- **Status:** accepted 2026-12-28. Changes ADR-004: CodeMirror stays, Shiki goes. ADR-056 (2026-12-30) colours the other languages
- **Date:** 2026-12-28
- **Deciders:** Storm (Victor Nwachukwu)

## Context
A Markdown note opens as numbered lines of code. Storm asked for it to read like a note, and for editing in Obsidian's way later (M11). The plan since November (BW-09-C19) was a second renderer beside CodeMirror: unified, remark and rehype turn the note into HTML, rehype cleans it, and Shiki colours its code.

Two things speak against that now:

- **Editing would need a third thing.** Obsidian hides a note's marks in the editor itself. A page of HTML can't be edited, so M11 would build that surface anyway and we'd keep two that must look the same.
- **HTML made from a case file has to be cleaned.** Case notes come from other people. A cleaner that misses something runs their code in the page that holds the case.

## Decision
- **A note is a CodeMirror document, dressed.** Its text stays whole in the editor. Decorations hide the marks, size the headings and draw lists, tables, properties and claims. Nothing in a note ever becomes HTML of its own: tags show as text, and a picture on the web is a link, so opening a note tells no server that it was read.
- **`@lezer/markdown` parses it** (MIT, by CodeMirror's author, pinned at 1.8.3; its two dependencies are already installed), with GitHub's tables, tasks and bare links. `[[links]]` are a small rule of ours. Claims and properties are read by case-model, so the page and the graph can't disagree about what is one.
- **Names resolve by the index's own rule**, which case-model now exports as `resolveName`.
- **Code blocks take the CodeMirror skin.** JSON is coloured; other languages are plain. Shiki, unified, remark and rehype aren't installed.
- **The file's own text is one button away**, with the line numbers it is cited by.

## Alternatives considered
- **unified, remark, rehype and Shiki, as planned.** Better coverage of rare Markdown and of code colours. Four families of packages, a cleaner to trust, and no way to edit.
- **`@codemirror/lang-markdown`.** Brings the HTML, CSS and JavaScript languages with it for typing help we don't need while cases are read-only. M11 can weigh it again.
- **A Markdown editor component** (Milkdown, TipTap). They keep their own document and write Markdown back out, so saving a note could change lines nobody touched.

## Consequences
- BW-09-03 (the Shiki bridge) closes. BW-09-05's drawing of claims is part of the note view.
- Everything a note can look like is in one theme file of CSS variables, so a theme covers it.
- A note is parsed whole when it opens. That suits notes, and a very large one would be slow to open.
- Two readings are ours, not the standard's. A line break someone meant stays, as in Obsidian; a paragraph wrapped by an editor at a fixed width flows. A link inside backticks is drawn as a link, because many cases write them so and the index already reads them as mentions.
