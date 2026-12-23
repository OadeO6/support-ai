# Design session

Updated 2026-12-23. Drawings are in the owner's [Figma file](https://www.figma.com/design/UIELiwmj7i36kZmJr29zaG/Untitled?node-id=29-706), page "New design 1: Screens". The owner said of it: "not perfect but let's start with this".

## Now

| Piece | Status |
|---|---|
| Issues, computer and phone (frames 1 to 6, 12 to 26, 38) | Finished. Checked against the code, reviewed twice. Shown to the owner |
| Getting in: sign in, joining by link, projects (27 to 33, 37) | Finished. The same |
| Assistant, computer and phone (7, 34 to 36) | Drawn. Checked against the code. Reviewed twice. The last fixes are done and checked by me, not by the reviewer |
| Interfaces and instructions (8 to 11, 40 to 42, 48 to 52, 56 to 59) | Drawn. Reviewed: 20 findings on these and the next row, 18 fixed, 2 decided differently. A second look found 10 more, all fixed and checked by me, not by the reviewer |
| Learned, People, Settings (43 to 47, 53 to 55, 60, 61) | The same |

## Next

1. The reviewer looks at the last fixes: 36b, 42b, 45b, 47b, 47c, phone 6c and 62 to 66. Then show the owner the rest
2. Compare the built pages with the drawings, at 1440 and 390 wide
3. Loading and failing for the pages after Issues, using the same parts

## Open questions

| Asked | Question | Without an answer |
|---|---|---|
| The owner, twice | One shared conversation for web, terminal and their WhatsApp? | Built as drawn, shared, and easy to switch back |

## Answered

- **Related issues** come from the assistant's memory, with one line saying why. A link is just there. The team can add or remove one, and nothing has to be confirmed.
- **A shared cause** is asked as Yes or No before linking, because the assistant then stops asking each person. Similar issues need no question. Drawn in frame 34.
- **Undo and telling people:** the assistant waits until the ten seconds are over.
- **Several approvals** can be open at once. "Mark approved" and "Clear" belong to one of them.

- **Draft** is the word for proposed text. A project that isn't live is "Not published" on the page. A draft has no title.
- **Accept** stands only where the whole draft is shown, with what was assumed. Elsewhere it says "Review".
- **Reference documents** are .txt and .md only.
- **Agreed to be built:** removing somebody's access, the order of AI accounts, a mark on Settings when something needs the admin, where problems are reported, "Mark a wait as late after".
- **Quiet hours** hold back reminders and follow-ups that aren't urgent. People who write still get an answer.
- **Adding an AI account:** for now the page shows the command `./support login`. Signing in on the web comes later.
- **Connecting a chat app** (47c) is drawn, but shows up only when one works.
- **An archived project** is only read. There is no button to bring it back.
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
| An example in which the assistant assigned an issue by itself, against our first rule | Read the brief's rules once more before calling a drawing finished |
| The draft didn't show what was assumed, although the data has it | Go through every field in the data and ask where it is shown |
| The main example gave a reason that the quoted words don't support | Read every example as if it were true, and check it against the words it quotes |
| Drew set-up as pages to read, and left out doing it: publishing, a private chat, removing, writing on a phone | For each page, walk through the whole job from nothing to finished, on both sizes |
| Dark text was unreadable, and the check missed it because it read the colour a text should have | Check the colour that is really shown, in light and dark |
| Wrote that nobody gets a message in quiet hours, but the code only holds back reminders | Look in the code before explaining what a setting does |
| Several words for one thing (assign, give) | One word, the one in the documents |
| Changed a layer by its name when two layers had that name. Twice | Find it inside its own frame, count the matches first, and look at every screen it could touch |

## Done

- 2026-12-23: second look at the set-up pages worked on. Audit of 91 frames and 5,076 texts: no low contrast, no wrong colours, no overlaps
- 2026-12-23: review of the set-up pages. Added steps for a new project, publishing and pausing, private chats, an interface's settings, the list of skills, writing by hand, and working sheets on the phone
- 2026-12-23: second review of Issues. Project menu with Sign out, Undo on a phone, the assistant's bad days, what was assumed in a draft
- 2026-12-23: the review of Issues. Added finished issues with Reopen, the "..." menu, loading and failing, 60 issues, a list by person, and a team member's view
- 2026-12-23: old design deleted, as the owner asked. The file's version history still has it
- 2026-12-23: colours, text sizes, icons and parts, light and dark
- 2026-12-23: sitemap, and what happens when somebody corrects the assistant
