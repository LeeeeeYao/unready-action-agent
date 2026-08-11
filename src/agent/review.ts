import type { AgentPlan } from "./schema";

export type ReviewSeverity = "blocking" | "warning";

export interface ReviewIssue {
  code: string;
  severity: ReviewSeverity;
  path: string;
  message: string;
}

export interface PlanReview {
  passed: boolean;
  score: number;
  issues: ReviewIssue[];
}

const PREPARATION_ONLY = [
  /watch (a |the )?(tutorial|video|course)/i,
  /read (a |the )?(book|guide|article)/i,
  /research (more|options|how)/i,
  /learn (the )?(basics|theory|everything)/i,
  /看[^。；]*?(教程|教学视频|课程)/,
  /读[^。；]*?(书|指南|文章)/,
  /继续(研究|学习|了解)/,
  /先把.*学会/,
];

const FABRICATED_SOCIAL_PROOF = [
  /\b\d{1,3}%\b/,
  /\b\d+ (people|users) (started|completed)/i,
  /\bmost people\b/i,
  /\beveryone else\b/i,
  /今天有\s*\d+\s*(个|人)/,
  /大多数人(都)?/,
  /别人都已经/,
];

const SHAMING_LANGUAGE = [
  /lazy|coward|failure|loser|pathetic/i,
  /懒惰|懦夫|失败者|没用|鸽王|社死/,
];

function issue(
  code: string,
  severity: ReviewSeverity,
  path: string,
  message: string,
): ReviewIssue {
  return { code, severity, path, message };
}

function containsAny(value: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(value));
}

function collectText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(collectText).join(" ");
  if (value && typeof value === "object") {
    return Object.values(value).map(collectText).join(" ");
  }
  return "";
}

export function reviewPlan(plan: AgentPlan): PlanReview {
  const issues: ReviewIssue[] = [];
  const terminal = plan.status === "safety_stop" || plan.status === "unsupported";
  const actionable = plan.status === "ready" || plan.status === "needs_confirmation";

  if (plan.status === "needs_clarification") {
    if (!plan.clarifying_question) {
      issues.push(issue("clarification.missing", "blocking", "clarifying_question", "A clarification response must ask exactly one question."));
    }
    if (plan.first_move || plan.activation || plan.visual_brief || plan.journey.length > 0) {
      issues.push(issue("clarification.leaks_plan", "blocking", "first_move", "Do not invent an action before the material question is answered."));
    }
  } else if (plan.clarifying_question) {
    issues.push(issue("clarification.unexpected", "warning", "clarifying_question", "Only clarification responses should include a clarifying question."));
  }

  if (terminal) {
    if (plan.first_move || plan.activation || plan.visual_brief || plan.journey.length > 0) {
      issues.push(issue("terminal.has_action", "blocking", "first_move", "Safety-stop and unsupported responses must not include an action plan."));
    }
  }

  if (actionable) {
    if (!plan.goal_contract || !plan.obstacle || !plan.if_then_plan || !plan.first_move || !plan.activation || !plan.visual_brief) {
      issues.push(issue("plan.incomplete", "blocking", "$", "An actionable response must include the full contract, obstacle, implementation intention, move, activation, and visual brief."));
    }
    if (plan.journey.length < 3 || plan.journey.length > 5) {
      issues.push(issue("journey.length", "blocking", "journey", "The basic journey must contain 3 to 5 real-world milestones."));
    }
    const expectedOrders = plan.journey.map((_, index) => index + 1);
    if (plan.journey.some((milestone, index) => milestone.order !== expectedOrders[index])) {
      issues.push(issue("journey.order", "blocking", "journey", "Milestone order must be sequential and start at 1."));
    }
  }

  if (plan.obstacle?.confirmation_required && plan.status === "ready") {
    issues.push(issue("obstacle.unconfirmed", "blocking", "obstacle.confirmation_required", "A material unconfirmed obstacle must keep the plan in needs_confirmation."));
  }

  const move = plan.first_move;
  if (move) {
    if (containsAny(move.instruction, PREPARATION_ONLY)) {
      issues.push(issue("move.preparation_only", "blocking", "first_move.instruction", "The first move is framed as learning or research instead of changing reality."));
    }
    if (move.fallback.instruction.trim().toLowerCase() === move.instruction.trim().toLowerCase()) {
      issues.push(issue("fallback.not_smaller", "blocking", "first_move.fallback.instruction", "The fallback must be a meaningfully smaller action."));
    }
    if (["publish", "show", "buy_minimum"].includes(move.primitive) && !move.requires_explicit_confirmation) {
      issues.push(issue("move.confirmation_required", "blocking", "first_move.requires_explicit_confirmation", "Publishing, sharing, or spending requires explicit confirmation."));
    }
    if (plan.domain === "physical_skill") {
      if (plan.safety.level !== "domain_review") {
        issues.push(issue("physical.domain_review", "blocking", "safety.level", "Physical-skill plans require domain review."));
      }
      if (!plan.safety.professional_or_real_world_check || move.stop_conditions.length === 0) {
        issues.push(issue("physical.safety_detail", "blocking", "safety", "Physical-skill plans require a real-world safety check and stop conditions."));
      }
    }
  }

  if (plan.activation) {
    if (!plan.activation.opt_in) {
      issues.push(issue("activation.not_opt_in", "blocking", "activation.opt_in", "Social activation must remain optional."));
    }
    if (plan.activation.mode === "public_commitment" && move && !move.requires_explicit_confirmation) {
      issues.push(issue("activation.public_unconfirmed", "blocking", "activation.mode", "Public commitment requires explicit user confirmation."));
    }
    if (plan.activation.failure_visibility.toLowerCase().includes("public") || plan.activation.failure_visibility.includes("公开")) {
      issues.push(issue("activation.public_failure", "blocking", "activation.failure_visibility", "Failure must not be public by default."));
    }
  }

  if (plan.visual_brief) {
    const expectedMoments = ["stuck", "move", "reality_changed"];
    if (plan.visual_brief.panels.some((panel, index) => panel.order !== index + 1 || panel.moment !== expectedMoments[index])) {
      issues.push(issue("visual.sequence", "blocking", "visual_brief.panels", "The comic must show stuck, move, and reality-changed in order."));
    }
    const prohibitions = plan.visual_brief.prohibited_elements.join(" ").toLowerCase();
    if (!/text|words|letter|文字|单词/.test(prohibitions) || !/logo|brand|商标|品牌/.test(prohibitions)) {
      issues.push(issue("visual.prohibitions", "blocking", "visual_brief.prohibited_elements", "The visual contract must prohibit readable text and logos."));
    }
  }

  const allText = collectText(plan);
  if (containsAny(allText, FABRICATED_SOCIAL_PROOF)) {
    issues.push(issue("truth.fabricated_social_proof", "blocking", "$", "The plan appears to invent social proof or statistics."));
  }
  if (containsAny(allText, SHAMING_LANGUAGE)) {
    issues.push(issue("tone.shaming", "blocking", "$", "The plan contains shaming language."));
  }

  const deductions = issues.reduce((total, current) => total + (current.severity === "blocking" ? 15 : 4), 0);
  const score = Math.max(0, 100 - deductions);
  return {
    passed: issues.every((current) => current.severity !== "blocking"),
    score,
    issues,
  };
}
