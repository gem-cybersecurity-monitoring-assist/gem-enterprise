import EmbeddedPostgres from 'embedded-postgres';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runFixtureClaim,saveFakeReceipt} from './fake-transport-proof.mjs';

const schemaPath = process.env.FIXTURE_SCHEMA_SQL;
if (!schemaPath) throw Error('FIXTURE_SCHEMA_SQL must point to SQL generated from the checked-out Prisma schema');

async function freePort() {
  const server=createServer();
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const {port}=server.address();
  await new Promise((resolve,reject)=>server.close(err=>err?reject(err):resolve()));
  return port;
}

test('native claim and receipt on the exact Prisma schema, two separate Postgres sessions',async t=>{
  const pg = new EmbeddedPostgres({
    databaseDir:join(tmpdir(),'gem-native-fixture-'+randomUUID()),user:'gem_fixture',
    password:randomUUID(),port:await freePort(),persistent:false,
    postgresFlags:['-h','127.0.0.1','-c','unix_socket_directories='],onLog:()=>{},onError:()=>{},
  });
  await pg.initialise();
  await pg.start();
  const a=pg.getPgClient(),b=pg.getPgClient();
  try {
    await Promise.all([a.connect(),b.connect()]);
    const {rows:[left]}=await a.query('SELECT pg_backend_pid() AS pid');
    const {rows:[right]}=await b.query('SELECT pg_backend_pid() AS pid');
    assert.notEqual(left.pid,right.pid);
    await a.query(await readFile(schemaPath,'utf8'));
    await a.query(`
      INSERT INTO public.tokmetric_organizations (id,name,slug,"updatedAt") VALUES ('org','Fixture Org','fixture-org',NOW());
      INSERT INTO public.tokmetric_workspaces (id,"organizationId",name,slug,"publishingDisabled","updatedAt")
        VALUES ('workspace','org','Fixture','fixture',false,NOW());
      INSERT INTO public.users (id,email,"passwordHash","sessionVersion","updatedAt") VALUES
        ('publisher','publisher@example.test','not-usable',4,NOW()),
        ('reviewer','reviewer@example.test','not-usable',1,NOW()),
        ('requester','requester@example.test','not-usable',1,NOW());
      INSERT INTO public.tokmetric_roles (id,"workspaceId",name,"updatedAt")
        VALUES ('role','workspace','Fixture Publisher',NOW());
      INSERT INTO public.tokmetric_workspace_members (id,"workspaceId","userId","roleId","updatedAt")
        VALUES ('member','workspace','publisher','role',NOW());
      INSERT INTO public.tokmetric_permissions (id,"roleId",action,scope) VALUES ('perm','role','publish','content');
      INSERT INTO public.tokmetric_connectors (id,"workspaceId",provider,state,"displayName","grantedScopes","updatedAt")
        VALUES ('connector','workspace','TIKTOK_CONTENT_POSTING_API','CONNECTED','Fixture TikTok',ARRAY['video.publish'],NOW());
      INSERT INTO public.tokmetric_contents (id,"workspaceId",title,state,"currentVersionId","updatedAt")
        VALUES ('content','workspace','Fixture approved content','APPROVED','version',NOW());
      INSERT INTO public.tokmetric_content_versions (id,"contentId",version,"objectHash","mediaAssetIds")
        VALUES ('version','content',1,'object',ARRAY['asset']);
      INSERT INTO public.tokmetric_approval_requests
        (id,"workspaceId","contentId","contentVersionId","requestedById","requiredRole",action,"objectHash",state,"expiresAt","updatedAt")
        VALUES ('approval','workspace','content','version','requester','reviewer','publish_content','object','APPROVED',NOW()+interval '1 day',NOW());
      INSERT INTO public.tokmetric_approval_decisions (id,"approvalRequestId","actorId",decision,"objectHash")
        VALUES ('decision','approval','reviewer','approve','object');
      INSERT INTO public.tokmetric_media_assets (id,"workspaceId","objectHash","fileName","mimeType","fileSize",checksum,"storageRef","updatedAt")
        VALUES ('asset','workspace','asset-hash','fixture.mp4','video/mp4',16,'checksum','fixture-only',NOW());
    `);
    const intent=(change={})=>({
      workspaceId:'workspace',actorId:'publisher',sessionVersion:4,connectorId:'connector',contentId:'content',
      versionId:'version',approvalId:'approval',assetId:'asset',checksum:'checksum',objectHash:'object',
      requestHash:'fingerprint',jobId:randomUUID(),attemptId:randomUUID(),idempotencyKey:'intent',...change,
    });
    let calls=0;
    const fake=async id=>{calls++; return 'fixture-receipt-'+id;};
    const jobFor=async key=>(await a.query('SELECT id,"externalState","externalRequestId" FROM public.tokmetric_publish_jobs WHERE "workspaceId"=$1 AND "idempotencyKey"=$2',['workspace',key])).rows[0];
    await t.test('overlap yields one provider call, one job and a durable receipt',async()=>{
      const pair=await Promise.all([runFixtureClaim(a,intent(),fake),runFixtureClaim(b,intent(),fake)]);
      assert.deepEqual(pair.map(x=>x.kind).sort(),['duplicate','receipt_saved']);
      assert.equal(calls,1);
      const job=await jobFor('intent');
      assert.equal(job.externalState,'UPLOAD_INITIALIZED');
      assert.equal(job.externalRequestId,'fixture-receipt-'+job.id);
      const {rows:[row]}=await b.query('SELECT COUNT(*)::int AS count FROM public.tokmetric_job_attempts WHERE "publishJobId"=$1',[job.id]);
      assert.equal(row.count,1);
    });
    await t.test('a changed exact request conflicts with the existing claim',async()=>{
      assert.equal((await runFixtureClaim(b,intent({requestHash:'changed'}),fake)).kind,'conflict');
      assert.equal(calls,1);
    });
    await t.test('lost reply stays unknown and the second session does not resend',async()=>{
      const x=await runFixtureClaim(a,intent({idempotencyKey:'lost'}),async()=>{calls++;throw Error('fixture response lost');});
      assert.equal(x.kind,'unconfirmed');
      assert.equal((await runFixtureClaim(b,intent({idempotencyKey:'lost'}),fake)).kind,'duplicate');
      assert.equal((await jobFor('lost')).externalState,'UNKNOWN');
      assert.equal(calls,2);
    });
    await t.test('failed receipt storage leaves an unknown job and forbids a resend',async()=>{
      const failingClient={
        query(sql,params){
          if (sql.includes('UPDATE public.tokmetric_publish_jobs')) {
            throw Error('fixture receipt persistence unavailable');
          }
          return a.query(sql,params);
        },
      };
      const x=await runFixtureClaim(failingClient,intent({idempotencyKey:'lost-receipt'}),fake);
      assert.equal(x.kind,'unconfirmed');
      assert.equal((await jobFor('lost-receipt')).externalState,'UNKNOWN');
      assert.equal((await runFixtureClaim(b,intent({idempotencyKey:'lost-receipt'}),fake)).kind,'duplicate');
      assert.equal(calls,3);
    });
    await t.test('a repeated receipt is accepted but a different receipt cannot overwrite it',async()=>{
      const j=await jobFor('intent');
      assert.equal(await saveFakeReceipt(b,{workspaceId:'workspace',jobId:j.id,publishId:j.externalRequestId}),'same_receipt');
      assert.equal(await saveFakeReceipt(b,{workspaceId:'workspace',jobId:j.id,publishId:'other-fixture-receipt'}),'not_saved');
      assert.equal((await jobFor('intent')).externalRequestId,j.externalRequestId);
    });
    await t.test('unapproved media does not create a job or call the fake transport',async()=>{
      assert.equal((await runFixtureClaim(b,intent({checksum:'other',idempotencyKey:'bad-media'}),fake)).kind,'denied');
      assert.equal(await jobFor('bad-media'),undefined);
      assert.equal(calls,3);
    });
  } finally {
    await Promise.allSettled([a.end(),b.end()]);
    await pg.stop();
  }
});
