import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dependency = process.env.FIXTURE_EMBEDDED_POSTGRES_MODULE;
const schemaPath = process.env.FIXTURE_SCHEMA_SQL;
if (!dependency || !isAbsolute(dependency) || !schemaPath || !isAbsolute(schemaPath)) {
  throw new Error('Provide absolute paths to embedded-postgres and the generated fixture schema.');
}
const { default: EmbeddedPostgres } = await import(pathToFileURL(dependency).href);
const socket = createServer();
await new Promise((resolve, reject) => socket.once('error', reject).listen(0, '127.0.0.1', resolve));
const { port } = socket.address();
await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));

const password = randomUUID();
const pg = new EmbeddedPostgres({
  databaseDir: join(tmpdir(), 'gem-signed-route-' + randomUUID()), user: 'gem_fixture', password,
  port, persistent: false, postgresFlags: ['-h', '127.0.0.1', '-c', 'unix_socket_directories='],
  onLog: () => {}, onError: () => {},
});
await pg.initialise();
await pg.start();

const client = pg.getPgClient();
try {
  await client.connect();
  const { rows: [version] } = await client.query('SHOW server_version');
  assert.match(version.server_version, /^17\.6(?:\s|$)/);
  await client.query(await readFile(schemaPath, 'utf8'));
  const checksum = 'a'.repeat(64);
  const objectHash = 'b'.repeat(64);
  await client.query(`
    INSERT INTO public.tokmetric_organizations (id,name,slug,"updatedAt")
      VALUES ('fixture-org','Fixture Org','fixture-org',NOW());
    INSERT INTO public.tokmetric_workspaces (id,"organizationId",name,slug,"publishingDisabled","updatedAt")
      VALUES ('fixture-workspace','fixture-org','Fixture','fixture',false,NOW());
    INSERT INTO public.users (id,email,role,"passwordHash","sessionVersion","updatedAt") VALUES
      ('fixture-publisher','publisher@example.test','admin','not-usable',7,NOW()),
      ('reviewer','reviewer@example.test','analyst','not-usable',1,NOW()),
      ('requester','requester@example.test','client','not-usable',1,NOW());
    INSERT INTO public.tokmetric_roles (id,"workspaceId",name,"updatedAt")
      VALUES ('role','fixture-workspace','Fixture Publisher',NOW());
    INSERT INTO public.tokmetric_workspace_members (id,"workspaceId","userId","roleId","updatedAt")
      VALUES ('member','fixture-workspace','fixture-publisher','role',NOW());
    INSERT INTO public.tokmetric_permissions (id,"roleId",action,scope) VALUES ('perm','role','publish','content');
    INSERT INTO public.tokmetric_connectors (id,"workspaceId",provider,state,"displayName","grantedScopes","updatedAt")
      VALUES ('connector','fixture-workspace','TIKTOK_CONTENT_POSTING_API','CONNECTED','Fixture TikTok',ARRAY['video.publish'],NOW());
    INSERT INTO public.tokmetric_contents (id,"workspaceId",title,state,"currentVersionId","updatedAt")
      VALUES ('content','fixture-workspace','Fixture approved content','APPROVED','version',NOW());
    INSERT INTO public.tokmetric_content_versions (id,"contentId",version,"objectHash","mediaAssetIds")
      VALUES ('version','content',1,'${objectHash}',ARRAY['asset']);
    INSERT INTO public.tokmetric_approval_requests
      (id,"workspaceId","contentId","contentVersionId","requestedById","requiredRole",action,"objectHash",state,"expiresAt","updatedAt")
      VALUES ('approval','fixture-workspace','content','version','requester','reviewer','publish_content','${objectHash}','APPROVED',NOW()+interval '1 day',NOW());
    INSERT INTO public.tokmetric_approval_decisions (id,"approvalRequestId","actorId",decision,"objectHash")
      VALUES ('decision','approval','reviewer','approve','${objectHash}');
    INSERT INTO public.tokmetric_media_assets (id,"workspaceId","objectHash","fileName","mimeType","fileSize",checksum,"storageRef","updatedAt")
      VALUES ('asset','fixture-workspace','asset-hash','fixture.mp4','video/mp4',16,'${checksum}','fixture-only',NOW());
  `);

  const result = await new Promise((resolve, reject) => {
    const run = spawn('node_modules/.bin/vitest', ['run', 'src/__tests__/tokmetric-native-signed-session.test.ts'], {
      stdio: 'inherit',
      env: { PATH: process.env.PATH, HOME: tmpdir(), NODE_ENV: 'test',
        FIXTURE_SIGNED_ROUTE_DATABASE_URL: `postgresql://gem_fixture:${password}@127.0.0.1:${port}/postgres` },
    });
    run.once('error', reject);
    run.once('close', resolve);
  });
  assert.equal(result, 0);
} finally {
  try { await client.end(); } finally { await pg.stop(); }
}
