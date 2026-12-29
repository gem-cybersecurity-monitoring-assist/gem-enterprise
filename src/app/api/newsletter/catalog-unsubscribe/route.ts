import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { CATALOG_TOKEN, catalogDigest } from "@/lib/newsletter/catalog-delivery";

export const dynamic = "force-dynamic";
const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};

function page(content: string, status = 200) {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>GEM Today Catalog preferences</title><main><h1>GEM Today Catalog preferences</h1>${content}</main></html>`, { status, headers });
}

export function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  if (!CATALOG_TOKEN.test(token)) return page("<p>This link is not valid.</p>", 400);
  // Link scanners may GET this URL. A GET never updates preferences.
  return page(`<form method="post" action="/api/newsletter/catalog-unsubscribe?token=${token}"><p>Stop receiving the Catalog edition of GEM Today.</p><button name="confirm" value="unsubscribe">Unsubscribe from Catalog</button></form>`);
}

async function boundedForm(req: NextRequest) {
  const type = req.headers.get("content-type") ?? "";
  if (!req.body || !/^(application\/x-www-form-urlencoded|multipart\/form-data)(;|$)/i.test(type)) return null;
  const reader = req.body.getReader();
  const data = new Uint8Array(2048);
  let used = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (used + value.length > data.length) { await reader.cancel(); return null; }
      data.set(value, used);
      used += value.length;
    }
    return await new Response(data.slice(0, used), { headers: { "Content-Type": type } }).formData();
  } catch { return null; }
  finally { reader.releaseLock(); }
}

export async function POST(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  if (!CATALOG_TOKEN.test(token)) return page("<p>This link is not valid.</p>", 400);
  const form = await boundedForm(req);
  if (form?.get("confirm") !== "unsubscribe" && form?.get("List-Unsubscribe") !== "One-Click") {
    return page("<p>Use the unsubscribe confirmation button.</p>", 400);
  }
  try {
    // Existing production function is scoped to Catalog, idempotent, and writes the same
    // suppression rows that the confirmation gateway and delivery selector honor.
    await db.$queryRaw`SELECT 1 AS handled FROM gem_catalog_api.unsubscribe(${catalogDigest(token)})`;
    return page("<p>Your Catalog unsubscribe request has been processed.</p>");
  } catch {
    return page("<p>We could not process your request right now. Please try again later.</p>", 503);
  }
}
