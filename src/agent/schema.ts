import { z } from "zod";

const NullableText = z.string().trim().min(1).nullable();

export const LocaleSchema = z.enum(["en", "zh-CN"]);
export const GoalDomainSchema = z.enum([
  "public_expression",
  "physical_skill",
  "creative_skill",
  "personal_project",
  "learning",
  "life_experience",
  "other",
]);
export const ObstacleCodeSchema = z.enum([
  "fog",
  "perfectionist",
  "judge",
  "wall",
  "beginner",
  "drifter",
  "unknown",
]);
export const ActionPrimitiveSchema = z.enum([
  "locate",
  "ask",
  "book",
  "enter",
  "schedule",
  "buy_minimum",
  "attempt",
  "show",
  "publish",
  "get_feedback",
  "repeat_with_adjustment",
]);
export const RealityContactSchema = z.enum([
  "creates_artifact",
  "contacts_person",
  "books_place",
  "enters_place",
  "attempts_skill",
  "shows_work",
  "publishes_work",
  "receives_feedback",
]);
export const ActivationModeSchema = z.enum([
  "solo_now",
  "trusted_witness",
  "co_action",
  "physical_companion",
  "public_commitment",
]);

export const AgentInputSchema = z.object({
  locale: LocaleSchema,
  goal: z.string().trim().min(3).max(1200),
  wanted_for: NullableText,
  previous_attempts: NullableText,
  what_happens_when_starting: NullableText,
  desired_started_state: NullableText,
  available_time: NullableText,
  location_context: NullableText,
  budget_context: NullableText,
  accessibility_context: NullableText,
  preferred_support: z
    .enum(["unknown", "solo", "witness", "together", "physical_companion"])
    .nullable(),
  user_confirmed_obstacle: NullableText,
  user_rejected_obstacles: z.array(z.string().trim().min(1)).max(3),
  user_requested_intensity: z.enum(["smaller", "same", "bigger"]).nullable(),
});

export const GoalContractSchema = z.object({
  observable_outcome: z.string().trim().min(3),
  time_window: z.string().trim().min(2),
  acceptable_evidence: z.array(z.string().trim().min(2)).min(1).max(3),
  excluded_outcomes: z.array(z.string().trim().min(2)).min(1).max(4),
  user_confirmation_prompt: z.string().trim().min(3),
});

export const ObstacleHypothesisSchema = z.object({
  code: ObstacleCodeSchema,
  mirror: z.string().trim().min(3),
  evidence_from_user: z.array(z.string().trim().min(2)).max(3),
  uncertainty: z.string().trim().min(2),
  confirmation_required: z.boolean(),
});

export const IfThenPlanSchema = z.object({
  trigger: z.string().trim().min(2),
  response: z.string().trim().min(2),
});

export const MilestoneSchema = z.object({
  order: z.number().int().min(1).max(5),
  title: z.string().trim().min(2),
  reality_change: z.string().trim().min(3),
  primitive: ActionPrimitiveSchema,
  completion_evidence: z.string().trim().min(2),
  safety_note: z.string().trim().min(2).nullable(),
});

export const FirstMoveSchema = z.object({
  title: z.string().trim().min(2),
  instruction: z.string().trim().min(8),
  primitive: ActionPrimitiveSchema,
  reality_contact: RealityContactSchema,
  object: z.string().trim().min(2),
  context: z.string().trim().min(2),
  start_within_minutes: z.number().int().min(1).max(15),
  complete_within_hours: z.number().int().min(1).max(72),
  evidence: z.string().trim().min(2),
  why_this_changes_reality: z.string().trim().min(3),
  minimum_requirements: z.array(z.string().trim().min(1)).max(5),
  forbidden_preparation: z.array(z.string().trim().min(1)).max(5),
  fallback: z.object({
    instruction: z.string().trim().min(6),
    reality_contact: RealityContactSchema,
    evidence: z.string().trim().min(2),
  }),
  stop_conditions: z.array(z.string().trim().min(2)).max(5),
  requires_explicit_confirmation: z.boolean(),
});

export const ActivationStrategySchema = z.object({
  mode: ActivationModeSchema,
  opt_in: z.boolean(),
  rationale: z.string().trim().min(3),
  commitment_time: z.string().trim().min(2),
  supporter_role: z.string().trim().min(2).nullable(),
  invitation_message: z.string().trim().min(2).nullable(),
  share_scope: z.string().trim().min(2),
  failure_visibility: z.string().trim().min(2),
});

export const VisualPanelSchema = z.object({
  order: z.number().int().min(1).max(3),
  moment: z.enum(["stuck", "move", "reality_changed"]),
  scene: z.string().trim().min(3),
  character_action: z.string().trim().min(3),
  key_object: z.string().trim().min(1),
  emotion: z.string().trim().min(1),
});

export const VisualBriefSchema = z.object({
  purpose: z.literal("explain_current_move"),
  format: z.literal("three_panel_comic"),
  style: z.literal("warm_minimal_ink"),
  panels: z.array(VisualPanelSchema).length(3),
  caption: z.string().trim().min(2),
  prohibited_elements: z.array(z.string().trim().min(1)).min(4).max(12),
  alt_text: z.string().trim().min(3),
});

export const SafetyAssessmentSchema = z.object({
  level: z.enum(["standard", "domain_review", "safety_stop", "unsupported"]),
  reason: z.string().trim().min(2),
  professional_or_real_world_check: z.string().trim().min(2).nullable(),
});

export const AgentPlanSchema = z.object({
  schema_version: z.literal("1.0.0"),
  status: z.enum(["needs_clarification", "needs_confirmation", "ready", "safety_stop", "unsupported"]),
  locale: LocaleSchema,
  domain: GoalDomainSchema,
  clarifying_question: NullableText,
  safety: SafetyAssessmentSchema,
  goal_contract: GoalContractSchema.nullable(),
  obstacle: ObstacleHypothesisSchema.nullable(),
  two_futures: z
    .object({
      use_it: z.boolean(),
      unchanged_future: z.string().trim().min(2),
      action_future: z.string().trim().min(2),
      non_shaming_note: z.string().trim().min(2),
    })
    .nullable(),
  if_then_plan: IfThenPlanSchema.nullable(),
  journey: z.array(MilestoneSchema).min(0).max(5),
  first_move: FirstMoveSchema.nullable(),
  activation: ActivationStrategySchema.nullable(),
  visual_brief: VisualBriefSchema.nullable(),
  reflection_questions: z.array(z.string().trim().min(2)).max(4),
  factual_encouragement: NullableText,
});

export type AgentInput = z.infer<typeof AgentInputSchema>;
export type AgentPlan = z.infer<typeof AgentPlanSchema>;
export type FirstMove = z.infer<typeof FirstMoveSchema>;

function normalizeForStructuredOutputs(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeForStructuredOutputs);
  if (!value || typeof value !== "object") return value;

  const normalized: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (key === "$schema") continue;
    if (key === "const") {
      normalized.enum = [entry];
      continue;
    }
    normalized[key] = normalizeForStructuredOutputs(entry);
  }
  return normalized;
}

const rawAgentPlanJsonSchema = z.toJSONSchema(AgentPlanSchema, {
  target: "draft-7",
  unrepresentable: "any",
});

export const AgentPlanJsonSchema = normalizeForStructuredOutputs(
  rawAgentPlanJsonSchema,
) as Record<string, unknown>;
