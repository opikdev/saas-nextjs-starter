# 007. Put the team in the address

- **Status**: accepted
- **Context**: People can be in several teams. Saving the current one in the session or a cookie mixes them up when two are open in different tabs, and a shared link opens the wrong one.
- **Decision**: Every team page is under `/t/<team ID>/`. Each read and write takes that ID and checks it with `requireMember()` or `requireOwner()`.
- **Consequences**:
  - Links and tabs always show the team they name.
  - Someone outside the team gets "Page not found", the same as for a team that doesn't exist.
  - Addresses contain an ID, not a name. Renaming a team never breaks a link.
