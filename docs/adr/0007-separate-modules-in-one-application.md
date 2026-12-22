---
status: accepted
date: 2026-12-22
---

# Separate modules in one application

The issue board, interfaces, knowledge, agent and other parts are separate modules, each owning its data and used only through its public functions. The agent works on them through tools. This lets us improve or replace one without breaking the others.

They run together as one application. Separate services would also keep them apart, but would add deployment, networking and failure handling that a small team doesn't need yet.

## Consequences

- Keeping modules apart takes discipline, so an automatic check should reject one module reaching into another.
- A module can become its own service later, because others already use only its public functions.
- Some simple features touch several modules and need slightly more code.
