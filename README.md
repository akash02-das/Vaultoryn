# Vaultoryn

Your financial world, in one vault. The plan is in [docs/PROJECT_BLUEPRINT.md](docs/PROJECT_BLUEPRINT.md).

## Run it

Needs Node 22.12 or newer. PostgreSQL comes with the project, so Docker is not required.

```bash
corepack enable pnpm
pnpm install
cp .env.example .env      # then set BETTER_AUTH_SECRET: openssl rand -base64 32
pnpm db:start             # terminal 1, keep it running
pnpm dev                  # terminal 2, http://localhost:3000
```

Without `SMTP_URL`, verification and reset emails are printed in the `pnpm dev` terminal and saved in `.mail/`.

## API

Swagger UI is at http://localhost:3000/api/docs while `pnpm dev` runs.

1. Run `POST /api/auth/sign-up/email`, then open the verification link printed by `pnpm dev`.
2. Run `POST /api/auth/sign-in/email`. The browser keeps the session cookie (the "Authorize" button is not needed).
3. Try the `/api/v1` endpoints.

To add an endpoint: define its contract in `src/modules/<feature>/contracts.ts`, implement it in
`src/app/api/v1/.../route.ts` with `handle(contract, ...)`, and list the contracts in
`src/lib/api/openapi.ts`. A test fails if routes and documentation differ.

To use Docker instead of `pnpm db:start`: `docker compose up -d && pnpm db:setup`.

## Checks

| Command                       | What it does                                                                                             |
| ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| `pnpm lint`, `pnpm typecheck` | Static checks                                                                                            |
| `pnpm recurring:run`          | Records automatic recurring items that are due, in every vault                                           |
| `pnpm test`                   | Unit and database tests (recreates `vaultoryn_test`)                                                     |
| `pnpm build && pnpm test:e2e` | Browser tests on a production build: flows, accessibility, mobile to desktop (recreates `vaultoryn_e2e`) |

## Changing the database

1. Edit `src/lib/db/schema.ts`, then `pnpm db:generate`.
2. For each new table, add a custom migration (`pnpm exec drizzle-kit generate --custom`) with its
   `GRANT`, `ENABLE` and `FORCE ROW LEVEL SECURITY`, and policy. See `drizzle/0001_security.sql`.
3. `pnpm db:setup`.

## Layout

| Path                    | Contents                                                    |
| ----------------------- | ----------------------------------------------------------- |
| `src/app`               | Routes and pages                                            |
| `src/modules/<feature>` | Business logic and validation, independent of the framework |
| `src/lib`               | Database, authentication, money, email                      |
| `src/components`        | Interface                                                   |

User data is reached only through `withVault` in `src/lib/db/tenant.ts`.

## Licence

[MIT](LICENSE). You are free to use, change and share Vaultoryn.
