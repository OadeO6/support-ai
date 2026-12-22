# Waking up

**Agreed:** the bot should act like a normal person in the group and not only answer messages. Like Hermes, it can wake itself up, check on things and keep an eye on them.

**Proposed**

| It wakes when | Example |
|---|---|
| **A message, reaction, edit or deletion** arrives | Ada reports a problem |
| **A check-back is due** | A minute has passed. Has anyone picked up #042? |
| **Something it is watching changes**, or time runs out | "Tell me when Ada sends the reference, or tomorrow at 9" |
| **A schedule says so** | Every morning at 8 |
| **The heartbeat** comes round | Every so often, look over the open issues for anything forgotten |
| **The board changes** | Someone assigned #042 on the dashboard |
| **A connection reports something** (later) | A payment came through |

## Rules for waking

- When it wakes, it looks at how things are **now**. If the matter is already settled, it does nothing.
- The heartbeat first checks by code whether anything has changed or is overdue. It only uses the AI if so, which saves allowance.
- Every wake-up has a reason, an owner and an end, so nothing repeats forever.
- They are saved, and survive a restart. If one was missed while the bot was off, it is handled once, not many times.
- Quiet hours hold back anything that isn't urgent.
- The bot can set and cancel its own, as a person makes a note to themselves. People can ask for them in plain words.
- All of them are visible on the dashboard, and an admin can cancel any.
