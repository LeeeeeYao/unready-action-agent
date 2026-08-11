import "dotenv/config";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { AgentPlanSchema } from "./agent/schema";
import { reviewPlan } from "./agent/review";
import { runUnreadyAgent } from "./agent/run";
import { createTextProviderFromEnv } from "./providers/create";
import { buildActionImagePrompt } from "./visual/prompt";

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(resolve(path), "utf8")) as unknown;
}

function inputFromCase(candidate: unknown): unknown {
  if (candidate && typeof candidate === "object" && "input" in candidate) {
    return (candidate as { input: unknown }).input;
  }
  return candidate;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2).filter((arg) => arg !== "--");
  const [command, file] = args;
  if (!command || !file) {
    throw new Error("Usage: pnpm agent:run -- <case.json> | pnpm agent:review -- <plan.json> | pnpm agent:image-prompt -- <plan.json>");
  }

  const json = await readJson(file);
  if (command === "review") {
    const plan = AgentPlanSchema.parse(json);
    process.stdout.write(`${JSON.stringify(reviewPlan(plan), null, 2)}\n`);
    return;
  }

  if (command === "image-prompt") {
    const plan = AgentPlanSchema.parse(json);
    process.stdout.write(`${buildActionImagePrompt(plan)}\n`);
    return;
  }

  if (command === "run") {
    const provider = createTextProviderFromEnv();
    const result = await runUnreadyAgent(inputFromCase(json), provider);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    if (result.blocked) process.exitCode = 1;
    return;
  }

  throw new Error(`Unknown command: ${command}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
