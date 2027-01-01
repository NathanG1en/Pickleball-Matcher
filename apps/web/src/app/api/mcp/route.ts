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
import { callRecorder, connectorTools, createConnectorServer } from "@/lib/mcp/server";
import type { CallRecorder } from "@/lib/mcp/tools/define";
import { ToolContext } from "@/lib/mcp/tool-context";
import { serverDependencies } from "@/lib/server/dependencies";

/**
 * The MCP connector (#318): AI apps call it with a token from Neon Auth. A request needs a valid
 * token and an open connection the player approved; then each tool applies the group rules.
 */
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 64 * 1024;
const TOOL_NAMES = new Set(connectorTools.map((tool) => tool.name));

function serverFor(connection: McpConnection, recorder: CallRecorder) {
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
  return createConnectorServer(context, recorder);
}

type RpcTarget =
  | { readonly kind: "oversized" }
  | { readonly kind: "tool"; readonly name: string }
  | { readonly kind: "rpc"; readonly label: string };

/**
 * Classifies a POST request before dispatch. Valid tool calls are metered inside registerTool
 * (so rate-limit refusals return an LLM-readable tool error); every other authenticated POST
 * (initialize, tools/list, unknown tools, malformed payloads) is metered before dispatch.
 */
async function classifyPost(request: Request): Promise<RpcTarget> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return { kind: "oversized" };
  try {
    const bytes = new Uint8Array(await request.clone().arrayBuffer());
    if (bytes.byteLength > MAX_BODY_BYTES) return { kind: "oversized" };
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const { method, params } = parsed as { method?: unknown; params?: unknown };
      if (
        method === "tools/call" &&
        params &&
        typeof params === "object" &&
        typeof (params as { name?: unknown }).name === "string" &&
        TOOL_NAMES.has((params as { name: string }).name)
      ) {
        return { kind: "tool", name: (params as { name: string }).name };
      }
      if (typeof method === "string" && method.length > 0) {
        return { kind: "rpc", label: `rpc:${method}`.slice(0, 64) };
      }
    }
    return { kind: "rpc", label: "rpc:unknown" };
  } catch {
    return { kind: "rpc", label: "rpc:invalid" };
  }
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
  const target = await classifyPost(request);
  if (target.kind === "oversized") {
    return Response.json(
      { error: "Payload too large" },
      { status: 413, headers: { "Cache-Control": "no-store" } },
    );
  }

  const baseRecorder = callRecorder(serverDependencies().mcpConnections(), approved, {
    now: defaultDependencies.now,
    nextId: nextRecordId,
  });
  let toolRecorded = false;
  const recorder: CallRecorder = {
    start(tool) {
      toolRecorded = true;
      return baseRecorder.start(tool);
    },
  };

  let preDispatch: Awaited<ReturnType<CallRecorder["start"]>> | null = null;
  if (target.kind === "rpc") {
    try {
      preDispatch = await baseRecorder.start(target.label);
    } catch (error) {
      console.error("[mcp] Couldn't meter RPC request:", error);
      return Response.json(
        { error: "Internal server error" },
        { status: 500, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (preDispatch.refusal) {
      return Response.json(
        { error: "too_many_requests", error_description: preDispatch.refusal },
        { status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" } },
      );
    }
  }

  const handler = createMcpHandler(() => serverFor(approved, recorder), {
    maxRequestBodySize: MAX_BODY_BYTES,
    onerror: (error) => console.error("[mcp] Request failed:", error),
  });
  try {
    const response = await handler.fetch(request, { authInfo: auth });
    if (preDispatch) {
      await preDispatch.finish(response.ok ? "ok" : "failed");
    } else if (target.kind === "tool" && !toolRecorded) {
      // Input validation rejected the tool call before registerTool ran; still meter it.
      const rejected = await baseRecorder.start(target.name).catch((error: unknown) => {
        console.error("[mcp] Couldn't record rejected tool call:", error);
        return null;
      });
      if (rejected?.refusal) {
        return Response.json(
          { error: "too_many_requests", error_description: rejected.refusal },
          { status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" } },
        );
      }
      await rejected?.finish("refused");
    }
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    await preDispatch?.finish("failed");
    throw error;
  }
}

function methodNotAllowed(): Response {
  if (!getConnectorConfig()) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(
    { error: "Method not allowed" },
    { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } },
  );
}

export { handle as POST, methodNotAllowed as GET, methodNotAllowed as DELETE };
