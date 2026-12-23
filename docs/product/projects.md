# Projects

**Agreed**

The application holds projects. A project is a container for everything about one team or event, and is isolated from other projects by default. This camp is the first project. A different team or event would be another.

| Belongs to a project | Belongs to the application |
|---|---|
| Interfaces, including admin ones | Connections to chat apps |
| People and their roles | AI accounts |
| Issue board and issues | General skills |
| Instruction sets, rule sets and skills | What code makes sure of in every project |
| Lessons, memory and history | General lessons on being a good assistant |

- Learning happens mainly in a project, so the bot comes to understand that operation better.
- Every project comes with a [web and a terminal interface](interfaces.md#web-and-terminal), where its admin talks to the bot. They can't be removed.
- A project must also have at least one registered chat to be published. It can be on any supported chat app. Web and terminal alone are not enough.

**Proposed**

| State | Meaning |
|---|---|
| Draft | Being set up. The bot works only in web and terminal |
| Published | Live in every registered chat. Needs at least one besides web and terminal |
| Paused | Everything is kept. The bot works only in web and terminal, and reads nothing elsewhere |
| Archived | Finished, read-only |

- Ask for an admin interface before going active too, because without one the bot has nobody to ask when unsure.
- Nothing moves from a project to the application by itself. A general lesson must contain no project details, and the application owner must accept it.
