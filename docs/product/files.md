# Files

**Agreed:** people send receipts, images and PDFs, and the bot must handle them. This mostly happens in the group. Reading voice notes comes later.

**Proposed**

> **Ada:** I paid on Friday but I haven't got my camp ID *(PDF receipt)*
> **Bot:** Thanks Ada, I've opened #042 and added your receipt. Which area council are you with?
> **Ada:** Ikeja
> **Bot:** Thanks, that's everything for #042.

- Files are attached to the issue on the board, so engineers don't have to search the chat.
- For a voice note, the bot saves it to the issue for the team and asks the person to type the main details.
- If a photo is unreadable, it asks for a clearer one.
- It doesn't repeat payment details in the group.
- A receipt is evidence for the team. The bot never declares a payment confirmed because of one.

How this works is in [media](../architecture/media.md). A private form for confidential details is planned for [later](later.md).
