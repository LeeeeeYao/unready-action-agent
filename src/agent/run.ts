import {
  AgentInputSchema,
  AgentPlanJsonSchema,
  AgentPlanSchema,
  type AgentInput,
  type AgentPlan,
} from "./schema";
import { buildRepairPrompt, buildUserPrompt, UNREADY_AGENT_INSTRUCTIONS } from "./prompt";
import { reviewPlan, type PlanReview } from "./review";
import { buildSafetyStopPlan, screenForImminentDanger } from "./safety";
import type { StructuredModelProvider } from "../providers/types";

export interface AgentRunResult {
  plan: AgentPlan | null;
  review: PlanReview | null;
  attempts: number;
  blocked: boolean;
  error: string | null;
}

function parsePlan(candidate: unknown): AgentPlan {
  return AgentPlanSchema.parse(candidate);
}

export async function runUnreadyAgent(
  rawInput: unknown,
  provider: StructuredModelProvider,
): Promise<AgentRunResult> {
  const input: AgentInput = AgentInputSchema.parse(rawInput);
  const safetyScreen = screenForImminentDanger(input);
  if (safetyScreen.shouldStop) {
    const plan = buildSafetyStopPlan(input, safetyScreen.reason ?? "Ordinary action planning has stopped.");
    return {
      plan,
      review: reviewPlan(plan),
      attempts: 0,
      blocked: false,
      error: null,
    };
  }

  let attempts = 1;
  let usedRepair = false;
  let candidate = await provider.generateStructured({
    instructions: UNREADY_AGENT_INSTRUCTIONS,
    input: buildUserPrompt(input),
    schemaName: "unready_action_plan",
    schema: AgentPlanJsonSchema as Record<string, unknown>,
  });

  let plan: AgentPlan;
  try {
    plan = parsePlan(candidate);
  } catch (error) {
    attempts += 1;
    usedRepair = true;
    candidate = await provider.generateStructured({
      instructions: UNREADY_AGENT_INSTRUCTIONS,
      input: buildRepairPrompt(input, candidate, [
        { code: "schema.invalid", message: error instanceof Error ? error.message : "Schema validation failed." },
      ]),
      schemaName: "unready_action_plan",
      schema: AgentPlanJsonSchema as Record<string, unknown>,
    });
    try {
      plan = parsePlan(candidate);
    } catch (repairError) {
      return {
        plan: null,
        review: null,
        attempts,
        blocked: true,
        error: repairError instanceof Error ? repairError.message : "The repaired plan still failed schema validation.",
      };
    }
  }

  let review = reviewPlan(plan);
  if (!review.passed && !usedRepair) {
    attempts += 1;
    candidate = await provider.generateStructured({
      instructions: UNREADY_AGENT_INSTRUCTIONS,
      input: buildRepairPrompt(
        input,
        plan,
        review.issues
          .filter((current) => current.severity === "blocking")
          .map(({ code, message }) => ({ code, message })),
      ),
      schemaName: "unready_action_plan",
      schema: AgentPlanJsonSchema as Record<string, unknown>,
    });
    try {
      plan = parsePlan(candidate);
      review = reviewPlan(plan);
    } catch (error) {
      return {
        plan: null,
        review: null,
        attempts,
        blocked: true,
        error: error instanceof Error ? error.message : "The repaired plan failed schema validation.",
      };
    }
  }

  return {
    plan,
    review,
    attempts,
    blocked: !review.passed,
    error: review.passed ? null : "The plan remained unsafe or non-actionable after one repair attempt.",
  };
}
