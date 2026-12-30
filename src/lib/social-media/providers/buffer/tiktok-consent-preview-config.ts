export function getBufferConsentPreviewConfig() {
  if (process.env.VERCEL_ENV !== "preview" ||
      process.env.TOKMETRIC_BUFFER_UPLOAD_CONSENT_PREVIEW_ENABLED !== "true") return null;
  const workspaceId = process.env.TOKMETRIC_BUFFER_UPLOAD_CONSENT_PREVIEW_WORKSPACE_ID?.trim();
  const organizationId = process.env.TOKMETRIC_BUFFER_ORGANIZATION_ID?.trim();
  const handle = process.env.TOKMETRIC_BUFFER_UPLOAD_CONSENT_PREVIEW_HANDLE?.trim();
  if (!workspaceId || !organizationId || !handle || !/^@[A-Za-z0-9_.]{2,24}$/.test(handle)) return null;
  return { workspaceId, organizationId, handle };
}
