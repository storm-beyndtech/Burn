---

title: The proof view
description: Why the case believes something, and where that is weak.
---

With nothing picked, the proof view lists every hypothesis and then every claim, those with gaps first. Open one and it is drawn as a tree: the hypothesis or claim, the evidence for it and against it, and the receipts under each.

## What the words mean

| Word        | Means                                                                           |
| ----------- | ------------------------------------------------------------------------------- |
| Backed      | The case says the reading was checked, and holds every receipt it cites         |
| Not checked | Its receipts are in the case, which doesn't say that anyone checked the reading |
| Gap         | A receipt it cites isn't in the case, or it cites none                          |

"Backed" is about what the case holds. Whether the receipts are true to the chain is for [`burn verify`](/docs/verify/) to say.

## Colour

Evidence that holds is green when it speaks for the hypothesis and amber when it speaks against it. So counter-evidence never looks like good news. A gap is red and its card is dashed. Every state is also in words.

## Use it before you publish

1. Open each hypothesis you mean to publish.
2. Close the gaps: read the missing transactions into the case, or take the claim out.
3. Look at what speaks against it. If nothing does, ask whether you looked.
4. Run `burn verify`.
