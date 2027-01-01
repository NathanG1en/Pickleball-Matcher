import type { McpServer } from "@modelcontextprotocol/server";
import type { z } from "zod";

import { AppError } from "@/lib/errors/app-error";
import type { ToolCallOutcome } from "@/lib/mcp/connection-repository";
import type { ToolContext } from "@/lib/mcp/tool-context";

/** How a tool behaves, for the AI app's own prompts. These are hints: the server checks everything itself. */
const EFFECTS = {
  read: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  write: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  /** Replaces or finishes something that can't be brought back here. */
  destructive: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
} as const;

export interface ConnectorTool<Input extends z.ZodObject = z.ZodObject> {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly effect: keyof typeof EFFECTS;
  readonly input: Input;
  readonly output: z.ZodObject;
  readonly run: (input: z.output<Input>, context: ToolContext) => Promise<Record<string, unknown>>;
}

/** Keeps each tool's input type inside its own definition. */
export function defineTool<Input extends z.ZodObject>(tool: ConnectorTool<Input>): ConnectorTool {
  return tool as unknown as ConnectorTool;
}

/** Counts and records a call. Answers a refusal to send instead, or null to go ahead. */
export interface CallRecorder {
  start(tool: string): Promise<{ readonly refusal: string | null; finish(outcome: ToolCallOutcome): Promise<void> }>;
}

const failure = (text: string) => ({ isError: true, content: [{ type: "text" as const, text }] });

export function registerTool(server: McpServer, tool: ConnectorTool, context: ToolContext, recorder: CallRecorder): void {
  server.registerTool(
    tool.name,
    {
      title: tool.title,
      description: tool.description,
      inputSchema: tool.input,
      outputSchema: tool.output,
      annotations: EFFECTS[tool.effect],
    },
    async (input: Record<string, unknown>) => {
      let call: Awaited<ReturnType<CallRecorder["start"]>> | null = null;
      try {
        call = await recorder.start(tool.name);
        if (call.refusal) {
          await call.finish("rate_limited");
          return failure(call.refusal);
        }
        const result = await tool.run(input, context);
        await call.finish("ok");
        return { content: [{ type: "text" as const, text: JSON.stringify(result) }], structuredContent: result };
      } catch (error) {
        // Refusals are written for players. Anything else may name tables or hosts, so it stays here.
        const refused = error instanceof AppError;
        if (!refused) console.error(`[mcp] ${tool.name} failed:`, error);
        await call?.finish(refused ? "refused" : "failed");
        if (!refused) return failure("Something went wrong. Check the session's current state before trying again.");
        return failure(error.message);
      }
    },
  );
}
