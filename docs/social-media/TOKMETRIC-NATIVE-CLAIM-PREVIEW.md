# Native TokMetric claim preview

This draft connects GEM's existing same-project gateway session to a read-only
exact-media and independent-approval check. It does not modify the existing
publishing endpoints and cannot approve, reserve, upload, or post.

Use a protected Vercel **Preview** with an isolated fixture workspace and
the existing same-project gateway and scoped Postgres configuration. Set
`TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_ENABLED=true` and pin the fixture with
`TOKMETRIC_DIRECT_POST_CLAIM_PREVIEW_WORKSPACE_ID` in that Preview only.
Leave both TikTok publishing flags off; either enabled flag makes the preview
unavailable. No new secrets are used. Do not attach a production workspace to
a preview accepting fixture validation requests.

As an active member with `publish:content`, use a same-origin POST to
`/api/tokmetric/publishing/claim-preview` with fixture workspace, connector,
content, version, approval and asset IDs plus the expected SHA-256 media
checksum and content object hash. The route returns only whether the evidence
matched, the workspace lock state when evidence matched, and three explicit
false values for reservation, upload and publication. An approved asset digest
is evidence only, not a verification of a new video upload.

A route response is not a successful TikTok audit, creator consent, commercial
disclosure, moderation check, or proof of a provider post. Before enabling any
production write, integrate a same-project atomic claim, durable provider
receipts and reconciliation, retain exact content settings and creator consent,
and certify the overlap and lost-reply cases with two independent database
connections, fake TikTok transport, and exact hosted checks.

Rollback: unset the preview flag or revert the preview-only commit. No database
rollback is needed.

The preview route and the fixture store share the same authenticated database
selector. The store is not exposed over HTTP and cannot be activated in
production. Its persistence methods additionally require the isolated preview
workspace, both publishing flags off, and
`TOKMETRIC_NATIVE_STORE_FIXTURE_ENABLED=true`. They accept only synthetic
request keys, job IDs and receipts. The adapter does not call TikTok; do not
treat a stored fixture receipt as an upload or a published post.

The existing publishing initializer and the gateway fixture use the same
claim/start/persist sequence. The transport runs only after the store commits
a new claim; duplicates are rejected and ambiguous results are never retried
here. The gateway fixture uses a synthetic receipt with no network call.
This shared sequencing does not grant gateway sessions production access or
change any release flag. The provider and signed-in production gateway still
need a protected acceptance run before activation.

To validate consent and creator-control wiring through the actual initializer,
a protected Preview can also set `TOKMETRIC_SIGNED_INIT_PREVIEW_ENABLED=true`.
Send the normal file-upload fields plus `contentVersionId`, `approvalId` and
`objectHash` to the initializer with the header `x-tokmetric-publish-preview: 1`.
This requires the same explicit workspace and both publishing flags off, the
real signed-in workspace permission, exact file evidence, all four rights and
consent confirmations, and a synthetic private creator profile. No job,
receipt, credential access or TikTok request is produced. A preview request
never falls back to live initialization. This is not a TikTok-side consent,
current creator settings, or live publication result.

For the guarded initializer, new job attempts bind a versioned confirmation
digest to the signed-in actor, exact request, approval and content version,
without storing captions, tokens or source URLs in the initial evidence.
Expired/unscoped approvals and stale creator choices are rejected rather
than silently changing the post. Older jobs still block duplicates and
are neither replayed nor backfilled. The read-only preview does not itself
persist consent or enable the native provider.

## Delivery evidence

The [TikTok status contract](https://developers.tiktok.com/docs/en/content-posting-api-reference-get-video-status)
distinguishes a draft arriving in the creator's inbox from successful delivery.
Only the exact `PUBLISH_COMPLETE` status confirms a published post. A private
post may be complete without a public video ID. For any workflow expected to
be publicly viewable, keep public verification separate: require the exact
provider-issued public post ID and confirm the result on TikTok. Preserve the
original digits of numeric IDs; JavaScript's default number parser can round
them. An initialization receipt, inbox delivery, fixture, or unknown
provider status cannot establish publication.

Before any live delivery check, reconcile this deployment and intended use
with the production app's actual approval and audit record. TikTok's
[Direct Post guidelines](https://developers.tiktok.com/docs/en/content-sharing-guidelines)
exclude internal-only upload utilities and distinguish audit status from API
access. Do not infer public posting eligibility from scope approval alone.

The fixture-only encrypted grant evidence check validates the exact connector
account, environment, provider, both connector and decrypted stored scopes,
access-token presence and both expiry timestamps. It runs on the signed-in
actor's scoped fixture job and current session/role; no raw credential is
returned and no refresh or provider request is made. A positive
`storedGrantValidated` is local persisted evidence only, not app audit,
provider authorization, or delivery. The disposable two-client Postgres test
covers invalid ciphertext, exact account/environment and revoked session.

Fixture-only status polling evidence is bound to the exact synthetic receipt,
current actor/session/role, workspace, connector and running fixture job.
Store the simulated observation separately in attempt 2 (source
`fake-provider`); repeat observations are idempotent, a terminal simulated
observation is immutable, and a later processing observation cannot regress
it. A simulated terminal status never changes the actual publish-job state
to published, uploaded or completed. No HTTP caller or provider transport is
added. The disposable Postgres proof races both the first observation and
conflicting terminal observations across independent clients, and rejects
a mismatched receipt or revoked session.

The signed-route disposable Postgres harness now combines the actual signed-in
init preview, current gateway authority, synthetic claim and receipt, local
encrypted grant check, and durable simulated status recovery. It denies a
duplicate and rejects a revoked session without any provider traffic. The
identity gateway response is simulated and the fixture store is called
directly by the test after the read-only HTTP preview; no hosted fixture write
route or real signed-in hosted acceptance is implied.
