import "server-only";

import { NextResponse } from "next/server";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { getPollRepository, getPushTransport } from "./context";
import { PollError } from "./repository";
import type { PollServiceDeps } from "./service";

export function getPollServiceDeps(): PollServiceDeps {
  return {
    domainRepo: getActionRepository(),
    pollRepo: getPollRepository(),
    pushTransport: getPushTransport(),
  };
}

export async function withPollAuth(
  fallbackError: string,
  handler: (ctx: { accountId: string; deps: PollServiceDeps }) => Promise<NextResponse>,
): Promise<NextResponse> {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  try {
    return await handler({ accountId, deps: getPollServiceDeps() });
  } catch (error) {
    if (error instanceof PollError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: fallbackError }, { status: 500 });
  }
}

export async function withPollJsonBody(
  request: Request,
  fallbackError: string,
  handler: (ctx: {
    accountId: string;
    deps: PollServiceDeps;
    body: unknown;
  }) => Promise<NextResponse>,
): Promise<NextResponse> {
  return withPollAuth(fallbackError, async ({ accountId, deps }) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }
    return handler({ accountId, deps, body });
  });
}
