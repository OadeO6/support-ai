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

1. **The owner opens the link that `support web` prints**, creates the first account, and then **a project**. Everyone else gets a link from an admin, so nobody can sign up by themselves. They become its admin and its first person automatically.
2. **They link their own person to their WhatsApp number**, so the bot recognises them.
3. **They register an interface**, such as their own private chat.
4. **The project can now be published.** That needs at least one interface besides the [web and terminal](interfaces.md#web-and-terminal), which every project has from the start. Before publishing, the admin can already teach the bot and ask it questions there.
5. **They add other people**, with a description, a number, whether they are a team member, and a link to a dashboard user if they have one.
6. **They add more interfaces**, such as the support group. Each has its own [instruction set and rule set](instructions/README.md).

A private chat is added by the person's number. For a group, the bot's number is first added to it in the chat app, and the admin then picks it from the list of groups the bot is in. Until then, the bot ignores everything in it.

A new project can start from an existing one. That copies the instructions, but not people, chats, issues or history. The admin picks which lessons to bring.

## Settings

A few values that code itself obeys. All have defaults, so nobody has to fill them in. The bot can include a change to them in a draft, for example when the admin says "don't disturb us at night".

| Setting | Default |
|---|---|
| **Time zone** | UTC, until one is set |
| **Quiet hours**, for the project and for one interface if it differs | None |
| **Where the bot tells the team what it learned** | The admin's own interface |
| **Who may agree to something risky it learned** | The admin |
| **When it looks back over the day** | 10pm |
| **How often it looks over open issues that may be forgotten** | Every 30 minutes |
