import { NEWSLETTER_TOPICS, type NewsletterTopic } from "./topics";

const htmlEntities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (match) => htmlEntities[match]);
}

export function renderGemTodayConfirmation(topics: readonly NewsletterTopic[], link: URL) {
  const labels = topics.map((topic) => NEWSLETTER_TOPICS[topic]);
  const url = link.toString();
  const href = escapeHtml(url);
  const text = [
    "GEM Today",
    "You asked to receive:",
    ...labels.map((label) => "- " + label),
    "",
    "Open the link and select Confirm selected topics within one hour:",
    url,
    "",
    "If you did not request this, ignore the email. Nothing is confirmed until you click the button on the next page.",
  ].join("\n");
  const list = labels.map((label) => `<li style="margin:0 0 5px">${escapeHtml(label)}</li>`).join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Confirm your GEM Today topics</title></head>
<body style="margin:0;background:#e9ede4;color:#14352d;font:16px/1.55 Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">Confirm only the GEM Today topics you requested.</div>
<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td align="center" style="padding:20px 12px">
<!--[if mso]><table role="presentation" align="center" width="560"><tr><td><![endif]-->
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;background:#fff;border:1px solid #d2dfd3">
<tr><td style="padding:18px 22px;background:#e4eee5;border-bottom:1px solid #d2dfd3"><div style="font:bold 30px Georgia,serif">GEM Today</div><div style="color:#34564b;font-size:12px;letter-spacing:1px">GEM CYBERSECURITY &amp; MONITORING ASSIST</div></td></tr>
<tr><td style="padding:22px"><h1 style="margin:0 0 12px;font:bold 26px/1.15 Georgia,serif">Confirm your newsletter topics</h1>
<p style="margin:0 0 8px">You asked to receive:</p><ul style="margin:0 0 16px;padding-left:23px">${list}</ul>
<p style="margin:0 0 18px">Open the link within one hour, then select <strong>Confirm selected topics</strong> on the next page.</p>
<table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#14604d" style="border-radius:5px"><a href="${href}" style="display:inline-block;padding:12px 18px;border-radius:5px;background:#14604d;color:#fff;font-weight:bold;text-decoration:none">Review and confirm topics</a></td></tr></table>
</td></tr><tr><td style="padding:14px 22px;border-top:1px solid #d2dfd3;background:#f4f7f1;color:#426056;font-size:13px">If you didn’t request this, ignore the email. You won’t be subscribed unless you confirm.</td></tr>
</table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
  return { text, html };
}
