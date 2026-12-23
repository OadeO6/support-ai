# Design session

Updated 2026-12-23. Drawings are in the owner's [Figma file](https://www.figma.com/design/UIELiwmj7i36kZmJr29zaG/Untitled?node-id=29-706), page "New design 1: Screens". The owner said of it: "not perfect but let's start with this".

## Now

| Piece | Status |
|---|---|
| Issues, computer and phone (frames 1 to 6, 12 to 26, 38) | Drawn. Checked against the code. Reviewed: 19 findings, 17 fixed, 2 decided differently (see below). The reviewer is checking the fixes |
| Getting in: sign in, joining by link, projects (27 to 33, 37) | The same |
| Assistant, computer and phone (7, 34 to 36) | Drawn. With the reviewer |
| Interfaces and instructions, computer and phone (8 to 11, 40 to 42, 48 to 52) | Drawn. 40 to 52 not checked against the code or reviewed |
| Learned, People, Settings, computer and phone (43 to 47, 53 to 55) | Drawn. Not checked against the code or reviewed |

## Next

1. What the reviewer says about the fixes, then show the owner Issues and getting in
2. The code check and a review of frames 40 to 55
3. Compare the built pages with the drawings, at 1440 and 390 wide
4. Loading and failing for the pages after Issues, using the same parts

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
| Several words for one thing (assign, give) | One word, the one in the documents |
| Changed a layer by its name when two layers had that name. Twice | Find it inside its own frame, count the matches first, and look at every screen it could touch |

## Done

- 2026-12-23: the review of Issues. Added finished issues with Reopen, the "..." menu, loading and failing, 60 issues, a list by person, and a team member's view
- 2026-12-23: old design deleted, as the owner asked. The file's version history still has it
- 2026-12-23: colours, text sizes, icons and parts, light and dark
- 2026-12-23: sitemap, and what happens when somebody corrects the assistant
