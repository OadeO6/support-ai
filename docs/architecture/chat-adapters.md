# Chat adapters

**Agreed:** the bot is not tied to one chat app. Everything specific to an app stays in its adapter, and the rest of the application uses one standard set of operations. Apps don't all support the same things, so the design allows for differences. ([ADR 0001](../adr/0001-chat-platforms-behind-adapters.md))

An adapter is the connection to an app. An [interface](../product/interfaces.md) is one registered chat on it.

## Planned adapters

| Adapter | Good for | Main limits |
|---|---|---|
| **Telegram** | Groups and direct chats | See [telegram.md](../providers/telegram.md) |
| **WhatsApp, normal number** | Our existing groups and direct chats | Unofficial, ban risk. See [whatsapp.md](../providers/whatsapp.md) |
| **WhatsApp, official API** | Direct chats, if we get it set up | Groups of 8 at most. See [whatsapp.md](../providers/whatsapp.md) |
| **Terminal** | Each project's admin. Built, and part of every project | One person, no groups |
| **Simulator** | Trying and testing the bot. See [simulator.md](simulator.md) | Not for real use |

The two WhatsApp adapters are separate, because they connect in different ways, but share the code for things such as tags and formatting. Hermes does the same.

The details below are **proposed**.

## Standard operations

**Every adapter must:** connect, receive messages, send text, and say which chat and which account a message came from.

**These are optional.** Each adapter declares which it supports, and the application uses the fallback when one is missing:

| Operation | If not supported |
|---|---|
| Reply to a specific message | Mention the issue number in the text |
| Tag a person | Write their name |
| Buttons | Ask for a typed answer |
| Send a file | Send a link to the issue board |
| Message someone first | Registration tells the person how to open the chat |
| Send at any time | Use an approved template, or another interface |

The agent never sees these differences. It says "ask Tunde about #042", and the interface module works out how.

## Standard message

**In:** connection, chat, message ID, sender's account, whether the sender's identity is known, text, attachments, message replied to, people tagged, whether the bot was tagged, whether the bot itself sent it, time sent.

**Out:** text, reply to, people to tag, choices, attachments.

## Registered chats only

**Agreed:** code checks every message against the registered interfaces, in both directions. Anything else is dropped before it is stored or reaches the AI, and nothing can be sent to an unregistered chat. The interface also tells the application which project the message belongs to.

## Registering an interface

The steps are the same for every app. The adapter supplies the instructions for its own app.

1. An admin adds the interface to a project, with its purpose, people and rules.
2. The adapter shows what to do, such as adding the bot's number to a group and picking it from a list.
3. The admin confirms the right chat, by its name and members.

If a connection breaks later, the bot tells an admin through another interface.

## People

One person can have an account on several apps, and one app may show the same person under more than one ID. Roles belong to the person, and accounts link to them.
