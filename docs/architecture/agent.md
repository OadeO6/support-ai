# The agent

**Agreed:** the bot looks things up and uses tools, skills and context together before acting. ([ADR 0005](../adr/0005-small-agent-loop-with-tools-and-skills.md)) The details below are proposed.

For each message, the agent looks up what it needs, then acts. Its work is limited to a few steps per message.

## Context: what it always sees

- The project, and the interface's purpose and rules
- The message, the message it replies to and recent chat
- The sender, their role and area council
- Their open issues, and the issue being discussed
- A short description of how the organisation works
- Names and descriptions of the available skills

Everything else is fetched when needed. This keeps calls small and saves allowance.

## Tools: what it can do

| Look things up (free to use) | Make changes (checked by code) |
|---|---|
| `search_issues` | `create_issue` |
| `get_issue` (with its memory) | `update_issue` (details, status, assignee) |
| `open_reference` (a message, file, lesson or issue) | `update_issue_memory` (add, replace or close items) |
| `find_person` | `add_blocker`, `clear_blocker` |
| `search_lessons` | `request_approval` |
| `load_skill` | `send_message` (ask, tag or reply) |
| `read_attachment` | `attach_file` (to an issue) |
| | `link_issues` (duplicate, shared cause, similar) |
| | `ask_admin` |
| | `schedule_follow_up` |
| | `save_lesson`, `forget_lesson` |

Each run is locked to one project by code. The agent never chooses the project, so it can't reach another project's data. It is offered only the tools that its interface allows.

Before any change, code checks that the issue exists, that this person may do it, and that required approvals are in place. There is deliberately no approve tool. An approver's reply is handled by code. ([ADR 0002](../adr/0002-ai-proposes-code-decides.md))

If the agent calls no tool that sends a message, it stays quiet.

## Skills: how it knows what to do

A skill is a folder with a `SKILL.md`: a name, a description of when to use it, and instructions. The agent sees only the description until it needs the rest. Each playbook is a skill, and so are general jobs such as teaching or writing a case summary.

| Kind of knowledge | Level | Kept as | Changed by |
|---|---|---|---|
| General skills | Application | Skill files | Whoever maintains the application |
| Playbooks | Project | Skills stored with the project | The project's team |
| [Memory](memory.md) | Project, interface, person, issue | Database | The bot, as it learns |
| [Playbooks](../product/playbooks.md) the bot wrote | Project | Database | The bot, as it learns |
| Permission rules and guardrails | Both | Database, enforced by code | Admins, after confirming |

What is loaded when is in [memory](memory.md#the-levels).
