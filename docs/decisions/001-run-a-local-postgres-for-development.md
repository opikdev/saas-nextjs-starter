# 001. Run a local Postgres for development

- **Status**: accepted
- **Context**: Needing Docker, a settings file, and a separate migration step slows down a first run. Coding tools that open several copies of a project need one command that doesn't collide with the other copies.
- **Decision**: `pnpm dev` and the tests start real Postgres 18 from the `embedded-postgres` package. Each folder gets its own data in `.data/postgres` and a random port. `DATABASE_URL` still selects another server.
- **Alternatives**: PGlite is smaller, but serves every connection from one session, which gives wrong results with a connection pool.
- **Consequences**:
  - Development, tests, and production run the same database engine and permissions.
  - Installing downloads about 120 MB on a Mac. The production image leaves it out.
  - The package's versions are all tagged beta, so `package.json` pins an exact one.
