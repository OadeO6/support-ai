# Memory for each issue

Checked 2026-12-22. We read the abstracts and the method sections of these papers. Most are tested by their own authors, on different tasks from ours, so they guide the design and don't prove it.

## What we found

| Finding | Source | What we do |
|---|---|---|
| Rewriting a whole memory again and again loses detail. In one test it shrank from 18,282 tokens to 122 in a single step, and accuracy fell from 66.7 to 57.1 | [ACE](https://arxiv.org/html/2510.04618) | Never rewrite the whole memory |
| Small items with IDs, changed one at a time and merged by ordinary code, keep past knowledge | [ACE](https://arxiv.org/html/2510.04618) | Items with IDs, applied by code |
| New facts are handled by choosing to add, update, delete or do nothing | [Mem0](https://arxiv.org/html/2504.19413) | Add, replace, close, or no change |
| Old facts are marked as no longer valid instead of deleted, and each links to its source | [Zep](https://arxiv.org/html/2501.13956) | Replaced items and sources are kept |
| A fixed structure makes missing details visible and gave fewer errors when facts changed. Checking each change matters | [Schema-grounded memory](https://arxiv.org/html/2604.27906v3) | Known kinds, `=?` for unknowns, checks in code |
| Notes with keywords and links to related notes help later recall | [A-MEM](https://arxiv.org/abs/2502.12110) | References with reasons |
| Use the fewest useful tokens, and keep short references that can be opened when needed | [Anthropic](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) | IDs such as `m870` instead of full text |

## What we left out

- **A graph database.** Mem0's own graph version scored only about 2% higher and used about twice the tokens. Simple links between issues are enough for us.
- **JSON for what the AI reads.** We found opinions that it costs more tokens than plain lines, but no solid comparison. We store proper records and show short lines, and can change the format after testing.

## What to test

Whether our models update items correctly, and whether the short format is understood as well as plain sentences.
