# Technical base

**In use from 2026-12-22.** Chosen for speed now, without blocking what comes later.

| Part | Choice | Why |
|---|---|---|
| **Language** | TypeScript on Node 24 (long-term support) | Pi needs 22.19 or newer. Installed only for this project, so the Node 20 used by others is untouched |
| **Agent** | `pi-agent-core` and `pi-ai` | [ADR 0005](../adr/0005-small-agent-loop-with-tools-and-skills.md) |
| **First chat app** | WhatsApp normal number, with `baileys` | The group is already there, and nobody will move during the camp |
| **Testing chat** | Terminal | Try it without touching the real group |
| **Database** | SQLite, one file, with its built-in text search | Nothing else to run, easy to back up, plenty for one team |
| **Knowledge** | Markdown documents per project | People can read and edit them, and so can the AI |
| **Files** | A folder on the server now, Cloudflare R2 once we have an account | Same functions either way |
| **PDFs** | `unpdf` with `@napi-rs/canvas`, for page images and text | Installs only in this project. Runs in a separate worker with a time and memory limit, because files come from strangers |
| **Dashboard** | `hono` serves it from the same application. The pages are React with [shadcn](https://ui.shadcn.com) components, in `web/` | The owner asked for shadcn. The pages take their types from the server's own code, so the two can't drift apart |
| **Running it** | One service on the current server, restarted automatically | Ready now |

All the libraries above are free to use, under MIT. `unpdf` includes Mozilla's PDF.js (Apache 2.0).

## Why SQLite and not Postgres

Postgres was suggested earlier. SQLite is quicker to set up and has less to go wrong during a live event. Each module keeps its database code to itself, so moving to Postgres later, when there are more projects or servers, changes those parts only.

## Code layout

```
src/
  projects/      people, interfaces, settings
  interfaces/    standard messages, and adapters: whatsapp, terminal
  board/         issues, tags, log
  knowledge/     guide, lessons, past cases
  media/         files, PDFs
  agent/         context, tools, running Pi
  accounts/      AI logins, limits, switching
  dashboard/     what the web pages ask for: signing in, issues, live changes
web/             the web pages
  src/features/  one folder for each part: issues, entry, shell
  src/components/ what several parts use, with shadcn's in ui/
projects/camp/   guide.md, lessons.md, skills/, people and interface settings
tests/           sample conversations and checks
```

`projects/camp/` holds everything about our camp. `src/` knows nothing about it. Phone numbers, logins and keys are kept out of the repository.

## This server

Checked 2026-12-22.

- Other projects run here, so the bot gets its own folder, service and port, and nothing of theirs is changed.
- 30 GB of disk is free (91% used). Old files must be moved or limited before that becomes a problem.
- The dashboard needs a web address the team can open on their phones. That means a subdomain, added to whatever already serves ports 80 and 443. Until then it can be reached over Tailscale.

## WhatsApp details

Checked in the `baileys` 7.3.0 package:

- It can ignore chats before processing them, so unregistered chats never reach our code.
- It gives both IDs for a person when WhatsApp uses two, so we can match them to one person.
