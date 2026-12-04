# Buffer TikTok staging

This branch separates a commercially supported scheduling service from the
TokMetric Direct Post client. It does not change other channels or enable publishing.

## Read-only preflight

`POST /api/tokmetric/publishing/buffer-preflight` accepts only `workspaceId`.
It requires same-origin, an active workspace member with publish permission,
and, for a gateway session, the workspace database bound to that sign-in
project. Only the workspace configured server-side can query Buffer. Results
contain no key, provider identifiers, raw response, or permission to publish.

Configure only in an approved protected preview:

- `TOKMETRIC_BUFFER_PREFLIGHT_ENABLED` (default off)
- `TOKMETRIC_BUFFER_WORKSPACE_ID`
- `TOKMETRIC_BUFFER_ORGANIZATION_ID`
- `TOKMETRIC_BUFFER_TIKTOK_CHANNEL_ID`
- `TOKMETRIC_BUFFER_TIKTOK_SERVICE_ID` (verify from Buffer for the approved account;
  do not substitute a TikTok OAuth open ID)
- `TOKMETRIC_BUFFER_API_KEY` (server secret only, never chat or logs)

Official API guidance:
[Channels](https://developers.buffer.com/types/Channel.html) and
[Posts & Scheduling](https://developers.buffer.com/guides/posts-and-scheduling.html).

## Scheduling is deliberately not routed

The candidate uses the explicitly pinned Buffer channel, an asset ID already
in the approved Buffer organization, and an exact future UTC timestamp. It
does not copy or fetch private GEM media. It requires a production reservation
adapter to revalidate workspace, identity, immutable content, asset ownership,
per-post consent, emergency locks and time in one transaction. Reserve only
once per workspace and approval ID. Do not start a second mutation without
proof that the first did not enqueue. Record and reconcile the provider
receipt. Only a matching, persisted scheduled receipt is called scheduled.

Where a media transfer is needed, get explicit consent for that upload and
bind the resulting ID to the approved media checksum. No live scheduling,
account changes or credentials are part of this branch. Roll back the preview
by unsetting the preflight flag. Nothing else changes.

The staging store in `tiktok-schedule-store.ts` uses the existing durable
TokMetric job and attempt tables. It rechecks active workspace membership,
session version, emergency controls, the independent approval, the current
content digest and media receipt in a serializable transaction. It stores
one claim for an exact approval, with external state unknown until a receipt
is committed. The connector field is empty so the direct provider worker
cannot mistake the claim for a direct TikTok job. The store is unexposed
until an approval screen explicitly shows the destination, asset and time
before approval and a trusted provider media receipt lookup is implemented.
Do not derive a media receipt from browser-supplied asset metadata.

`tiktok-media-upload.ts` is an unrouted server-side transport candidate for
separately consented media preparation. It verifies the bytes against the
approved SHA-256 digest, reserves the attempt before transfer, and requires
a ready video receipt matching size and MIME type. Starts with the documented
one-shot upload path (up to 100 MiB); larger resumable uploads stay disabled.
No public link or private object URL is passed to Buffer, and no post is created.
See [Buffer's media upload contract](https://developers.buffer.com/guides/hosting-media.html).

The upload receipt store uses namespaced existing idempotency rows, with
upload consent bounded to 24 hours and records kept for 30 days. It requires
a separate managed signing key (at least 32 bytes), and validates an HMAC
over the exact workspace, organization, authorization, bytes, and provider
asset ID. The scheduling intent must carry the upload authorization ID.
The caller must implement the independent, authenticated upload-only consent
check; these methods do not create consent or expose routes.

The preview-only consent endpoint records explicit permission to transfer
one owned video to the configured Buffer organization. The signed grant is
valid for 15 minutes and the upload claim rechecks the current identity,
session version, workspace permissions and digest. Even when enabled, this
endpoint only records consent. It cannot upload or publish anything.
Enable `TOKMETRIC_BUFFER_UPLOAD_CONSENT_PREVIEW_ENABLED` only on a protected
preview with an authorized test workspace pinned by `TOKMETRIC_BUFFER_UPLOAD_CONSENT_PREVIEW_WORKSPACE_ID` and a dedicated 32-byte hex secret
in `TOKMETRIC_BUFFER_CONSENT_SIGNING_KEY`. The provider receipt key stays
separate. The next preview step is displaying the exact asset and destination
in the existing review screen and wiring approved private storage retrieval.

The preview form is part of the existing TokMetric Video Studio and appears
only for the pinned eligible workspace, with the exact account handle set via
`TOKMETRIC_BUFFER_UPLOAD_CONSENT_PREVIEW_HANDLE`. Changing the selected asset
clears the prior confirmation. The form records file-transfer permission;
caption/time review and all actual upload/publish controls remain separate.

The private video loader candidate joins the owned asset to a completed
render and its trusted, authenticated upload audit record in the same database.
It rechecks separate consent, reconstructs the single private Storage URL,
rejects redirects and foreign objects, streams at most 32 MiB and verifies
SHA-256 before handing bytes to the upload adapter. It remains unrouted and
needs a dedicated read credential against the authorized private render bucket.
See [Supabase private object downloads](https://supabase.com/docs/guides/storage/serving/downloads).

The read-only exact-post review in Video Studio requires the consent-preview
configuration plus `TOKMETRIC_BUFFER_POST_REVIEW_PREVIEW_ENABLED` and the
preview-specific `TOKMETRIC_BUFFER_POST_REVIEW_PREVIEW_CHANNEL_ID` and
`TOKMETRIC_BUFFER_POST_REVIEW_PREVIEW_SERVICE_ID` pinned to the same Buffer
destination. It re-reads the exact saved, current approved content version
and owned video, then displays the stored caption, account, fingerprint and
proposed UTC time. A fingerprint is not approval; the preview only returns
`approved: false` and `scheduled: false`. It has no provider or write calls.
