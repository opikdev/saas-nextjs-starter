# 006. Keep teams in our own tables

- **Status**: accepted
- **Context**: Notes, plans, and payments all belong to a team. Better Auth has an organization plugin, but in December 2026 two owners who left at the same moment could leave a team without one.
- **Decision**: Keep `teams`, `members`, and `invitations` in our own schema, with two roles, owner and member. Changes to owners lock the team first. Invitations belong to a confirmed email address, not to a secret link.
- **Consequences**:
  - One query checks the session's user, their team, and its plan.
  - A forwarded invitation email gives nobody else access. The person must sign up with the invited address.
  - More roles, or permissions per role, are changes to `src/features/teams/member.ts`.
