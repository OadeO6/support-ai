---
status: accepted
date: 2026-12-22
---

# A small agent loop with tools and skills

The bot has to look things up before it acts: similar past issues, lessons, who someone is. One AI call per message can't do that well, so we give the AI tools and let it take a few steps. We use `@earendil-works/pi-agent-core`, which adds this loop on top of `pi-ai` and can stop a tool before it runs, which is where our checks go. Skills hold guidance and load only when needed.

This extends [ADR 0003](0003-pi-and-typescript.md) and keeps the rule in [ADR 0002](0002-ai-proposes-code-decides.md).

## Considered options

- **One call, one action.** Our earlier idea. Cheapest and easiest to test, but code would have to guess what to look up.
- **`pi-durable`.** Adds saved work and sub-agents, but is experimental.
- **`pi-coding-agent`.** Has skills built in, but comes with file and command-line tools we don't want near a public group.

## Consequences

- Each message may take several AI calls, which uses more allowance. Limit the steps, and sort out chatter before starting the agent.
- We write a small skill loader.
- Tests must check which changes the agent asked for, since the steps can vary.
