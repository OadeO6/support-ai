# Main session

Updated 2026-12-23. Code and documents. The plan for the whole product is in [todo](../todo/README.md).

## Now

| Piece | Status |
|---|---|
| Defects found by the independent review of today's code | Fixed, each with a test. The reviewer checks them again with the pages |
| One-time links as the only way to get an account | Built and tested |
| Issue board over HTTP | Written, not tested |
| Issue pages, with React and shadcn | Parts installed. No page yet |

**From the review, 20 defects**

- [x] 1. A draft can take effect without being seen
- [x] 2. Private instructions quoted in the team group
- [x] 3. "Refused" said after the change was saved
- [x] 4. "Needs approval" dropped, or cleared by someone outside the team
- [x] 6. A rule with a list of exceptions is cut into separate rules
- [x] 7. Leaving out one change alters paragraphs nobody touched
- [x] 8. Different names merged into one, and a value lost
- [x] 9. One chat overwrites what another just wrote in a description
- [x] 10. Someone outside the team undoes what the team settled
- [x] 11. Wrong count of how often someone was asked
- [x] 12. An accepted setting has no effect
- [x] 13. Rule numbers change
- [x] 14. Clashes and left-out changes forgotten
- [x] 15. Undo leaves an issue in a state that can't be
- [x] 17. Refusals that mislead
- [x] 18. The record of what was behind an action can be wrong
- [x] 19. Descriptions lose their structure, and long ones are cut
- [x] 20. Labels in other scripts can't have a playbook

5 and 16 are about data saved before 23 December. There is none: the owner's project has no instructions and no issues. So nothing is built for them.

## Next

1. Test the server, then build the board, the issue page and the assign menu
2. Compare them with the drawings, using Chrome DevTools, at 1440 and 390 wide
3. An independent review, then show the owner
4. The Assistant page

## Open questions

| Asked | Question | Without an answer |
|---|---|---|
| The owner, twice | One shared conversation for web, terminal and their WhatsApp? | Built shared, and easy to switch back |
| The owner | Replaying the older stories with a real AI uses their Claude plan. May I? | Only the new parts are replayed |

## Found, for later

- News of a change on a page is lost if the server stops within the 12 seconds that Undo is open
- Choosing which lessons a new project brings from another one
- Renaming and merging labels
- "A wait is late after" as a setting. It is 3 days in code now
- The admin's instructions for another chat are not in view when the assistant writes there

## Mistakes not to repeat

| Mistake | Instead |
|---|---|
| Turned "full text" into a form, and didn't pass on the owner's own words | Pass on their words, and check the result against them |
| Said "refused" when part of the work was already saved | Check everything first, or say what was saved and what wasn't |
| Treated names as equal by simplifying them | Equal means equal. Near ones are pointed out |
| Started building pages on code that nobody else had checked | Review each piece before building on it |
| Tested only the case that works | For each rule, also test who must not be able to, twice at once, and other scripts |
| Worked in the folder that runs the owner's `support` command | Own branch and folder. Main gets finished work only |

## Done

- 2026-12-23: instructions as plain text, issues for any business (e5a145e, ae58fcc)

## Where the Issues pages stand (2026-12-23)

They run and are committed on branch `build`, not merged into `main`. To look at them with made-up data: `npm run build` in `web/`, then `node tests/dashboard/sample.ts 4799` in the main folder of this branch.

Open:

- The page test "dragging a card asks what it has to know" fails, at a different step from run to run. By hand in the same browser, assigning and resolving by dragging both work. Find out whether only the test is too quick, or a second drag right after the first can go wrong.
- A card that is urgent, waiting, labelled and has files cuts what it waits for down to one letter ("P 3 days").
- No independent review yet: is it standard, does it have issues, does it look like slop. It should also check the 18 fixes again.
- Not compared with the drawings by the design session. Not tried: Chrome DevTools checks, keyboard only, 60 issues, `support web` on a real data folder.
- The documents don't describe the pages yet, and the design branch at 5cfcf4c isn't merged.

Mistakes not to repeat:

- A `Button` in a form needs `type="submit"`. Without it nothing is sent, and no screenshot shows that. Press the buttons in a test.
- A link that covers a card stops the drag library from starting a drag, unless `preventActivation` allows it.
