import { NextResponse } from "next/server";
import { AgentInputSchema } from "../../../agent/schema";
import { runUnreadyAgent } from "../../../agent/run";
import { createTextProviderFromEnv } from "../../../providers/create";

export const runtime = "nodejs";

function errorResponse(messageKey: string, status: number) {
  return NextResponse.json({ messageKey }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 16_000) return errorResponse("input_too_large", 413);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("invalid_request", 400);
  }

  const input = AgentInputSchema.safeParse(body);
  if (!input.success) return errorResponse("invalid_input", 400);

  try {
    const result = await runUnreadyAgent(input.data, createTextProviderFromEnv());
    const status = result.blocked ? 422 : 200;
    return NextResponse.json(result, { status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse("agent_unavailable", 503);
  }
}
