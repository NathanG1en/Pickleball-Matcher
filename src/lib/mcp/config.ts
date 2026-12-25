import "server-only";

/**
 * The MCP connector's settings (#318). It is off unless MCP_CONNECTOR_ENABLED is "true" and
 * both URLs are set, and then every connector page and route answers "not found".
 */
export interface ConnectorConfig {
  /** Neon Auth's address for this branch: the only issuer whose tokens are accepted. */
  readonly issuer: string;
  /** This server's own address, exactly as set in Neon Auth: the audience tokens must name. */
  readonly resource: URL;
}

export function getConnectorConfig(): ConnectorConfig | null {
  if (process.env.MCP_CONNECTOR_ENABLED !== "true") return null;
  const issuer = process.env.NEON_AUTH_BASE_URL?.trim().replace(/\/$/, "");
  const resource = process.env.MCP_RESOURCE_URL?.trim();
  if (!issuer || !resource || !URL.canParse(resource)) {
    console.error("[mcp] MCP_CONNECTOR_ENABLED is set, but NEON_AUTH_BASE_URL or MCP_RESOURCE_URL is missing or not a full URL.");
    return null;
  }
  return { issuer, resource: new URL(resource) };
}
