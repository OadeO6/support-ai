# Product

What the bot does. Words such as issue, blocker and lesson are defined in the [glossary](../../GLOSSARY.md).

| File | Covers |
|---|---|
| [projects.md](projects.md) | What a project is and what belongs to it |
| [setting-up.md](setting-up.md) | Creating a project, its people and its interfaces |
| [instructions/](instructions/README.md) | How a project tells the bot what to do, so results are predictable |
| [access.md](access.md) | Who is who |
| [interfaces.md](interfaces.md) | Which chats the bot may use, and the rules for each |
| [message-handling.md](message-handling.md) | Understanding messages and asking submitters for details |
| [files.md](files.md) | Receipts, images and PDFs |
| [similar-issues.md](similar-issues.md) | Spotting duplicates and using past cases |
| [issue-board/](issue-board/README.md) | What an issue contains, statuses, assigning and the log |
| [dashboard-design.md](dashboard-design.md) | Design brief for the web dashboard: sitemap, page flow and key pages |
| [approvals.md](approvals.md) | Getting a go-ahead from heads and leaders |
| [guidance.md](guidance.md) | Asking an admin when unsure |
| [playbooks.md](playbooks.md) | What the bot learns for each kind of issue, and how it grows |
| [learning.md](learning.md) | How it learns and improves |
| [asking-why.md](asking-why.md) | Asking the bot what it did and why |
| [group-behaviour.md](group-behaviour.md) | When to speak, follow up and summarise |
| [later.md](later.md) | Ideas kept in mind but not in the MVP |

## The problem

People buy tickets for the camp and report problems in a group chat, for example "I paid but got no camp ID". Today:

1. Nobody can easily see which issues are open, waiting or finished.
2. Reports often lack the details needed to fix them, so engineers stop to ask.
3. Some fixes need a go-ahead from heads or leaders, which is hard to chase in a busy group.
4. The team solves the same kinds of problem repeatedly without an easy way to look back.

## What the bot is for

**It assists the team. It does not resolve issues or make final decisions.** For the MVP it:

- asks submitters for the details an engineer will need
- finds similar past issues and points the right team member to them
- reads images and PDFs
- keeps the issue board up to date from the conversation
- follows up on issues that have gone quiet
- asks an admin when it is unsure
- learns how the team works, so nobody has to repeat small instructions

## Not in the MVP

- Fixing issues, or looking things up in the ticket platform
- Enforcing AI providers' terms in code

Everything about our camp lives in one [project](projects.md). The application itself stays general, so other teams and events can have their own.
