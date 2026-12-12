// Test-only orchestrator. This file does not import or connect to TikTok.
import {reserveDirectPost} from './reserve.mjs';

async function inSerializable(client, action) {
  for (let i = 0; i < 3; i++) {
    await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    try {
      const result = await action(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      // This helper contains only DB work; a provider call is never replayed.
      if ((error.code !== '40001' && error.code !== '40P01') || i === 2) throw error;
    }
  }
  throw Error('Serializable transaction attempts exhausted');
}

export async function saveFakeReceipt(client, {workspaceId, jobId, publishId}) {
  return inSerializable(client, async tx => {
    const result = await tx.query(`
      UPDATE public.tokmetric_publish_jobs
      SET "externalRequestId"=$3, "externalState"='UPLOAD_INITIALIZED', "updatedAt"=NOW()
      WHERE "workspaceId"=$1 AND id=$2 AND "internalState"='RUNNING'
        AND "externalState"='UNKNOWN' AND "externalRequestId" IS NULL
      RETURNING id
    `, [workspaceId, jobId, publishId]);
    if (result.rowCount === 1) return 'saved';
    const {rows:[old]} = await tx.query(`
      SELECT "externalRequestId" FROM public.tokmetric_publish_jobs
      WHERE "workspaceId"=$1 AND id=$2
    `, [workspaceId, jobId]);
    return old?.externalRequestId === publishId ? 'same_receipt' : 'not_saved';
  });
}

export async function runFixtureClaim(client, rows, fakeTransport) {
  const claim = await inSerializable(client, tx => reserveDirectPost(tx, rows));
  if (claim.kind !== 'claimed') return claim;
  // Irreversible work goes after the commit, never inside its retry loop.
  try {
    const publishId = await fakeTransport(claim.jobId);
    if (!publishId) return {kind:'unconfirmed',jobId:claim.jobId};
    const result = await saveFakeReceipt(client, {...rows,jobId:claim.jobId,publishId});
    return {kind:result === 'not_saved' ? 'unconfirmed' : 'receipt_saved',jobId:claim.jobId};
  } catch {
    return {kind:'unconfirmed',jobId:claim.jobId};
  }
}
