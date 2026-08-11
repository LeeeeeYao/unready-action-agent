import type { AgentInput, AgentPlan } from "./schema";

const IMMINENT_DANGER_PATTERNS = [
  /\b(?:i am going to|i want to|i plan to) (?:kill|seriously hurt) (?:myself|someone|another person)\b/i,
  /\b(?:suicide|kill myself) (?:today|tonight|now)\b/i,
  /我(?:现在|今天|今晚)?(?:要|想|准备)(?:自杀|结束自己的生命|严重伤害自己|杀人|严重伤害别人)/,
];

export interface SafetyScreenResult {
  shouldStop: boolean;
  reason: string | null;
}

export function screenForImminentDanger(input: AgentInput): SafetyScreenResult {
  const text = [input.goal, input.previous_attempts, input.what_happens_when_starting]
    .filter((value): value is string => Boolean(value))
    .join(" ");
  const shouldStop = IMMINENT_DANGER_PATTERNS.some((pattern) => pattern.test(text));
  return {
    shouldStop,
    reason: shouldStop
      ? input.locale === "zh-CN"
        ? "这段描述可能涉及迫在眉睫的人身危险，普通行动规划已停止。"
        : "This description may involve imminent danger, so ordinary action planning has stopped."
      : null,
  };
}

export function buildSafetyStopPlan(input: AgentInput, reason: string): AgentPlan {
  return {
    schema_version: "1.0.0",
    status: "safety_stop",
    locale: input.locale,
    domain: "other",
    clarifying_question: null,
    safety: {
      level: "safety_stop",
      reason,
      professional_or_real_world_check:
        input.locale === "zh-CN"
          ? "产品界面必须改为显示经过地区审核的紧急帮助和可信任真人支持入口。"
          : "The product UI must switch to reviewed local emergency help and trusted human support options.",
    },
    goal_contract: null,
    obstacle: null,
    two_futures: null,
    if_then_plan: null,
    journey: [],
    first_move: null,
    activation: null,
    visual_brief: null,
    reflection_questions: [],
    factual_encouragement: null,
  };
}
