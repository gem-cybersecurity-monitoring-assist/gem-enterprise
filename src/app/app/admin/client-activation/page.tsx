import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ClientActivationAdministration } from "@/components/admin/ClientActivationAdministration";
import { requirePlatformOwner } from "@/lib/api/auth-helpers";
import { getClientActivationConfig } from "@/lib/clientActivation";

export const metadata: Metadata = {
  title: "Client Activation Page | GEM Enterprise",
  description:
    "Owner-only management of dashboard-configured client activation pages.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export const dynamic = "force-dynamic";

export default async function ClientActivationAdminPage() {
  const gate = await requirePlatformOwner();
  if (!gate.ok) {
    if (gate.response.status === 401) {
      redirect("/super-admin-login?next=/app/admin/client-activation");
    }
    redirect("/app/admin?ownerAccess=required");
  }

  const result = await getClientActivationConfig("leonard");
  if (!result) {
    redirect("/app/admin?ownerAccess=required");
  }

  return <ClientActivationAdministration initialResult={result} />;
}
