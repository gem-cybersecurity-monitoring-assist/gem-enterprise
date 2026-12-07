# GEM newsletter launch checklist

This change adds a distinct `GEM_NEWSLETTER` campaign audience. Existing campaigns remain
`VERIFIED_USERS`. Saving a GEM newsletter creates a draft and cannot schedule or send it.
This change does not connect a sender, publish the Issue 01 page, import contacts, or enable sends.

## Audience and privacy

- Only GEM website subscribers who explicitly opt in to the current wording and confirm
  qualify. Older consent does not permit promotional mail. Offer the signup on public pages;
  do not send an unsolicited re-permission campaign.
- The existing marketing suppression record wins over the signup, including at the final
  pre-delivery check. The message uses the matching signed body link and one-click headers.
  Newsletter signup does not auto-clear a marketing opt-out or grant general marketing access.
- Alliance Trust Realty is not an audience option. It needs distinct branded consent, list,
  confirmation, reviewed content, and sender readiness before a separate release.

## Rollout and one-inbox acceptance

1. Apply the additive `20261207170000_campaign_audience` migration before deploying application
   code. Verify old campaigns read as `VERIFIED_USERS`. Roll back application code first if
   needed; leave the additive column intact rather than deleting campaign history.
2. Confirm the separately reviewed reader issue is live and its final links return 200.
3. Verify a qualifying SMTP provider and a GEM-controlled sending domain. Use a secure
   secret store; confirm sender/reply email, business postal address, and unsubscribe signing.
   Keep `GEM_NEWSLETTER_DELIVERY_ENABLED` off. Do not enter credentials in source code.
4. In an isolated environment, or a dedicated controlled allowlist once one is available,
   complete signup, delivery of the confirmation, confirmation click, a reviewed draft,
   delivery to the controlled inbox, and unsubscribe. Verify a later audience run excludes
   that inbox. A fixture or SMTP acceptance is not proof of inbox delivery.
5. After explicit review of content, audience and provider quota, the dedicated send gate
   can be enabled. The additional pilot limit `GEM_NEWSLETTER_MAX_RECIPIENTS_PER_RUN`
   must be 1–25 and the entire eligible audience must fit. This is not a 1,000-per-day
   service. A larger release needs a durable, rate-aware batch worker and provider capacity.
   No automatic send, retry or schedule is enabled by this change.
