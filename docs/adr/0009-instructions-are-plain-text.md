---
status: accepted
date: 2026-12-23
---

# Instructions are plain text, in two parts

The admin guides the bot with an instruction set, which is a complete text in their own words, and a separate rule set for what must always or never happen. The project has both, and so does each interface. Code numbers paragraphs behind the scenes, so every action can still name the words it rests on.

This replaces our first standard: briefs, rules with *When / Do / Unless / Strength*, guardrails, timings and examples as separate documents. The owner had asked for a text from the start. The structured version made writing instructions feel like filling in forms, and led to screens they rejected.

## Considered options

- **Structured rules.** Easier for code to check, and we expected them to be followed better. [Research](../research/instruction-sets.md) doesn't support that: how many rules there are matters much more than how they are written.
- **One text for everything.** Simplest, but the few things that must hold get lost among advice, and can't be ranked above it.

## Consequences

- We can't check a text for a missing part. The bot looks for gaps and contradictions while drafting instead.
- A few values that code itself obeys, such as quiet hours, become ordinary settings.
- The camp's conversations must be replayed with a real AI after the change, because they were passed with the structured version.
