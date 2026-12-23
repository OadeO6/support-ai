# Playbooks

A playbook is a skill for handling one kind of issue. It is the main thing the bot learns, and it gets better with each case. On the dashboard it is simply called a **skill**.

**Agreed:** the bot writes and improves its own playbooks by watching the team, asking when unsure, and seeing what worked. The admin's own instructions always come first, and the bot never edits them.

**Built and tested** on 2026-12-22. Reading, correcting and locking them from the dashboard comes with the dashboard.

## How one grows

| Case | What happens | What the playbook gains |
|---|---|---|
| **1st** missing camp ID | The bot knows nothing. The lead says "we need her payment reference" | Ask for the payment reference |
| **3rd** | Tunde also asks for the email used to register | Ask for both, in one message |
| **5th** | It takes two days because the payer's name was different | Compare the names on the receipt early |
| **6th** | The same again, and it needed a leader's approval | A different payer usually needs approval |
| **10th** | The bot asks for everything at once, spots the name, adds the approval tag and suggests Tunde | The team only has to fix it |

## What it contains

| Part | Example |
|---|---|
| **When it applies** | Someone paid but has no camp ID |
| **Ask for** | Payment reference and registration email, together |
| **Check first** | Is the payer's name the same as the camper's? |
| **Usual causes and fixes** | Different payer: Tunde corrects the name and reissues |
| **Who usually handles it** | Tunde |
| **Approval** | Needed if the payer is someone else |
| **Mistakes to avoid** | Don't ask for the receipt again if it is already in the chat |
| **Cases** | #31, #42 |

## Rules

- A playbook has the same name as the [label](issue-board/issue.md#labels) of the issues it is for.
- The bot must open the playbook for a kind of issue before handling one.
- If a step turns out wrong or missing, it corrects that step, straight away if it can.
- It fixes the playbook it used before starting a new one. One playbook covers a kind of issue, not one case.
- Each step remembers where it came from, and how many issues it was used on that ended well. New steps are used at once but marked as new until they have worked a few times.
- Names of submitters and details of their cases stay out. Only issue numbers are kept.
- The admin can read any playbook, correct it, or lock it.

The same format is used for other skills, such as using a [connection](../architecture/connections.md).
