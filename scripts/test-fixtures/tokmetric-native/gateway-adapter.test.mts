import {pathToFileURL} from 'node:url';
import {PrismaClient} from '@prisma/client';
import {createNativeGatewayStore} from '../../../src/lib/tokmetric/publishing/native-gateway-store.ts';
import {initializeNativeGatewayFixture} from '../../../src/lib/tokmetric/publishing/native-gateway-fixture-initialization.ts';
import {encryptCredential} from '../../../src/lib/tokmetric/oauth/crypto.ts';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {test} from 'node:test';


const dependency = process.env.FIXTURE_EMBEDDED_POSTGRES_MODULE;
if (!dependency) throw Error('Set FIXTURE_EMBEDDED_POSTGRES_MODULE to the local absolute package entry');
const {default: EmbeddedPostgres} = await import(pathToFileURL(dependency).href);
const schemaPath = process.env.FIXTURE_SCHEMA_SQL;
if (!schemaPath) throw Error('FIXTURE_SCHEMA_SQL must point to SQL generated from the checked-out Prisma schema');

async function freePort() {
  const server=createServer();
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const {port}=server.address();
  await new Promise((resolve,reject)=>server.close(err=>err?reject(err):resolve()));
  return port;
}

test('GEM gateway adapter persists claims and receipts on Postgres 17.6 with two Prisma clients',async t=>{
  const port=await freePort(),pw=randomUUID();
  const pg = new EmbeddedPostgres({
    databaseDir:join(tmpdir(),'gem-native-fixture-'+randomUUID()),user:'gem_fixture',
    password:pw,port,persistent:false,
    postgresFlags:['-h','127.0.0.1','-c','unix_socket_directories='],onLog:()=>{},onError:()=>{},
  });
  await pg.initialise();
  await pg.start();
  const a=pg.getPgClient(),b=pg.getPgClient();
  const url=`postgresql://gem_fixture:${pw}@127.0.0.1:${port}/postgres?connection_limit=1`;
  const one=new PrismaClient({datasourceUrl:url}),two=new PrismaClient({datasourceUrl:url});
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

    Object.assign(process.env,{VERCEL_ENV:'preview',TOKMETRIC_NATIVE_STORE_FIXTURE_ENABLED:'true',
      TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_WORKSPACE_ID:'workspace',TOKMETRIC_LIVE_PUBLISHING_ENABLED:'false',
      TOKMETRIC_SANDBOX_PUBLISHING_ENABLED:'false'});
    const [p,q]=await Promise.all([one.$queryRaw`SELECT pg_backend_pid() AS pid`,two.$queryRaw`SELECT pg_backend_pid() AS pid`]);
    assert.notEqual(p[0].pid,q[0].pid);
    const aStore=createNativeGatewayStore({database:one,workspaceId:'workspace',actorId:'publisher',sessionVersion:4});
    const bStore=createNativeGatewayStore({database:two,workspaceId:'workspace',actorId:'publisher',sessionVersion:4});
    const intent={workspaceId:'workspace',connectorId:'connector',contentId:'content',versionId:'version',approvalId:'approval',
      assetId:'asset',checksum:'checksum',objectHash:'object',requestHash:'fingerprint',idempotencyKey:'fixture:race'};
    const pair=await Promise.all([aStore.reserve(intent),bStore.reserve(intent)]);
    assert.deepEqual(pair.map(x=>x.kind).sort(),['claimed','duplicate']);
    const {jobId}=pair.find(x=>x.kind==='claimed');
    assert.equal(await bStore.recordFixtureReceipt({jobId,fixtureReceipt:'fixture-one'}),'saved');
    assert.equal(await aStore.recordFixtureReceipt({jobId,fixtureReceipt:'fixture-one'}),'same_receipt');
    assert.equal(await bStore.recordFixtureReceipt({jobId,fixtureReceipt:'fixture-other'}),'not_saved');
    assert.equal((await one.publishJob.findUnique({where:{id:jobId}})).externalRequestId,'fixture-one');
    assert.deepEqual(await aStore.readFixtureRecovery({jobId,environment:'sandbox'}), {
      internalState:'RUNNING',externalState:'UPLOAD_INITIALIZED',hasFixtureReceipt:true,
      credentialReferencePresent:false,credentialReferenceFresh:false,
      credentialGrantVerified:false,providerQueried:false,published:false,
    });
    await a.query(`INSERT INTO public.tokmetric_connector_credential_references
      (id,"connectorId","referenceType","secretRef","expiresAt","updatedAt")
      VALUES ('ref','connector','oauth:sandbox','synthetic-not-a-token',NOW()+interval '1 hour',NOW())`);
    const recovery=await bStore.readFixtureRecovery({jobId,environment:'sandbox'});
    assert.equal(recovery?.credentialReferencePresent,true);
    assert.equal(recovery?.credentialReferenceFresh,true);
    assert.equal(recovery?.credentialGrantVerified,false);
    assert.equal((await bStore.readFixtureRecovery({jobId,environment:'production'}))?.credentialReferencePresent,false);
    const grant = {jobId,environment:'sandbox'} as const;
    assert.equal((await bStore.readFixtureGrantEvidence(grant)).storedGrantValidated,false);
    process.env.TOKMETRIC_TOKEN_ENCRYPTION_KEY = 'fixture-only-test-key';
    const expiresAt = new Date(Date.now()+3600000);
    const encrypted = encryptCredential({provider:'TIKTOK_CONTENT_POSTING_API',environment:'sandbox',
      externalAccountId:'fixture-account',accessToken:'fixture-token',grantedScopes:['video.publish'],expiresAt:expiresAt.toISOString()});
    await a.query(`UPDATE public.tokmetric_connectors SET "externalAccountId"='fixture-account' WHERE id='connector'`);
    await a.query('UPDATE public.tokmetric_connector_credential_references SET "secretRef"=$1 WHERE id=$2',[encrypted,'ref']);
    assert.deepEqual(await bStore.readFixtureGrantEvidence(grant),{storedGrantValidated:true,providerQueried:false,published:false});
    assert.equal((await bStore.readFixtureGrantEvidence({...grant,environment:'production'})).storedGrantValidated,false);
    await a.query(`UPDATE public.tokmetric_connectors SET "externalAccountId"='other-account' WHERE id='connector'`);
    assert.equal((await bStore.readFixtureGrantEvidence(grant)).storedGrantValidated,false);
    await a.query(`UPDATE public.tokmetric_connectors SET "externalAccountId"='fixture-account' WHERE id='connector'`);
    await a.query(`UPDATE public.users SET "sessionVersion"=5 WHERE id='publisher'`);
    assert.equal((await aStore.readFixtureGrantEvidence(grant)).storedGrantValidated,false);
    assert.equal(await aStore.readFixtureRecovery({jobId,environment:'sandbox'}),null);
    await a.query(`UPDATE public.users SET "sessionVersion"=4 WHERE id='publisher'`);

    const observation={jobId,fixtureReceipt:'fixture-one'} as const;
    assert.deepEqual(await aStore.readFixtureStatus(observation),{fixtureStatus:null,simulated:true,providerQueried:false,published:false});
    assert.equal(await aStore.recordFixtureStatus({...observation,fixtureReceipt:'fixture-other',status:'PROCESSING_UPLOAD'}),'not_saved');
    const initial=await Promise.all([aStore.recordFixtureStatus({...observation,status:'PROCESSING_UPLOAD'}),
      bStore.recordFixtureStatus({...observation,status:'PROCESSING_UPLOAD'})]);
    assert.deepEqual(initial.sort(),['same_status','saved']);
    const terminal=await Promise.all([aStore.recordFixtureStatus({...observation,status:'PUBLISH_COMPLETE'}),
      bStore.recordFixtureStatus({...observation,status:'FAILED'})]);
    assert.deepEqual(terminal.sort(),['not_saved','saved']);
    const observed=await aStore.readFixtureStatus(observation);
    assert.ok(observed?.fixtureStatus==='PUBLISH_COMPLETE'||observed?.fixtureStatus==='FAILED');
    assert.equal(observed?.published,false);
    assert.equal(observed?.providerQueried,false);
    assert.equal(await bStore.recordFixtureStatus({...observation,status:'PROCESSING_UPLOAD'}),'not_saved');
    assert.equal((await one.publishJob.findUnique({where:{id:jobId}}))?.externalState,'UPLOAD_INITIALIZED');
    await a.query(`UPDATE public.users SET "sessionVersion"=5 WHERE id='publisher'`);
    assert.equal(await aStore.readFixtureStatus(observation),null);
    assert.equal(await aStore.recordFixtureStatus({...observation,status:'FAILED'}),'not_saved');
    await a.query(`UPDATE public.users SET "sessionVersion"=4 WHERE id='publisher'`);

    const unknown=await aStore.reserve({...intent,idempotencyKey:'fixture:unknown'});
    assert.equal(unknown.kind,'claimed');
    assert.equal((await bStore.reserve({...intent,idempotencyKey:'fixture:unknown'})).kind,'duplicate');
    assert.equal((await two.publishJob.findUnique({where:{id:unknown.jobId}})).externalState,'UNKNOWN');
    await assert.rejects(aStore.reserve({...intent,idempotencyKey:'fixture:invalid',checksum:'different'}),
      e=>e.code==='TOKMETRIC_NATIVE_CLAIM_DENIED');
    const fixtureIntent={...intent,idempotencyKey:'fixture:orchestrated'};
    const starts=await Promise.allSettled([one,two].map(database=>initializeNativeGatewayFixture(
      {database,workspaceId:'workspace',actorId:'publisher',sessionVersion:4},fixtureIntent)));
    assert.deepEqual(starts.map(result=>result.status).sort(),['fulfilled','rejected']);
    const success=starts.find(result=>result.status==='fulfilled');
    const duplicate=starts.find(result=>result.status==='rejected');
    assert.equal(duplicate?.reason?.code,'PUBLISH_ALREADY_INITIALIZED');
    if (!success) throw Error('Expected one fixture receipt');
    assert.equal(success.value.uploaded,false);
    assert.equal(success.value.published,false);
    const finished=await one.publishJob.findUnique({where:{id:success.value.jobId}});
    assert.equal(finished?.externalRequestId,success.value.fixtureReceipt);
    assert.equal(finished?.externalState,'UPLOAD_INITIALIZED');
    assert.equal(await one.publishJob.count({where:{idempotencyKey:fixtureIntent.idempotencyKey}}),1);
  } finally {
    await Promise.allSettled([one.$disconnect(),two.$disconnect(),a.end(),b.end()]);
    await pg.stop();
  }
});
