# Inspector

**Agreed:** a separate AI session, on the project's dashboard page, that the admin can talk to about what the bot did. For example: "Why didn't it tag the lead for Bola's issue?" The aim is to find out what to improve.

## What it does with a correction

| The cause | What happens |
|---|---|
| **The bot misjudged or didn't know** | The correction goes into the bot's own [learning](learning.md), the same way as a correction in a chat |
| **The instruction set told it to** | The inspector says so, shows the exact rule and asks the admin to change it. It never edits what the admin wrote |

## What it can see

The record of what the bot saw, looked up, changed, sent and decided not to say, and the rule or lesson it named as the reason. Its answers come from this record.

The admin can also ask the bot itself, in their own chat. It answers from the same records. The inspector is for a second opinion that isn't the bot judging itself.

It is not the bot. It has its own conversation, and never writes in a project's groups.
