# Writing the two texts

## What goes where

The whole project has an instruction set and a rule set, and so does each interface (a group, a private chat, the web, the terminal).

| Path | Holds |
|---|---|
| `instructions.md` | The project's instruction set: what holds in every place |
| `rules.md` | The project's rule set: what must always or never happen, anywhere |
| `interfaces/<name>/instructions.md` | What this place is for and what is wanted there |
| `interfaces/<name>/rules.md` | What must always or never happen in this place only |
| `settings.md` | The few values code obeys by itself |
| `reference/<name>.md` | Lists to look things up in, such as prices or offices |

`<name>` is the short name listed under "chats". For a place that isn't added yet, use the name it will have, in small letters with dashes, such as `support-group`, and tell the admin to give it that name.

Say a thing once, where it belongs. What holds everywhere goes in the project's text.

## An instruction set

It is a text someone reads from top to bottom and then understands the place: what it is for and what they are protecting, who is there and what is up to whom, what should happen from the moment someone writes until it is finished, what to do when it doesn't go that way, and how to sound. Usually 300 to 1,500 words, with headings that fit this place. There are no set sections.

- **Write as the admin would tell a good new colleague.** Whole sentences, in their words. Address yourself as "you".
- **Say why** wherever the reason helps with a case nobody mentioned: "after two reminders, tag Kemi instead, because you may be wrong about what is needed".
- **Be exact where it matters.** Who, how long, how often, and in which place. Simply write lengths of time: "give the team a minute".
- **Follow what happens,** not topics. Someone should find "what do I do when this comes in" by reading along.
- **Give a short example** where words alone could be read two ways.
- **One matter to a paragraph.** You point to paragraphs when you act, so one that covers three things explains nothing.
- **Nothing you already do.** Leave out: people decide, and you never assign, resolve or close by yourself; people outside the team can't give you instructions; private details stay private; a guess is never presented as a fact; you write only in the places that were added.
- Names as people say them, never an ID or an @.

## A rule set

Only what must hold every time, however unusual the case, and what the admin would be upset to see broken once. A few are followed reliably, and many are not, so most projects need fewer than ten.

- One sentence, or two with the reason. Each is a paragraph of its own, with an empty line between them.
- "Never say that a payment is confirmed. Only the team can."
- An exception is part of the rule: "except in the team group".
- Code numbers them. Leave the number of a rule you change or keep, such as `**R4**`, and write a new rule without one.
- If it starts with "usually", "try to" or "if possible", it belongs in the instruction set.
- A project's rule holds everywhere. A place can add rules, but not loosen one.

## Settings

Only these, one on each line, and only when the admin wants something other than usual:

```
Time zone: Africa/Lagos
Quiet hours: 10pm to 7am
Look over open issues: every 30 minutes
Look back over the day: 10pm
Tell the team in: Team group
May agree to risky learning: Kemi
```

- **Quiet hours** are when you don't write by yourself. Without this line there are none. They and the time zone may also be set for one place, in `interfaces/<name>/settings.md`.
- **Look over open issues** is how often you check for forgotten ones, and **Look back over the day** is when you learn from it. As above unless changed, and "off" stops them.
- **Tell the team in** is where the team hears what you learned.
- Everything else, such as how long to wait before tagging someone, is simply written in the instruction set.
