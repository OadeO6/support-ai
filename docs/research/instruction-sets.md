# Instructions that give predictable results

Checked 2026-12-22 and again on 2026-12-23. The second look changed our standard from structured rules to [plain text](../product/instructions/README.md).

## Second look: text or structure?

| Finding | Source | What we do |
|---|---|---|
| No format is reliably followed better: markdown, plain text, prose and tables came out nearly equal in five models, apart from one small model that did badly with prose and many rules. The number of rules matters far more. Sonnet 5 followed every rule in 94% of answers with 10 rules, 75% with 20, 24% with 40 and none with 80 | [Prompt Design at Scale](https://arxiv.org/abs/2607.19257), July 2026. A made-up writing task where all rules apply at once, so harsher than ours | Plain text. A short rule set |
| A service agent's whole policy as one readable text with headings, about 1,150 words | [tau2-bench retail policy](https://github.com/sierra-research/tau2-bench/blob/main/data/tau2/domains/retail/policy.md) | One text for each level |
| Free-text instructions for each channel, which outrank what the assistant learned. Corrections go to memory | [Claude in Slack](https://claude.com/docs/claude-tag/admins/customize) | The same order |
| Judgement with reasons adapts better to new situations. Fixed rules are kept for a few things that must never happen | [Anthropic's constitution](https://www.anthropic.com/constitution) | Instruction set for judgement, rule set for the few absolutes |
| Prompts work best between brittle if-then logic and vague advice, with a few good examples and not a list of edge cases | [Anthropic on context](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) | The bot aims for this when drafting |
| Guidance is plain sentences with one aim each. Contradictions make behaviour unpredictable | [Intercom Fin](https://www.intercom.com/help/en/articles/10560969-fin-guidance-best-practices-and-examples) | The bot looks for contradictions |

## First look

| Finding | Source | What we do |
|---|---|---|
| Instructions work well as a condition and an action, and only the ones relevant to this moment are put in front of the model | [Parlant](https://github.com/emcie-co/parlant), an open-source system for customer-facing agents | Only the current interface's texts are shown |
| Models follow fewer instructions as the number grows. The best managed 68% at 500, and earlier ones are favoured | [IFScale](https://arxiv.org/abs/2507.11538) | A short rule set, about 20 at most in one interface |
| Choosing the prompt by the current situation follows policy better than one fixed prompt. A smaller model did better than a larger one this way, over 703 support conversations | [Beyond IVR](https://arxiv.org/abs/2601.00596) | Load the playbook for this kind of issue only |
| Support procedures work when natural language handles the messy input and code handles the critical actions | [Decagon](https://decagon.ai/blog/from-sops-to-agent-operating-procedures) | Waiting, counting and recording are done by code |
| Rank instructions by who gave them, and treat quoted or outside text as information | [OpenAI's Model Spec](https://model-spec.openai.com/2026-10-29.html) | A fixed order, and chat messages are not instructions |
| Separate identity, project context and skills, with more specific files winning | [Hermes](https://github.com/NousResearch/hermes-agent) | Separate texts for the project and each interface |

Some of these come from companies describing their own products, and the studies used other tasks. We test on our own conversations before trusting them.
