import { NextResponse } from "next/server";
import { requirePlatformOwner, serverError } from "@/lib/api/auth-helpers";
import { countCatalogRecipients } from "@/lib/newsletter/catalog-delivery";

export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requirePlatformOwner();
  if (!gate.ok) return gate.response;
  try {
    const count = await countCatalogRecipients();
    return NextResponse.json(
      { eligibleCount: count, delivery: "disabled" },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return serverError("Catalog audience count unavailable.");
  }
}
