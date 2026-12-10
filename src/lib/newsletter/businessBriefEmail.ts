import {
  BRIEF_ORIGIN, BRIEF_PATH, BRIEF_PREHEADER, BRIEF_STORIES, BRIEF_SUBJECT, briefStoryUrl,
} from "./businessBrief";

function escape(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

/** A reader/email preview only. A marketing send must render a real recipient-specific footer. */
export function renderBusinessBriefPreview({ sameDeployment = false } = {}) {
  const origin = sameDeployment ? "" : BRIEF_ORIGIN;
  const previewLinkAttributes = sameDeployment ? ' target="_blank" rel="noopener noreferrer"' : "";
  const cards = BRIEF_STORIES.map((story) => {
    const url = sameDeployment ? `${BRIEF_PATH}${new URL(briefStoryUrl(story.slug)).hash}` : briefStoryUrl(story.slug);
    return `<tr><td style="padding:18px 0;border-top:1px solid #d5dfda">
      <a href="${url}"${previewLinkAttributes}><img src="${origin}${story.image}" width="540" alt="${escape(story.alt)}" style="display:block;border:0;width:100%;max-width:540px;height:auto"></a>
      <p style="color:#14594e;font:bold 11px Arial;margin:11px 0 6px">${escape(story.category.toUpperCase())}</p>
      <h2 style="font:bold 26px/30px Georgia;margin:0 0 7px"><a href="${url}"${previewLinkAttributes} style="color:#15292d;text-decoration:underline">${escape(story.title)}</a></h2>
      <p style="color:#3c5457;font:14px/20px Arial;margin:0 0 8px">${escape(story.summary)}</p>
      <a href="${url}"${previewLinkAttributes} style="color:#14594e">Read the story</a>
    </td></tr>`;
  }).join("");

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(BRIEF_SUBJECT)}</title></head>
  <body style="margin:0;background:#f1f4f0;color:#15292d;font:16px Arial,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden">${escape(BRIEF_PREHEADER)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:16px 10px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fcfcf8;border-top:5px solid #15292d"><tr><td style="padding:20px">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="47"><img src="${origin}/apple-touch-icon.png" width="35" height="35" alt="GEM"></td><td><strong style="font-size:25px">GEM Business Brief</strong><br><span style="font-size:12px">Cybersecurity · Finance &amp; business · Property</span></td></tr></table>
  <p style="font:14px/20px Arial">Practical checks to protect your business and the money it handles.</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${cards}</table>
  <p style="border-top:1px solid #d5dfda;padding-top:12px;font:12px/18px Arial"><a href="${origin}${BRIEF_PATH}"${previewLinkAttributes} style="color:#14594e">Read this issue on GEM</a><br>Internal preview only. A live email requires a verified reply address, business postal address and a recipient-specific unsubscribe link.</p>
  </td></tr></table></td></tr></table></body></html>`;

  const text = [BRIEF_SUBJECT, BRIEF_PREHEADER, ...BRIEF_STORIES.flatMap((story) => [
    story.title, story.summary, briefStoryUrl(story.slug), "",
  ]), "Internal preview only. Do not send."].join("\n");
  return { subject: BRIEF_SUBJECT, preheader: BRIEF_PREHEADER, html, text };
}
