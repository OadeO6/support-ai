# Design session

Updated 2026-12-23. Drawings are in the owner's [Figma file](https://www.figma.com/design/UIELiwmj7i36kZmJr29zaG/Untitled?node-id=29-706), page "New design 1: Screens". The owner said of it: "not perfect but let's start with this".

## Now

| Piece | Status |
|---|---|
| Issues, computer and phone (frames 1 to 6, 12 to 26, 38) | Finished. Checked against the code, reviewed twice. Shown to the owner |
| Getting in: sign in, joining by link, projects (27 to 33, 37) | Finished. The same |
| Assistant, computer and phone (7, 34 to 36) | Finished. Checked against the code and reviewed |
| Interfaces and instructions (8 to 11, 40 to 42, 48 to 52, 56 to 59) | Finished. Checked against the code, reviewed four times. The reviewer says it may be shown |
| Learned, People, Settings (43 to 47, 53 to 55, 60, 61) | The same |

## Next

1. The owner looks at the Assistant and the set-up pages
2. Compare what is built. Issues are done. The Assistant page is compared twice, four small points are left
3. Then Interfaces and Instructions, Settings, People and Learned, as they come

## Open questions

| Asked | Question | Without an answer |
|---|---|---|

## Answered

- **The panel in a narrower window:** Filter and Display keep only their icons. Under 1024 wide there is no panel, the button opens the Assistant page.
- **Search in the conversation** is a small menu from the icon, like the other search menus (52:4938).
- **The panel beside a page** opens from "Ask about this" and from a small button on the Assistant row in the menu. It is the same conversation as on the page. A phone has no panel.
- **A choice** such as "Work out a change" is a message of yours, and is said once.
- **After a decision** a quiet line stays where the draft stood. What was said before never changes (52:4938).
- **When you and the draft changed the same words**, yours stays.
- **What is said in a chat stays there.** Search, messages and files are found only in their own chat, or by the admin. The team group can't look up old messages of the support group for now. Issues are found everywhere. The gap is closed in the build, and my test confirms it.
- **The admin can ask what was said in another chat**, also without the words ("What did I ask you on WhatsApp this morning?"). Drawn in 52:4938.
- **The owner, 2026-12-23:** web, terminal and their WhatsApp chat are conversations of their own. Memory and most of what the assistant knows is shared, so it knows what was said in the others. Drawn in 37:1613, 39:1969, 52:4938 and the sitemap.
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
- **On a card without room** the files go first, then the label. Urgent, what is awaited and its +1 stay.
- **Filter and Display** are two buttons on the phone, as on a computer.
- **"Not asked by the assistant"** is the wording in Waiting, because only its own asking is counted.
- **Remove access** ends access to one project. The account and other projects stay.
- **Resolved stays a column** on the board, this week only, although the reviewer would fold it: dragging a card there is how you resolve it.
- **Filtering by a detail stays**, only for details that many issues share. Agreed earlier.

## Found, for later

- In the code, sent to the main session: archived projects can't be opened, notices about what was learned ignore quiet hours, the check for forgotten issues ignores an interface's own quiet hours.
- Until a chat app is connected, no project can be published. The page says so (66:7331).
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
| A dialog whose only ways out were decisions, one of them final | Every dialog can be closed without deciding. What can't be taken back asks once and says so |
| Left a finding half done ("Show 3 issues") and called the round finished | Tick off every finding by its number before saying a round is done |
| Told the other session to follow a drawing that had less than what was built, so a useful part was lost | Before asking for a change, check what the built page has that the drawing lacks |
| Called old pictures new because of their date | Compare a picture's time with the commit it should show |
| Agreed on a panel "beside any page", but drew no way to open it | For each part, draw how you get there and how you leave |
| Several words for one thing (assign, give) | One word, the one in the documents |
| Changed a layer by its name when two layers had that name. Twice | Find it inside its own frame, count the matches first, and look at every screen it could touch |

## Done

- 2026-12-23: the Assistant page compared a second time, the twelve points are right. The search in the conversation is drawn afterwards
- 2026-12-23: the built Assistant page compared, also by using it. Added: what stays after a decision, and how the panel opens
- 2026-12-23: drawings follow the owner's decision about separate conversations
- 2026-12-23: the Assistant and set-up drawings are finished. Second set of built pages compared: the first twelve points are right
- 2026-12-23: third review worked on. Built Issues pages compared at 1440 and 390, light and dark. Empty, loading and failing states drawn for the pages after Issues (47d)
- 2026-12-23: second look at the set-up pages worked on. Audit of 91 frames and 5,076 texts: no low contrast, no wrong colours, no overlaps
- 2026-12-23: review of the set-up pages. Added steps for a new project, publishing and pausing, private chats, an interface's settings, the list of skills, writing by hand, and working sheets on the phone
- 2026-12-23: second review of Issues. Project menu with Sign out, Undo on a phone, the assistant's bad days, what was assumed in a draft
- 2026-12-23: the review of Issues. Added finished issues with Reopen, the "..." menu, loading and failing, 60 issues, a list by person, and a team member's view
- 2026-12-23: old design deleted, as the owner asked. The file's version history still has it
- 2026-12-23: colours, text sizes, icons and parts, light and dark
- 2026-12-23: sitemap, and what happens when somebody corrects the assistant
