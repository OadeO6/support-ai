# What an issue contains

**Agreed 2026-12-23:** an issue is a clear description in plain words, its attachments, and a flexible list of details. We never decide beforehand which details exist, because the same board must fit any business.

## The same for every business

| Field | Example | Filled in by |
|---|---|---|
| **Number** | #042, counted within the project | Automatic |
| **Title** | Paid, no camp ID | Bot |
| **Description** | What the problem is, in plain words, as it is understood now | Bot. Anyone on the team can edit it |
| **Attachments** | Receipt photo, PDF, voice note to listen to, each with one line saying what is in it | From the messages. The line is the bot's |
| **Reported by** | Ada Obi, in the support group, with a link to the message | From the message |
| **Status** | In progress | Bot or team |
| **Assignee** | Tunde, with any helpers | Anyone on the team |
| **Waiting for** | The payment reference, from Ada, since Monday, asked twice | Bot or team |
| **Labels** | None, one or several, in the project's own words | Bot or team |
| **Urgent** | Yes or no | Team, or the bot when its instructions or skills say so |
| **Needs approval** | A tag. Any team member can remove it or mark it approved | Bot or team |
| **Related issues** | Similar to #031 | The bot links them with one line saying why. The team can add or remove one |
| **Resolution** | Camp ID reissued | Team's words, tidied by the bot |

## The description

- The bot writes it and keeps it true as things become clear.
- It never changes or removes a person's words. It adds what is new after them. Code keeps who wrote each paragraph.
- It can hold a checklist, for example when one report covers eight people.
- The original messages are always one click away.

## Details

A list of a **label** and a **value**, any number of them or none. Examples: "Payment reference: 88213", "Left with a neighbour: No. 14", "Appointment: Tuesday, 10:30".

- Each shows where it came from: a message, a file or a person.
- Someone on the team can confirm one. That shows a small tick with their name. Nothing else is marked.
- Anyone on the team can add, change or remove one. The bot doesn't overwrite a person's edit.
- A detail that is still needed has a label and no value. It is the same thing as an entry under **Waiting for**.
- The bot reuses labels the project already has, and adds a new one only when none fits. Code points out near-copies, such as "Payment ref" and "Payment reference". The admin can rename or merge them.
- Search covers labels and values.

## Labels

They replace the single "type" of our first design. The bot reuses them like detail labels. A [skill](../playbooks.md) for a kind of issue has the same name as its label, which is how the bot finds it.

## Log, memory and notes

- The [log](log.md) records everything that happens to the issue.
- The team can add private notes on the board. The bot takes them into account but never repeats them to submitters.
- The [memory](issue-memory.md) belongs to the AI and isn't shown on the page.
