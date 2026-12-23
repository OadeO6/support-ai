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

As built:

| Look things up | Make changes (checked by code) |
|---|---|
| `search` (issues, what it learned, messages) | `create_issue`, `update_issue`, `update_memory` |
| `open` (an issue, message, file, playbook, document, the board or its whole memory) | `send_message`, `react` |
| `my_records` (what it did and why, only in the admin's own chat) | `learn`, `confirm_learning` |
| | `wake_me`, `cancel_wake_up` |
| `read_skill` (how to do something well) | `leave_question` (only when looking back), `tell_admin` (not when alone with the admin) |
| | `draft_instructions`, `show_draft`, `finish_draft` (only alone with the admin) |

Each run is locked to one project by code. The agent never chooses the project, so it can't reach another project's data. It is offered only the tools that its interface allows.

Before any change, code checks that the issue exists, that this person may do it, and that required approvals are in place. There is deliberately no approve tool. An approver's reply is handled by code. ([ADR 0002](../adr/0002-ai-proposes-code-decides.md))

If the agent calls no tool that sends a message, it stays quiet.

## Skills: how it knows what to do

A skill is a folder with a `SKILL.md`: a name, a description of when to use it, and instructions. The agent sees only the description until it needs the rest. Each playbook is a skill, and so are general jobs such as teaching or writing a case summary.

**As built:** general skills are folders in `skills/`, in the [common format](https://agentskills.io/specification). `where: admin` keeps one to the interfaces where the bot is alone with the admin. The bot sees each description, and reads the rest with `read_skill`. What it read stays in the conversation in full until that is shortened. The first is `write-instructions`.

**A skill gives a goal, a way of thinking and a test for being finished.** It isn't a script or a list of questions, because the bot should reason about the case in front of it.

| Kind of knowledge | Level | Kept as | Changed by |
|---|---|---|---|
| General skills | Application | Skill files | Whoever maintains the application |
| Playbooks | Project | Skills stored with the project | The project's team |
| [Memory](memory.md) | Project, interface, person, issue | Database | The bot, as it learns |
| [Playbooks](../product/playbooks.md) the bot wrote | Project | Database | The bot, as it learns |
| Instruction sets and rule sets | Project | Database, with older versions | The admin. The bot only drafts |

What is loaded when is in [memory](memory.md#the-levels).
