# Instructions that give predictable results

Checked 2026-12-22.

| Finding | Source | What we do |
|---|---|---|
| Instructions work well as a condition and an action, and only the ones relevant to this moment are put in front of the model | [Parlant](https://github.com/emcie-co/parlant), an open-source system for customer-facing agents | Rules have *When* and *Do*. Only the current chat's rules are shown |
| Models follow fewer instructions as the number grows. The best managed 68% at 500, and earlier ones are favoured | [IFScale](https://arxiv.org/abs/2507.11538) | About 20 rules for each interface, most important first |
| Choosing the prompt by the current situation follows policy better than one fixed prompt. A smaller model did better than a larger one this way, over 703 support conversations | [Beyond IVR](https://arxiv.org/abs/2601.00596) | Load the playbook for this kind of issue only |
| Support procedures work when natural language handles the messy input and code handles the critical actions | [Decagon](https://decagon.ai/blog/from-sops-to-agent-operating-procedures) | Waiting, counting and recording are done by code |
| Tie each step to a clear action, cover the unusual cases, and layer guardrails | [OpenAI's agent guide](https://openai.com/business/guides-and-resources/a-practical-guide-to-building-ai-agents/) | *Do* is one action. *Unless* covers exceptions |
| Rank instructions by who gave them, and treat quoted or outside text as information | [OpenAI's Model Spec](https://model-spec.openai.com/2026-10-29.html) | A fixed order, and chat messages are not instructions |
| Separate identity, project context and skills, with more specific files winning | [Hermes](https://github.com/NousResearch/hermes-agent) | Separate documents, and the interface's rules beat the project's |

Some of these come from companies describing their own products, and the studies used other tasks. We test on our own conversations before trusting them.
