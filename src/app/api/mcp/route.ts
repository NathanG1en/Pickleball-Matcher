import {
  createMcpHandler,
  getOAuthProtectedResourceMetadataUrl,
  OAuthError,
  OAuthErrorCode,
  requireBearerAuth,
  type AuthInfo,
} from "@modelcontextprotocol/server";
import { revalidatePath } from "next/cache";
import {
  defaultDependencies,
  getActionRepository,
  getActionSessionService,
  getMcpConnectionService,
  getSessionAdminService,
  nextRecordId,
} from "@/app/actions/action-context";
import { OpenPlayService } from "@/lib/domain/open-play-service";
import { SessionService } from "@/lib/domain/session-service";
import { verifyAccessToken } from "@/lib/mcp/access-token";
import { getConnectorConfig } from "@/lib/mcp/config";
import type { McpConnection } from "@/lib/mcp/connection-repository";
import { callRecorder, createConnectorServer } from "@/lib/mcp/server";
import { ToolContext } from "@/lib/mcp/tool-context";
import { serverDependencies } from "@/lib/server/dependencies";

/**
 * The MCP connector (#318): AI apps call it with a token from Neon Auth. A request needs a valid
 * token and an open connection the player approved; then each tool applies the group rules.
 */
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 64 * 1024;

function serverFor(connection: McpConnection) {
  const repository = getActionRepository();
  const context = new ToolContext({
    accountId: connection.accountId,
    connectionId: connection.id,
    repository,
    sessions: getActionSessionService(),
    sessionsOn: (transaction) => new SessionService(transaction, defaultDependencies),
    sessionAdmin: getSessionAdminService(),
    openPlay: new OpenPlayService(repository, defaultDependencies),
    now: defaultDependencies.now,
    nextRecordId,
    changed(groupId, session) {
      revalidatePath(`/g/${groupId}`);
      if (session) revalidatePath(`/g/${groupId}/sessions/${session.id}`);
      if (session?.status === "completed") {
        revalidatePath("/players");
        revalidatePath("/players/groups");
      }
    },
  });
  return createConnectorServer(context, callRecorder(serverDependencies().mcpConnections(), connection, {
    now: defaultDependencies.now,
    nextId: nextRecordId,
  }));
}

async function handle(request: Request): Promise<Response> {
  const config = getConnectorConfig();
  if (!config) return Response.json({ error: "Not found" }, { status: 404 });

  let connection: McpConnection | null = null;
  const authorize = requireBearerAuth({
    resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(config.resource),
    expectedResource: config.resource,
    verifier: {
      async verifyAccessToken(token): Promise<AuthInfo> {
        const { key, ...auth } = await verifyAccessToken(token, config);
        connection = await getMcpConnectionService().resolve(key);
        if (!connection) throw new OAuthError(OAuthErrorCode.InvalidToken, "This app is not connected");
        return auth;
      },
    },
  });
  const auth = await authorize(request);
  if (auth instanceof Response) {
    auth.headers.set("Cache-Control", "no-store");
    return auth;
  }

  const approved = connection!;
  const handler = createMcpHandler(() => serverFor(approved), {
    maxRequestBodySize: MAX_BODY_BYTES,
    onerror: (error) => console.error("[mcp] Request failed:", error),
  });
  const response = await handler.fetch(request, { authInfo: auth });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function methodNotAllowed(): Response {
  if (!getConnectorConfig()) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(
    { error: "Method not allowed" },
    { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } },
  );
}

export { handle as POST, methodNotAllowed as GET, methodNotAllowed as DELETE };
