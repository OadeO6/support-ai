# Legal

Findings so far are in [providers/](../providers/README.md).

## Before shipping: which AI accounts and models are allowed

**Remind the owner of this before the bot goes live or is given to anyone else.** Put off on 2026-12-22, on the owner's decision, so development can go on.

During development, the bot may use the owner's own Claude and ChatGPT logins. Before shipping:

- [ ] Decide which accounts and models the shipped bot may use, and who may change them
- [ ] Settle the Claude login. Pi's version signs in as if it were Claude Code. Anthropic tells developers of products to use an API key, and doesn't allow products to offer Claude login or store its credentials ([terms](https://code.claude.com/docs/en/legal-and-compliance)). Its [help article](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan) is reported to say third-party app use still counts towards plan limits, so read it in full
- [ ] Do the same for ChatGPT and GitHub Copilot
- [ ] Enforce the decision in code: a list of allowed accounts and models, checked when signing in and before each call, with development-only logins refused once a project is published
- [ ] Remove the development logins from the server

## Provider terms

- [ ] Ask OpenCode: may Go power a small bot that tracks issues in one group?
- [ ] Ask OpenAI the same, and whether a personal cloud server counts as locally hosted
- [ ] Read MiniMax's full terms, and ask whether a small bot is allowed on the plan
- [ ] Re-check all provider terms before launch

## Privacy

- [ ] Tell group members that a bot reads messages and that an AI provider processes them
- [ ] Decide how long to keep issues, receipts and messages, and who can see them
- [ ] Get agreement before importing past chats to seed the history
- [ ] Check which data protection law applies to attendees' details

## Our code

- [ ] Decide whether this project will be open source, since OpenAI's route depends on it
- [ ] Add licence notices for any code we copy
