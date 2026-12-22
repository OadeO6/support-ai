# Setting up a project

**Agreed:** everything is set up on the dashboard.

## Users and people

| | User | Person |
|---|---|---|
| **What** | Someone who can sign in to the dashboard | Someone in one project |
| **Has** | A name and a short description | A name, a description, and whether they are a team member |
| **Can be linked to** | People in several projects | A user, a WhatsApp number, or both |

Linking a number lets the bot recognise that person anywhere it sees them. It doesn't let the bot message them. That needs their private chat to be registered as an interface.

## Steps

1. **Someone creates an account**, with an email and password, and then **a project**. They become its admin and its first person automatically.
2. **They link their own person to their WhatsApp number**, so the bot recognises them.
3. **They register an interface**, such as their own private chat.
4. **The project can now be published.** That needs at least one interface besides the [terminal](interfaces.md#the-terminal), which every project has from the start. Before publishing, the admin can already teach the bot and ask it questions there.
5. **They add other people**, with a description, a number, whether they are a team member, and a link to a dashboard user if they have one.
6. **They add more interfaces**, such as the support group. Each has its own [instructions](instructions/README.md): what it is, what should happen there and the rules.

A private chat is added by the person's number. For a group, the bot's number is first added to it in the chat app, and the admin then picks it from the list of groups the bot is in. Until then, the bot ignores everything in it.

A new project can start from an existing one. That copies the instruction set, but not people, chats, issues or history. The admin picks which lessons to bring.
