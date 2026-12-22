# Tools and connections

**Agreed:** the application is built around skills, documents, tools, connections and growing over time.

| | What it is | Example |
|---|---|---|
| **Tool** | One thing the bot can do | Create an issue |
| **Connection** | Access to an outside system, which brings its own tools | Our ticket platform's API |
| **Skill** | Instructions for doing something well, often using tools | Handling a missing camp ID |

**Proposed**

- Each project has its own connections and logins, and other projects can't use them.
- Each interface says which tools may be used there.
- Every tool states whether it only looks things up or makes a change. Changes are always logged, and can be set to need a person's yes.
- Connections use MCP, a common standard for this, where the other system supports it. Pi has a package for it. Otherwise we write a small tool that calls the API.

The first version has the board, messages, files, memory and wake-ups as tools. Outside connections come [later](../product/later.md).
