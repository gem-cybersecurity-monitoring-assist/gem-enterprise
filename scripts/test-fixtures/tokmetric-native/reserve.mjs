// Server-only candidate. Caller must provide verified same-project connection,
// authenticated sessionVersion, validated exact post settings, and a SERIALIZABLE
// transaction. This module has no network client and cannot publish.
export async function reserveDirectPost(tx, evidence) {
  const { workspaceId, actorId, sessionVersion, connectorId, contentId, versionId,
    approvalId, assetId, checksum, objectHash, requestHash, jobId, attemptId,
    idempotencyKey } = evidence;
  const args = [workspaceId, actorId, sessionVersion, connectorId, contentId,
    versionId, approvalId, assetId, checksum, objectHash];
  const { rows } = await tx.query(`
    SELECT w.id
    FROM tokmetric_workspaces w
    JOIN tokmetric_organizations o ON o.id = w."organizationId" AND o.status = 'active'
    JOIN tokmetric_workspace_members m ON m."workspaceId" = w.id AND m."userId" = $2 AND m.status = 'active'
    JOIN users u ON u.id = m."userId" AND u."isActive" AND u.status = 'active' AND u."sessionVersion" = $3
    JOIN tokmetric_roles r ON r.id = m."roleId" AND r."workspaceId" = w.id
    JOIN tokmetric_permissions p ON p."roleId" = r.id AND p.action = 'publish' AND p.scope IN ('content', '*')
    JOIN tokmetric_connectors t ON t.id = $4 AND t."workspaceId" = w.id
      AND t.provider = 'TIKTOK_CONTENT_POSTING_API' AND t.state = 'CONNECTED'
      AND t."disabledAt" IS NULL AND 'video.publish' = ANY(t."grantedScopes")
    JOIN tokmetric_contents c ON c.id = $5 AND c."workspaceId" = w.id AND c.state = 'APPROVED'
    JOIN tokmetric_content_versions v ON v.id = $6 AND v."contentId" = c.id AND v.id = c."currentVersionId" AND v."objectHash" = $10
    JOIN tokmetric_approval_requests a ON a.id = $7 AND a."workspaceId" = w.id AND a."contentId" = c.id
      AND a."contentVersionId" = v.id AND a."objectHash" = v."objectHash" AND a.action = 'publish_content'
      AND a.state = 'APPROVED' AND a."requestedById" IS NOT NULL AND (a."expiresAt" IS NULL OR a."expiresAt" > CURRENT_TIMESTAMP)
    JOIN LATERAL (
      SELECT d.id, d."actorId", d.decision, d."objectHash" FROM tokmetric_approval_decisions d
      WHERE d."approvalRequestId" = a.id ORDER BY d."createdAt" DESC, d.id DESC LIMIT 1
    ) d ON d.decision = 'approve' AND d."objectHash" = a."objectHash"
      AND d."actorId" <> a."requestedById"
    JOIN tokmetric_media_assets x ON x.id = $8 AND x."workspaceId" = w.id
      AND x.id = ANY(v."mediaAssetIds") AND x.checksum = $9
    WHERE w.id = $1 AND NOT w."globalEmergencyLock" AND NOT w."publishingDisabled" AND NOT w."connectorDisabled"
    LIMIT 1
    FOR SHARE OF w,o,m,u,r,p,t,c,v,a,x
  `, args);
  if (!rows.length) return { kind: "denied" };

  const inserted = await tx.query(`
    INSERT INTO tokmetric_publish_jobs
      (id,"workspaceId","connectorId","contentId","contentVersionId","requestedById","idempotencyKey","internalState","externalState","objectHash","createdAt","updatedAt")
    VALUES ($1,$2,$3,$4,$5,$6,$7,'RUNNING','UNKNOWN',$8,NOW(),NOW())
    ON CONFLICT ("workspaceId","idempotencyKey") DO NOTHING RETURNING id
  `, [jobId, workspaceId, connectorId, contentId, versionId, actorId, idempotencyKey, objectHash]);
  if (!inserted.rows.length) {
    const { rows: [row] } = await tx.query(`
      SELECT j."connectorId",j."contentId",j."contentVersionId",j."requestedById",j."objectHash",a."safeMetadata" AS proof
      FROM tokmetric_publish_jobs j JOIN tokmetric_job_attempts a ON a."publishJobId" = j.id AND a.attempt = 1
      WHERE j."workspaceId" = $1 AND j."idempotencyKey" = $2
    `, [workspaceId, idempotencyKey]);
    const match = row?.proof?.event === "publish_init_claimed" && row.proof.requestHash === requestHash &&
      row.proof.approvalId === approvalId && row.proof.assetId === assetId && row.proof.checksum === checksum &&
      row.requestedById === actorId && row.connectorId === connectorId && row.contentId === contentId &&
      row.contentVersionId === versionId && row.objectHash === objectHash;
    return { kind: match ? "duplicate" : "conflict" };
  }
  await tx.query(`
    INSERT INTO tokmetric_job_attempts (id,"publishJobId",attempt,state,"safeMetadata","createdAt")
    VALUES ($1,$2,1,'RUNNING',$3::jsonb,NOW())
  `, [attemptId, jobId, JSON.stringify({ event: "publish_init_claimed", requestHash, approvalId, assetId, checksum })]);
  return { kind: "claimed", jobId };
}
