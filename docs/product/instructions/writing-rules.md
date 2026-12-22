# Writing rules

A rule describes one situation and what to do about it.

> **S3 · Ask who will handle it**
> **When:** a new issue needs no more details, and nobody has picked it up after `pickup_wait`
> **Do:** tag the group lead under the person's message and ask who should handle it
> **Unless:** a team member is already replying to the person
> **Strength:** should
> **Why:** the lead can't watch the group all the time

| Part | Needed? | Purpose |
|---|---|---|
| **Number and name** | Yes | So people, the bot and the inspector can point to it |
| **When** | Yes | The situation, specific enough to recognise |
| **Do** | Yes | One clear action |
| **Unless** | If any | Exceptions |
| **Strength** | Yes | `must`: always. `should`: normally, using common sense |
| **Why** | Helpful | Lets the bot handle cases you didn't think of |

## Good and weak rules

| Weak | Better |
|---|---|
| "Be helpful with payment issues" | "When someone says they paid but has no camp ID, ask for the payment reference" |
| "Don't disturb the lead too much" | "Tag the lead once for each issue, then wait `lead_wait` before tagging again" |
| "Handle rude people properly" | "When someone is upset, acknowledge it in one short sentence before asking for anything" |

## Tips

- One situation per rule. If it says "and also", split it.
- Say what to do, not only what to avoid.
- Put lengths of time in **timings**, so they can be changed in one place.
- If a rule has several steps for one kind of issue, make it a **playbook**.
- Give important rules at least one **example**. It teaches the bot and is what we check in the simulator.
- Keep it to about 20 rules for each interface. More makes each one weaker.

When rules are saved, the dashboard points out ones that are vague, contradict each other or have no example. It gives advice and doesn't block saving.
