import { requireSession } from "@/lib/api/auth-helpers";
import { getGatewaySessionToken, type SessionPayload } from "@/lib/auth";
import { hasCorePrismaRuntimeConfig } from "@/lib/core-prisma-readiness";
import { workspaceGateway } from "@/lib/supabase-gateway";
import { resolveWorkspaceAccess } from "@/lib/workspaceAccess";
import { workspaceCount } from "@/lib/ai/resolution-specialist";

/** Read only the authenticated caller's workspace count, never a caller-supplied identity.
 * No raw member records are returned or sent to the model.
 */
export async function readVerifiedSupportWorkspaceCount(auth: SessionPayload): Promise<number | null> {
  try {
    const gate = await requireSession();
    if (!gate.ok || gate.session.userId !== auth.userId || gate.accountStatus !== "active") return null;
    if (gate.session.authSource === "supabase_gateway") {
      const token = await getGatewaySessionToken();
      if (!token) return null;
      return workspaceCount(await workspaceGateway<unknown>("access", token));
    }
    if (!hasCorePrismaRuntimeConfig()) return null;
    return workspaceCount(await resolveWorkspaceAccess(gate.session.userId));
  } catch {
    return null;
  }
}
