# Design session

Updated 2026-12-23. Drawings are in the owner's [Figma file](https://www.figma.com/design/UIELiwmj7i36kZmJr29zaG/Untitled?node-id=29-706), page "New design 1: Screens". The owner said of it: "not perfect but let's start with this".

## Now

| Piece | Status |
|---|---|
| Issues, computer and phone (frames 1 to 6, 12 to 26, 38) | Finished. Checked against the code, reviewed twice. Shown to the owner |
| Getting in: sign in, joining by link, projects (27 to 33, 37) | Finished. The same |
| Assistant, computer and phone (7, 34 to 36) | Drawn. Checked against the code. The review's findings are fixed, not looked at again |
| Interfaces and instructions (8 to 11, 40 to 42, 48 to 52) | Drawn. Checked against the code. Being reviewed |
| Learned, People, Settings (43 to 47, 53 to 55) | Drawn. Checked against the code. Being reviewed |

## Next

1. The review of the Assistant's fixes and of frames 8 to 11 and 40 to 55
2. Compare the built pages with the drawings, at 1440 and 390 wide
3. Loading and failing for the pages after Issues, using the same parts

## Open questions

| Asked | Question | Without an answer |
|---|---|---|
| The owner, twice | One shared conversation for web, terminal and their WhatsApp? | Built as drawn, shared, and easy to switch back |

## Answered

- **Related issues** come from the assistant's memory, with one line saying why. A link is just there. The team can add or remove one, and nothing has to be confirmed.
- **Undo and telling people:** the assistant waits until the ten seconds are over.
- **Several approvals** can be open at once. "Mark approved" and "Clear" belong to one of them.

- **Resolved stays a column** on the board, this week only, although the reviewer would fold it: dragging a card there is how you resolve it.
- **Filtering by a detail stays**, only for details that many issues share. Agreed earlier.

## Found, for later

- A shared cause (twenty people, one fault) is different from a similar issue: the docs say the assistant asks the team before linking. No drawing shows that question yet
- Choosing lessons when a project starts from another one.

## Mistakes not to repeat

| Mistake | Instead |
|---|---|
| Drew from the documents without looking at real products | Study how good products do it first |
| Showed 18 drawings at once | Show a few, then go on |
| Fixed fields, forms, camp words in the product | Free text and free details. Test with unlike businesses |
| Drew only the good day | For every page also draw: empty, very full, loading, failed, finished, not the admin |
| Promised on a page what the instructions decide ("The assistant tells Ada") | Only say what code makes sure of |
| Showed facts the code doesn't keep (length of a voice note, a pause date, "usually handles these") | Check `api.ts` first, or ask |
| Examples that broke our own rules, or disagreed between screens | One set of made-up facts for all screens |
| An example in which the assistant assigned an issue by itself, against our first rule | Read the brief's rules once more before calling a drawing finished |
| The draft didn't show what was assumed, although the data has it | Go through every field in the data and ask where it is shown |
| Several words for one thing (assign, give) | One word, the one in the documents |
| Changed a layer by its name when two layers had that name. Twice | Find it inside its own frame, count the matches first, and look at every screen it could touch |

## Done

- 2026-12-23: second review of Issues. Project menu with Sign out, Undo on a phone, the assistant's bad days, what was assumed in a draft
- 2026-12-23: the review of Issues. Added finished issues with Reopen, the "..." menu, loading and failing, 60 issues, a list by person, and a team member's view
- 2026-12-23: old design deleted, as the owner asked. The file's version history still has it
- 2026-12-23: colours, text sizes, icons and parts, light and dark
- 2026-12-23: sitemap, and what happens when somebody corrects the assistant
