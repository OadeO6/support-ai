# Design session

Updated 2026-12-23. Drawings are in the owner's [Figma file](https://www.figma.com/design/UIELiwmj7i36kZmJr29zaG/Untitled?node-id=29-706), page "New design 1: Screens". The owner said of it: "not perfect but let's start with this".

## Now

| Piece | Status |
|---|---|
| Issues, computer and phone (frames 1 to 6, 12 to 26) | Drawn. Checked against the code. Reviewed: 19 findings, being fixed |
| Getting in: sign in, joining by link, projects (27 to 33, 37) | Drawn. Checked against the code. Reviewed, except 37 |
| Assistant, computer and phone (7, 34 to 36) | Drawn. Not reviewed yet |
| Interfaces and instructions, computer (8 to 11) | Drawn. Checked against the code. No phone version |

**Fixing now, from the review**

- [x] One word, Assign. Cards say what is awaited. Neutral avatars. Same facts on every screen
- [x] Duplicates: the same person's issues come first, and the newer one is closed
- [ ] A resolved and a closed issue, with Reopen, and the "..." menu
- [ ] Loading, couldn't load, not saved, somebody else changed it
- [ ] Phone issue page: labels, urgent, helpers, related, all activity, Undo
- [ ] Undo on activity rows that changed something
- [ ] Waiting for: "Add it" on a missing detail, asking for a detail, adding one to an issue that waits for nothing
- [ ] The board with 60 issues, a list grouped by person, "Show more", Group by on the phone
- [ ] What a team member who isn't the admin sees
- [ ] The rental example: one person reporting for several flats
- [ ] A mark on details that are only for the team

## Next

1. Interfaces and one interface, on a phone
2. The project's Instructions page
3. Adding an interface
4. Learned, People, Settings ("A wait is late after: 3 days")

## Open questions

| Asked | Question | Without an answer |
|---|---|---|
| The owner, twice | One shared conversation for web, terminal and their WhatsApp? | Built as drawn, shared, and easy to switch back |
| Main session, 14:52 | Will related issues have their own data, with the assistant's suggestion? | Drawn as `issue.md` says |
| Main session, 14:52 | Choosing which lessons a new project brings: now or later? | Left out of the drawing, written under Later |
| Main session, 14:52 | Can the assistant wait with telling people until Undo is over? | Undo is drawn. Nothing on the page promises who is told |

## Found, for later

- `dashboard.md` says only the team lead assigns other people's issues. The brief says anyone on the team. The brief is newer.
- `approvals.md` puts asking approvers under Later, but the assistant already does it.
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
| Changed a layer by its name when two layers had that name | Find it inside its own frame |

## Done

- 2026-12-23: old design deleted, as the owner asked. The file's version history still has it
- 2026-12-23: colours, text sizes, icons and parts, light and dark
- 2026-12-23: sitemap, and what happens when somebody corrects the assistant
