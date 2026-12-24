---
name: add-feature
description: Add a feature that people see and that saves data, from the database table to the page. Use whenever a request adds a new kind of thing to the app, such as projects, tasks, or comments, or a new page with its own data.
---

# Add a feature

`notes` is the example for every step. Read its files first, and copy their shape. These steps call the new feature `projects`.

1. **Table.** Add it to `src/db/schema.ts` with `id()`, `teamId()`, timestamps, and an index that starts with the team. Then run `pnpm db:generate --name add_projects`, and read the SQL it wrote.
2. **Input.** Describe valid input in `src/features/projects/schema.ts`.
3. **Data.** Write the queries in `src/features/projects/data.ts`, starting with `import 'server-only'`. Every function takes the team's ID, calls `requireMember(teamId)`, or `requireOwner(teamId)` for what only owners may do, and filters by `team.id`. Page lists that can grow.
4. **Plan limit, if there is one.** Add it to every plan in `src/lib/plans.ts`. Lock the team, count, then insert, as `createNote()` does. Mention it on the billing page, in the pricing on `src/app/page.tsx`, and in `docs/payments.md`.
5. **Actions.** Write the Server Actions in `src/features/projects/actions.ts`. Anyone can call them with any input, so wrap IDs in `String()` and check the rest with the schema.
6. **Pages.** Add them in `src/app/(app)/t/[team]/projects/`, and a link in `src/app/(app)/t/[team]/layout.tsx`. Read `params` and data inside `<Suspense>`. For what can't be undone, use `ConfirmButton`, as `delete-note.tsx` does. If a form has a choice, such as a status, give its `<select>` a `key` with the saved value. Otherwise React resets it to the old choice after a save, and the next save undoes the change.
7. **Tests.** Copy `test/integration/notes.test.ts`. Keep its tests for people outside the team and for reaching a row through another team. Add a browser test in `e2e/` with `createAccount()`, `createTeam()`, and `expectAccessible()`.
8. **Demo data.** Add a row or two in `src/db/seed.ts`. It only runs when there's no demo account, so stop `pnpm dev`, delete `.data`, and start it again. That also applies the migration. `pnpm test:e2e` starts `pnpm dev` once with the same `.data`.
9. **Check.** Run `pnpm verify`, then `pnpm test:e2e`. Then use the page in `pnpm dev`, at phone width too.
10. **Docs.** Add the folder to the table in `docs/architecture.md`, and a line under `## [Unreleased]` in `CHANGELOG.md`.
