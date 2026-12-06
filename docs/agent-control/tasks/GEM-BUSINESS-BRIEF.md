# GEM Business Brief

Scope: one public editorial issue and an owner-only email preview in the existing GEM Enterprise site. Keep consultation and website opt-in links on GEM. No provider credential, schema, audience, scheduled job, or send changes in this change set.

- Entry: `/intel` opens the issue and GEM News without login, and shows the same client, team, admin and super-admin sign-in links already used by the access directory. No sessions, entitlements, account roles, organization boundaries or login routes are changed.
- Reader: `/intel/news/business-brief/issue-01`, linked from GEM News. Three local, attributed photos and same-issue anchors.
- Owner: `/app/admin/campaigns/business-brief`, linked from Email Campaigns. Server-side platform owner check. The owner preview links to its own deployment for review; the default email renderer uses only the canonical GEM domain. Both are explicitly preview-only.
- Existing website double opt-in belongs to GEM Security Intelligence Updates. It is not transferable consent for Alliance newsletters. The existing general email campaign route selects verified portal users, not the public newsletter audience. Do not use it as a fallback.
- Production delivery is a separate gate: approved compatible free sender and authenticated subdomain, then deferred batches within provider quota, a scoped consent/opt-out path, suppression/bounce handling, sender/postal identity, one authorized internal end-to-end test, and owner authorization for live sending. Do not change Zoho MX or assume confirmation SMTP permits newsletters.
- Rollback: revert this change set. Nothing was migrated or sent.
