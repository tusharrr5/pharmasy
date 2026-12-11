import "server-only";
import { headers } from "next/headers";
import { safeRedirectPath } from "@/lib/utils";

/** Current path + query (set by the proxy), used for language switching redirects. */
export async function currentPath(): Promise<string> {
  const h = await headers();
  return safeRedirectPath(h.get("x-pathname"), "/");
}
