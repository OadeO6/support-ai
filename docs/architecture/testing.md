# Testing

- **Terminal chat:** an adapter for trying the bot without a real chat app.
- **One test set for all adapters:** every adapter must pass the same checks, including the fallbacks for what it doesn't support.
- **Message replay:** sample group messages with the expected changes and replies for each. Run after every prompt or playbook change.
- **Fake AI:** Pi's built-in fake provider, for tests that shouldn't use a real account.
- **Isolation:** checks that one project can never see another's data, and that unregistered chats are ignored.
- **Learning:** checks that a one-time go-ahead doesn't become a rule, and that a correction changes what happens next time.
- **Chat app surprises:** a group changing its ID, an anonymous admin replying "approve", and messages arriving after downtime.
- **Compaction:** after shortening a conversation, the bot still knows who is waiting for what.
- **Pages:** a real browser presses the buttons, against a made-up project in memory. `node tests/dashboard/sample.ts 4799` opens the same project to look at.
- **Fake clock:** lets tests check reminders without waiting.
