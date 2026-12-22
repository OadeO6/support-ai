# WhatsApp simulator

**Agreed:** before connecting real WhatsApp, we build a simulated one. It looks and works like normal WhatsApp, except that one person can create many users and write as any of them.

## How it fits

- It is a separate web app with its own users, groups and messages. The bot joins as one more phone number.
- A test project links to simulator groups and chats exactly as a real project links to WhatsApp ones: some people are registered as team members, some groups as a support group, some private chats as interfaces.
- It connects through its own [chat adapter](chat-adapters.md), so the bot can't tell the difference. It replaces `./support practice` for testing. The owner's chat, `./support chat`, stays.
- It can be opened only over Tailscale, because anyone who opens it can write as anyone.

## Identities

- Each has a name and a number, like a real WhatsApp user. Nothing marks them as team or not.
- Each has its own chats and message history.
- You choose which identity to use **for each message** you send, to a group or a person.

## What it copies from WhatsApp

Groups, private chats, replies to a message, @tags, reactions, photos, PDFs, voice notes, and editing or deleting a message. Calls, status, polls and disappearing messages are left out.

The screen looks like WhatsApp Web, and two chats can be open side by side.

## Using it from code

Everything a person can do on the screen can also be done through its API. It is a normal app, not a set of test scripts, so the developer can run any conversation they want and watch what the bot does.
