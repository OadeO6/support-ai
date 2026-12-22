# Projects

**Agreed**

The application holds projects. A project is a container for everything about one team or event, and is isolated from other projects by default. This camp is the first project. A different team or event would be another.

| Belongs to a project | Belongs to the application |
|---|---|
| Interfaces, including admin ones | Connections to chat apps |
| People and their roles | AI accounts |
| Issue board and issues | General skills |
| Playbooks, rules and guardrails | Guardrails for every project |
| Lessons, memory and history | General lessons on being a good assistant |

- Learning happens mainly in a project, so the bot comes to understand that operation better.
- A project must have at least one registered interface to be published. It can be on any supported chat app.

**Proposed**

| State | Meaning |
|---|---|
| Draft | Being set up. The bot does not take part |
| Published | Live. Needs at least one registered interface |
| Paused | Everything is kept, but the bot is silent |
| Archived | Finished, read-only |

- Ask for an admin interface before going active too, because without one the bot has nobody to ask when unsure.
- Nothing moves from a project to the application by itself. A general lesson must contain no project details, and the application owner must accept it.
