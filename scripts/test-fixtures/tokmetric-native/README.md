# Native TikTok claim and receipt proof

This is a disposable engineering fixture, not a replacement for GEM's
publishing service. It starts a local-only Postgres 17.6 server, applies DDL
generated from this checkout's Prisma schema, opens two independently
identified database sessions, and uses an injected fake provider. It does not
use any production URL, token, table, fixture user, or TikTok API.

With Node 24, repository dependencies installed, and a non-root account on
Linux, run from the root of this checkout:

```sh
proof="$(mktemp -d)"
cp scripts/test-fixtures/tokmetric-native/*.mjs "$proof/"
node_modules/.bin/prisma migrate diff --from-empty \
  --to-schema-datamodel prisma/schema.prisma --script >"$proof/schema.sql"
(cd "$proof" && npm install --no-save --no-audit --no-fund \
  embedded-postgres@17.6.0-beta.15 pg@8.23.1 && \
  FIXTURE_SCHEMA_SQL="$proof/schema.sql" node --test server-postgres.test.mjs)
```

The suite checks one durable claim and provider receipt across overlapping
requests, conflict on changed request settings, no resend after a missing
provider reply or failed receipt storage, protection against receipt overwrite,
and denial before new work for unapproved media. The serializable retry loop
handles database conflicts only; the fake provider starts after the claim
commits. A second confirmed receipt never replaces the first.

Remaining: bind the production-selected project, actor and exact approval to a
reviewed server adapter; verify the actual authenticated protected preview with
an isolated workspace and fake provider; track native provider approval
separately. No live feature flag, publishing route, credentials, or schema
migration is changed by this fixture.

To exercise the actual application adapter rather than the standalone proof,
keep the temporary fixture directory from the commands above and run from the
repository root after Prisma generation:

```sh
FIXTURE_SCHEMA_SQL="$proof/schema.sql" \
FIXTURE_EMBEDDED_POSTGRES_MODULE="$proof/node_modules/embedded-postgres/dist/index.js" \
  node --import tsx --test scripts/test-fixtures/tokmetric-native/gateway-adapter.test.mts
```

This starts a separate disposable cluster and directly calls the app store with
two generated Prisma clients. It proves persistence and recovery, not hosted
sign-in, provider authorization or posting.

The app-level signed-session regression exercises the real cookie parser,
gateway verification client, account/session-version reconciliation, and
workspace authority through the actual claim-preview handler. Only the external
gateway transport and Prisma client are replaced in that test. It proves no
TikTok traffic is needed for preview and denies a different database project,
a revoked session, or missing membership. Run:

```sh
node_modules/.bin/vitest run src/__tests__/tokmetric-native-signed-session.test.ts
```

This complements the real Postgres proof above. It is not a substitute for a
hosted protected preview connected to an isolated Supabase project.

To combine the application's signed-in route with real, disposable PostgreSQL,
use the same fixture dependencies and generated SQL above:

```sh
FIXTURE_SCHEMA_SQL="$proof/schema.sql" \
FIXTURE_EMBEDDED_POSTGRES_MODULE="$proof/node_modules/embedded-postgres/dist/index.js" \
  node scripts/test-fixtures/tokmetric-native/signed-route-postgres.mjs
```

This sends the actual route's reads through Prisma to a new loopback Postgres
17.6 cluster. The identity gateway reply is simulated, and the only database
configured from the harness is the disposable one. The test verifies a matched
approval, database-side session revocation, and that no jobs were created and
no TikTok requests were made. The parent process destroys the cluster afterward.
