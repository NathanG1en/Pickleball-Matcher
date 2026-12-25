import { getConnectorConfig } from "@/lib/mcp/config";

/**
 * Tells AI apps where to sign players in (RFC 9728, #318). The only permission offered is staying
 * connected; what an app may do is decided by the player's own group roles on every call.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const config = getConnectorConfig();
  const path = new URL(request.url).pathname.replace(/^\/\.well-known\/oauth-protected-resource\/?/, "/");
  if (!config || (path !== "/" && path !== config.resource.pathname)) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  return Response.json({
    resource: config.resource.href,
    authorization_servers: [config.issuer],
    scopes_supported: ["offline_access"],
    bearer_methods_supported: ["header"],
    resource_name: "Pickleball",
  }, { headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" } });
}
