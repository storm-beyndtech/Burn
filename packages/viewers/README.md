# @burn/viewers

One viewer per kind of thing a case opens in a tab (02-architecture):

- `src/types.ts`: what a viewer is (`id`, `title`, `icon`, `canOpen`, `component`) and what each is given.
- `src/registry.ts`: the list of them. Adding one is its own folder and one line here. `viewerOpeners` hands the list to the shell's openers registry, which picks the viewer for an item.

A viewer reads the case and never writes to it. It imports nothing from `viz` or `shell`.
