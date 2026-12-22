import { navigatorBriefs, navigatorUrl } from "../briefs";

export const dynamic = "force-static";

function xml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
    };
    return entities[character];
  });
}

export function GET() {
  const items = navigatorBriefs.map((brief) => {
    const url = xml(navigatorUrl + "/" + brief.slug);
    const date = new Date(brief.date + "T00:00:00Z").toUTCString();
    return `<item><title>${xml(brief.title)}</title><link>${url}</link><guid isPermaLink="true">${url}</guid><description>${xml(brief.description)}</description><pubDate>${date}</pubDate></item>`;
  }).join("\n");
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>GEM Navigator</title>
<link>${navigatorUrl}</link>
<description>Original GEM briefs on digital assets, market developments and security. The web tracker also features live headlines.</description>
<language>en-us</language>
<atom:link href="${navigatorUrl}/feed.xml" rel="self" type="application/rss+xml"/>
${items}
</channel>
</rss>`;
  return new Response(body, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300" },
  });
}
