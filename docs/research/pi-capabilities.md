# Pi: sub-agents, scheduled jobs and skills

Checked 2026-12-22 by reading the source and docs of Pi 1.11.0, commit `0e3a2b5`. Nothing was run.

## Pi is several packages

| Package | What it adds | Sub-agents | Scheduled jobs |
|---|---|---|---|
| `pi-ai` (chosen) | Model calls and account logins | No | No |
| `pi-agent-core` (chosen) | An agent that keeps working with tools until done | Not built in. One agent can be wrapped as another's tool | No |
| `pi-durable` | Saved work that survives a restart | Yes, with documented examples | Saved timers that can wait until a set time. No repeating cron schedule found |
| `pi-coding-agent` | The full coding assistant | Left out on purpose. An example add-on runs each one as a separate process | None found |
| `pi-mcp` | Connects to outside tools over MCP | Not applicable | Not applicable |

All need Node 22.19 or newer.

## Main constraint

`pi-durable` has the most of what was asked for, but it is marked **experimental** and says its API "changes without notice between releases".

## Ways to get scheduled jobs

| Option | For | Against |
|---|---|---|
| **Due times in our database** (chosen) | Survives restarts, small, no AI needed | We write it, including avoiding duplicate sends |
| `pg-boss` (MIT) | Ready-made saved jobs and repeating schedules | Needs Postgres, which isn't confirmed |
| `croner` (MIT) | Very simple repeating schedules | Runs in memory, so jobs due during downtime are missed |
| `pi-durable` | Saved timers and sub-agents together | Experimental, and a second place where state lives |
| Hermes | Built-in cron that delivers to any chat app | Brings the whole assistant |

## Ways to get sub-agents

| Option | For | Against |
|---|---|---|
| **None for now** (chosen) | Simple, cheap, easy to test | Long investigations aren't handled |
| `pi-agent-core`, wrapping an agent as a tool | Small step from `pi-ai` | We handle failures and restarts |
| `pi-durable` | Handles restarts and stopping | Experimental |

Every sub-agent makes its own model calls, so it uses the same subscription limits faster, replies take longer, and there is more to check.

## Skills

Skills are built into `pi-coding-agent`, not `pi-ai`. We found no skill loading in `pi-agent-core`. The format is a [shared standard](https://agentskills.io/specification) of plain folders and text files, so we would write a small loader and keep the same format.

## Memory

Pi has no memory layer that we found. See [how Hermes does it](hermes-learning.md#where-it-keeps-memory) and [our design](../architecture/memory.md).

## Conclusion

Use `pi-ai` for accounts and, since the bot now needs to look things up before acting, `pi-agent-core` for the agent loop. Write scheduled jobs ourselves and use no sub-agents for now. See [ADR 0005](../adr/0005-small-agent-loop-with-tools-and-skills.md) and [background work](../architecture/background-work.md).

## Sources

- [Pi packages](https://github.com/badlogic/pi-mono/tree/main/packages)
- [pi-durable](https://github.com/badlogic/pi-mono/tree/main/packages/durable)
- [Hermes Agent](https://github.com/NousResearch/hermes-agent)
