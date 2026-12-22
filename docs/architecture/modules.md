# Modules

**Agreed:** the parts are modular and not coupled, so one can be improved without breaking another. The issue board, for example, stands on its own, and the agent works on it through tools. ([ADR 0007](../adr/0007-separate-modules-in-one-application.md))

**Proposed**

| Module | Owns | Others use it to |
|---|---|---|
| **Projects** | Projects, people, roles, settings | Find who someone is and what they may do |
| **Interfaces** | Registered chats, their purpose and rules, [chat adapters](chat-adapters.md) | Receive and send messages |
| **Issue board** | Issues, blockers, assignees, logs | Create, change, search and show issues |
| **Approvals** | Requests, answers, permission rules | Ask for a go-ahead and check whether it was given |
| **Knowledge** | Playbooks, lessons, issue memories and references, guardrails | Look up and save what was learned |
| **Media** | Files and the text taken from them | Read an image or PDF |
| **Agent** | Running the AI with context, tools and skills | Handle a message or a background job |
| **AI accounts** | Logins, limits, switching | Make a model call |
| **Scheduler** | Jobs and due times | Run something later |

## Rules between modules

- Each module owns its data. Others go through its public functions and never read its tables.
- A module announces what happened, such as "issue resolved", and others may react. The board doesn't know that an issue memory gets completed.
- Agent tools are thin wrappers around those same public functions. The board's web page uses them too, so the same checks apply everywhere.
- Every module works within one project at a time.
- Each can be tested alone, with stand-ins for the rest.

## Example

An engineer writes "#042 is sorted".

1. **Interfaces** recognises the team group and passes on the message.
2. **Agent** understands it and calls the board's `update_issue` tool.
3. **Issue board** checks the change, marks it resolved, logs it and announces "issue resolved".
4. **Scheduler** cancels its follow-ups. **Knowledge** completes the issue memory.

Replacing the board's page, or the board itself, changes nothing in steps 1 and 2 as long as its functions stay the same.
