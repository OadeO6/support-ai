# Main session

Updated 2026-12-23. Code and documents. The plan for the whole product is in [todo](../todo/README.md).

## Now

| Piece | Status |
|---|---|
| Signing in, projects, and the Issues pages | Built and tested on branch `build`. Compared with the drawings twice. An independent reviewer is reading it |
| What is said in one chat stays there | Fixed and tested. Before this, a group could reach the admin's terminal and private chats through the bot |
| The Assistant page | Runs, on a computer and a phone. The design session compares it. Still missing: the search in the conversation, and the panel beside other pages |
| Quiet hours | What was learned, and questions about something risky, now wait until they are over. Whoever writes at night is still answered |

To look at the pages with made-up data: `npm run build`, then `node tests/dashboard/sample.ts 4799` on this branch. For the real thing: `support web`.

## Next

1. Fix what the reviewer finds, then merge into `main` and show the owner
2. The rest of the Assistant
3. Interfaces and Instructions with the draft, then Settings with publishing, then People and Learned

## Open questions

| Asked | Question | Without an answer |
|---|---|---|
| The owner | Replaying the older stories with a real AI uses their Claude plan. May I? | Only the new parts are replayed |

## Found, for later

- News of a change on a page is lost if the server stops within the 12 seconds that Undo is open
- Choosing which lessons a new project brings from another one
- Renaming and merging labels
- "A wait is late after" as a setting. It is 3 days in code now
- The admin's instructions for another chat are not in view when the assistant writes there
- **Archived projects** are left out of the list and can't be opened. They should be readable, and archiving can't be undone
- **Removing access** unlinks someone from one project. Their account and other projects stay
- Until a chat app works, no project can be published. The page has to say so
- When the assistant asks the admin something on the web while they are on another page, nothing in the menu shows it yet
- "Edit" and "See it in the text" on a draft, with the Instructions page
- One box for every link: a new person, a new password, and from the assign menu
- After assigning with the keyboard, the card moves and the place in the list is lost

## Mistakes not to repeat

| Mistake | Instead |
|---|---|
| Turned "full text" into a form, and didn't pass on the owner's own words | Pass on their words, and check the result against them |
| Said "refused" when part of the work was already saved | Check everything first, or say what was saved and what wasn't |
| Treated names as equal by simplifying them | Equal means equal. Near ones are pointed out |
| Started building pages on code that nobody else had checked | Review each piece before building on it |
| Tested only the case that works | For each rule, also test who must not be able to, twice at once, and other scripts |
| Worked in the folder that runs the owner's `support` command | Own branch and folder. Main gets finished work only |
| Save buttons that sent nothing, which no screenshot shows | A `Button` in a form needs `type="submit"`. A test presses every button |
| Called a failing test "too quick" | Look at what really happened. It had found that typing after a drop was lost |
| Held back what was learned, but not the messages it came from | For each thing kept private, list every way to reach it, and test each |

## Done

- 2026-12-23: instructions as plain text, issues for any business (e5a145e, ae58fcc)
- 2026-12-23: 18 of the 20 defects from the first review (c42f2e7). The other two are about data saved before that day, and there is none
