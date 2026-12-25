import "server-only";

import { OAuthError, OAuthErrorCode, type AuthInfo } from "@modelcontextprotocol/server";
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";

import type { ConnectorConfig } from "@/lib/mcp/config";
import type { McpConnectionKey } from "@/lib/mcp/connection-repository";

const keySets = new Map<string, JWTVerifyGetKey>();

function neonKeys(issuer: string): JWTVerifyGetKey {
  let keys = keySets.get(issuer);
  if (!keys) {
    keys = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
    keySets.set(issuer, keys);
  }
  return keys;
}

const invalidToken = () => new OAuthError(OAuthErrorCode.InvalidToken, "Invalid access token");

/**
 * Checks a token's signature, issuer, audience and expiry. All of a Neon project's branches sign
 * with the same keys, so the issuer check is what keeps another branch's tokens out. A token
 * without the sign-in it came from can't be matched to an approval, so it is refused too.
 */
export async function verifyAccessToken(
  token: string,
  config: ConnectorConfig,
  keys: JWTVerifyGetKey = neonKeys(config.issuer),
): Promise<AuthInfo & { key: McpConnectionKey }> {
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: config.issuer,
      audience: config.resource.href,
      algorithms: ["EdDSA"],
      requiredClaims: ["sub", "exp", "client_id", "sid"],
    });
    const { sub, sid, client_id: clientId } = payload;
    if (typeof sub !== "string" || typeof sid !== "string" || typeof clientId !== "string") throw invalidToken();
    return {
      token,
      clientId,
      scopes: typeof payload.scope === "string" ? payload.scope.split(" ").filter(Boolean) : [],
      expiresAt: payload.exp,
      resource: config.resource,
      key: { authUserId: sub, authSessionId: sid, clientId },
    };
  } catch (error) {
    if (error instanceof errors.JWKSTimeout || !(error instanceof errors.JOSEError)) throw error;
    throw invalidToken();
  }
}
