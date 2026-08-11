import type { AgentPlan } from "../agent/schema";

export function buildActionImagePrompt(plan: AgentPlan): string {
  if (!plan.visual_brief || !plan.first_move) {
    throw new Error("An actionable plan with a visual brief is required.");
  }
  const panels = plan.visual_brief.panels
    .map(
      (panel) =>
        `Panel ${panel.order}: ${panel.scene}. Character action: ${panel.character_action}. Key object: ${panel.key_object}. Emotion: ${panel.emotion}.`,
    )
    .join("\n");

  return [
    "Create one horizontal three-panel editorial comic that explains a single real-world first move.",
    "Visual language: warm off-white recycled paper, expressive dark-ink line drawing, one muted coral accent, large breathing room, adult and humane rather than childish, slightly imperfect hand-drawn marks.",
    "Use the same anonymous gender-neutral adult character and consistent clothing in all three panels.",
    panels,
    `The action being explained is: ${plan.first_move.instruction}`,
    "Composition: three equal panels, clear left-to-right progression, one dominant action per panel, recognizable objects, no decorative clutter.",
    `Do not include: ${plan.visual_brief.prohibited_elements.join(", ")}.`,
    "Critical: no readable words, letters, numbers, app logos, platform UI, speech bubbles, watermarks, checklists, trophies, leaderboards, or extra equipment. Leave any caption area blank; the product will render localized text separately.",
  ].join("\n\n");
}
