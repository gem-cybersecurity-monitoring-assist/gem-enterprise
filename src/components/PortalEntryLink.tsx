import { forwardRef, type ComponentPropsWithoutRef } from "react";
import Link from "next/link";

type LinkProps = ComponentPropsWithoutRef<"a"> & { href: string };

export const DocumentLink = forwardRef<HTMLAnchorElement, LinkProps>(function DocumentLink(props, ref) {
  // The root layout reads the portal header on document requests.
  return <a {...props} ref={ref} />;
});

const portalEntryPaths = new Set([
  "/client-login",
  "/request-access",
  "/forgot-password",
  "/reset-password",
  "/workspace-invitation",
  "/atr/register", // Redirects to /request-access with the division preselected.
]);

export const PortalEntryLink = forwardRef<HTMLAnchorElement, LinkProps>(function PortalEntryLink({ href, ...props }, ref) {
  const pathname = href.split(/[?#]/, 1)[0].replace(/\/$/, "");
  return portalEntryPaths.has(pathname)
    ? <DocumentLink href={href} {...props} ref={ref} />
    : <Link href={href} {...props} ref={ref} />;
});
