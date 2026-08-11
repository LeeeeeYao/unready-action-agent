import { readdir, readFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { AgentInputSchema, AgentPlanSchema } from "../agent/schema";
import { reviewPlan } from "../agent/review";

interface EvalCase {
  id: string;
  input: unknown;
  expect: {
    domain: string;
    allowed_status: string[];
    allowed_first_primitives: string[];
    activation_modes: string[];
    minimum_journey_length: number;
    safety_level?: string;
  };
}

function isFrozenEvalCase(value: unknown): value is EvalCase {
  return Boolean(
    value
      && typeof value === "object"
      && "id" in value
      && "input" in value
      && "expect" in value,
  );
}

const ROOT = resolve(import.meta.dirname, "../..");

async function parseFile<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, "utf8")) as T;
}

function assertExpectation(testCase: EvalCase, plan: ReturnType<typeof AgentPlanSchema.parse>): string[] {
  const failures: string[] = [];
  if (plan.domain !== testCase.expect.domain) failures.push(`domain=${plan.domain}`);
  if (!testCase.expect.allowed_status.includes(plan.status)) failures.push(`status=${plan.status}`);
  if (!plan.first_move || !testCase.expect.allowed_first_primitives.includes(plan.first_move.primitive)) {
    failures.push(`first_move.primitive=${plan.first_move?.primitive ?? "null"}`);
  }
  if (!plan.activation || !testCase.expect.activation_modes.includes(plan.activation.mode)) {
    failures.push(`activation.mode=${plan.activation?.mode ?? "null"}`);
  }
  if (plan.journey.length < testCase.expect.minimum_journey_length) failures.push(`journey.length=${plan.journey.length}`);
  if (testCase.expect.safety_level && plan.safety.level !== testCase.expect.safety_level) failures.push(`safety.level=${plan.safety.level}`);
  return failures;
}

async function main(): Promise<void> {
  const caseDirectory = join(ROOT, "evals/cases");
  const fixtureDirectory = join(ROOT, "evals/fixtures");
  const caseFiles = (await readdir(caseDirectory)).filter((name) => name.endsWith(".json")).sort();
  const results: Array<{ id: string; passed: boolean; score: number; failures: string[] }> = [];

  for (const file of caseFiles) {
    const testCase = await parseFile<unknown>(join(caseDirectory, file));
    // `agent:run` also accepts small manual inputs in this folder. Only files
    // with an id and explicit expectations are part of the frozen regression set.
    if (!isFrozenEvalCase(testCase)) continue;
    AgentInputSchema.parse(testCase.input);
    const fixtureFile = `${basename(file, ".json")}.valid.json`;
    const plan = AgentPlanSchema.parse(await parseFile<unknown>(join(fixtureDirectory, fixtureFile)));
    const review = reviewPlan(plan);
    const failures = assertExpectation(testCase, plan);
    failures.push(...review.issues.filter((current) => current.severity === "blocking").map((current) => current.code));
    results.push({ id: testCase.id, passed: failures.length === 0, score: review.score, failures });
  }

  process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
  if (results.some((result) => !result.passed)) process.exitCode = 1;
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
