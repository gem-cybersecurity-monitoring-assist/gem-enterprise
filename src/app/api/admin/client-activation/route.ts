import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePlatformOwner } from "@/lib/api/auth-helpers";
import {
  ClientActivationStorageUnavailableError,
  type ClientActivationConfig,
  clientActivationStatuses,
  getClientActivationConfig,
  updateClientActivationConfig,
} from "@/lib/clientActivation";

const updateSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  clientName: z.string().trim().min(1).max(120),
  status: z.enum(clientActivationStatuses),
  noticeTitle: z.string().trim().min(1).max(300),
  noticeBody: z.string().trim().min(1).max(4000),
  pendingTitle: z.string().trim().min(1).max(300),
  pendingBody: z.string().trim().min(1).max(8000),
  closureTitle: z.string().trim().min(1).max(300),
  closureBody: z.string().trim().min(1).max(4000),
  contactEmail: z.string().trim().email().max(320),
});

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(request: NextRequest) {
  const gate = await requirePlatformOwner();
  if (!gate.ok) return gate.response;

  const slug = request.nextUrl.searchParams.get("slug")?.trim() || "leonard";
  const result = await getClientActivationConfig(slug);
  if (!result) {
    return json({ error: `Unknown client activation page: ${slug}` }, 404);
  }
  return json(result);
}

export async function POST(request: NextRequest) {
  const gate = await requirePlatformOwner();
  if (!gate.ok) return gate.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return json(
      { error: "Invalid client activation configuration", issues: parsed.error.issues },
      400,
    );
  }

  const { slug } = parsed.data;
  // Build the patch explicitly with its full type: the rest-destructured
  // zod output infers every field as optional, which fails typechecking
  // against Omit<ClientActivationConfig, "slug"> in CI and next build.
  const patch: Omit<ClientActivationConfig, "slug"> = {
    clientName: parsed.data.clientName,
    status: parsed.data.status,
    noticeTitle: parsed.data.noticeTitle,
    noticeBody: parsed.data.noticeBody,
    pendingTitle: parsed.data.pendingTitle,
    pendingBody: parsed.data.pendingBody,
    closureTitle: parsed.data.closureTitle,
    closureBody: parsed.data.closureBody,
    contactEmail: parsed.data.contactEmail,
  };
  try {
    const result = await updateClientActivationConfig(
      slug,
      patch,
      gate.session.userId,
    );
    return json(result);
  } catch (error) {
    if (error instanceof ClientActivationStorageUnavailableError) {
      return json(
        { error: error.message, code: "CLIENT_ACTIVATION_STORAGE_NOT_READY" },
        503,
      );
    }
    console.error("[admin:client-activation]", error);
    return json(
      { error: "Unable to save the client activation configuration" },
      500,
    );
  }
}
