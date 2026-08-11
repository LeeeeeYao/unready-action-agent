"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { AgentPlan } from "../agent/schema";
import type { AgentRunResult } from "../agent/run";

type Stage = "form" | "plan" | "away" | "return" | "done";
type Support = "unknown" | "solo" | "witness" | "together";

function nullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function textList(values: string[]) {
  return values.filter(Boolean).map((value) => <li key={value}>{value}</li>);
}

export function StartExperience({ locale }: { locale: string }) {
  const t = useTranslations();
  const [stage, setStage] = useState<Stage>("form");
  const [goal, setGoal] = useState("");
  const [wantedFor, setWantedFor] = useState("");
  const [stuck, setStuck] = useState("");
  const [availableTime, setAvailableTime] = useState("");
  const [support, setSupport] = useState<Support>("unknown");
  const [plan, setPlan] = useState<AgentPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [returnChoice, setReturnChoice] = useState<"did" | "not_yet" | "external" | null>(null);
  const [beforeScore, setBeforeScore] = useState(6);
  const [afterScore, setAfterScore] = useState(4);
  const [fact, setFact] = useState("");
  const firstMove = plan?.first_move ?? null;
  const activeMove = reduced ? firstMove?.fallback ?? null : firstMove;

  const runtimePrompt = useMemo(() => ({
    locale,
    goal: nullable(goal),
    wanted_for: nullable(wantedFor),
    previous_attempts: null,
    what_happens_when_starting: nullable(stuck),
    desired_started_state: null,
    available_time: nullable(availableTime),
    location_context: null,
    budget_context: null,
    accessibility_context: null,
    preferred_support: support,
    user_confirmed_obstacle: null,
    user_rejected_obstacles: [],
    user_requested_intensity: null,
  }), [availableTime, goal, locale, stuck, support, wantedFor]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (goal.trim().length < 3) {
      setError(t("Start.errorGoal"));
      return;
    }

    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 170_000);
    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(runtimePrompt),
        signal: controller.signal,
      });
      const result = (await response.json()) as AgentRunResult & { messageKey?: string };
      if (!response.ok || !result.plan || result.blocked) {
        setError(result.messageKey === "agent_unavailable" ? t("Start.errorGeneric") : t("Start.blocked"));
        return;
      }
      setPlan(result.plan);
      setStage("plan");
    } catch {
      setError(t("Start.errorGeneric"));
    } finally {
      window.clearTimeout(timeout);
      setLoading(false);
    }
  }

  async function copyMove() {
    if (!activeMove) return;
    await navigator.clipboard?.writeText(activeMove.instruction);
  }

  if (stage === "form") {
    return (
      <section className="experience-intro">
        <p className="eyebrow">{t("Start.eyebrow")}</p>
        <h1>{t("Start.title")}</h1>
        <p className="experience-lede">{t("Start.intro")}</p>
        <form className="goal-form" onSubmit={submit} noValidate>
          <label className="field field-major">
            <span>{t("Start.goalLabel")}</span>
            <textarea value={goal} onChange={(event) => setGoal(event.target.value)} placeholder={t("Start.goalPlaceholder")} rows={3} maxLength={1200} autoFocus />
          </label>
          <label className="field">
            <span>{t("Start.whyLabel")}</span>
            <textarea value={wantedFor} onChange={(event) => setWantedFor(event.target.value)} placeholder={t("Start.whyPlaceholder")} rows={2} maxLength={1200} />
          </label>
          <label className="field">
            <span>{t("Start.stuckLabel")}</span>
            <textarea value={stuck} onChange={(event) => setStuck(event.target.value)} placeholder={t("Start.stuckPlaceholder")} rows={2} maxLength={1200} />
          </label>
          <div className="form-pair">
            <label className="field">
              <span>{t("Start.timeLabel")}</span>
              <input value={availableTime} onChange={(event) => setAvailableTime(event.target.value)} placeholder={t("Start.timePlaceholder")} maxLength={400} />
            </label>
            <label className="field">
              <span>{t("Start.supportLabel")}</span>
              <select value={support} onChange={(event) => setSupport(event.target.value as Support)}>
                <option value="unknown">—</option>
                <option value="solo">{t("Start.supportSolo")}</option>
                <option value="witness">{t("Start.supportWitness")}</option>
                <option value="together">{t("Start.supportTogether")}</option>
              </select>
            </label>
          </div>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <button className="primary-button" type="submit" disabled={loading}>
            {loading ? t("Start.loading") : t("Start.submit")} <span aria-hidden="true">↗</span>
          </button>
          <p className="privacy-note">{t("Start.privacy")}</p>
        </form>
      </section>
    );
  }

  if (stage === "plan" && plan && firstMove && activeMove) {
    return (
      <section className="plan-stage">
        <p className="eyebrow">{t("Plan.eyebrow")}</p>
        <div className="plan-heading">
          <div>
            <p className="label-caps">{t("Plan.goal")}</p>
            <h1>{plan.goal_contract?.observable_outcome}</h1>
          </div>
          <span className="plan-status">{reduced ? "SMALLER" : "FIRST"}</span>
        </div>

        {plan.obstacle ? (
          <article className="mirror-card">
            <p className="label-caps">{t("Plan.mirror")}</p>
            <p>{plan.obstacle.mirror}</p>
          </article>
        ) : null}

        {plan.two_futures?.use_it ? (
          <section className="future-grid">
            <article><p className="label-caps">{t("Plan.futures")} · A</p><p>{plan.two_futures.unchanged_future}</p></article>
            <article><p className="label-caps">{t("Plan.futures")} · B</p><p>{plan.two_futures.action_future}</p></article>
          </section>
        ) : null}

        <article className="move-ticket">
          <div className="ticket-topline">
            <p className="label-caps">{t("Plan.moveLabel")}</p>
            <span>{reduced ? "↘" : "→"}</span>
          </div>
          <h2>{reduced ? t("Plan.fallback") : firstMove.title}</h2>
          <p className="move-instruction">{activeMove.instruction}</p>
          <div className="move-meta">
            {!reduced ? <span>{t("Plan.startNow", { minutes: firstMove.start_within_minutes })}</span> : null}
            {!reduced ? <span>{t("Plan.finishBy", { hours: firstMove.complete_within_hours })}</span> : null}
          </div>
          <div className="ticket-tear" aria-hidden="true" />
          <section className="move-explainer">
            <div><p className="label-caps">{t("Plan.whyItWorks")}</p><p>{reduced ? firstMove.why_this_changes_reality : firstMove.why_this_changes_reality}</p></div>
            <div><p className="label-caps">{t("Plan.needs")}</p><ul>{textList(firstMove.minimum_requirements)}</ul></div>
            {!reduced ? <div className="avoid-list"><p className="label-caps">{t("Plan.avoid")}</p><ul>{textList(firstMove.forbidden_preparation)}</ul></div> : null}
          </section>
        </article>

        {plan.visual_brief ? <VisualComic plan={plan} /> : null}

        <section className="autonomy-note">
          <p className="label-caps">{t("Plan.confirmTitle")}</p>
          <p>{t("Plan.confirmText")}</p>
        </section>
        <div className="plan-actions">
          <button className="secondary-button" type="button" onClick={() => setReduced(true)}>{t("Plan.notQuite")}</button>
          <button className="primary-button" type="button" onClick={() => setStage("away")}>{t("Plan.commit")} <span aria-hidden="true">↗</span></button>
        </div>
      </section>
    );
  }

  if (stage === "away" && activeMove) {
    return (
      <section className="away-stage">
        <p className="eyebrow">{t("Away.eyebrow")}</p>
        <h1>{t("Away.title")}</h1>
        <p className="experience-lede">{t("Away.intro")}</p>
        <article className="away-action"><p className="label-caps">{t("Away.action")}</p><p>{activeMove.instruction}</p></article>
        <div className="away-actions">
          <button className="secondary-button" type="button" onClick={() => void copyMove()}>{t("Away.copy")}</button>
          <button className="primary-button" type="button" onClick={() => setStage("return")}>{t("Away.return")} <span aria-hidden="true">↗</span></button>
        </div>
        {!reduced ? <button className="text-button" type="button" onClick={() => { setReduced(true); setStage("plan"); }}>{t("Away.reduce")}</button> : null}
      </section>
    );
  }

  if (stage === "return") {
    return (
      <section className="return-stage">
        <p className="eyebrow">{t("Return.eyebrow")}</p>
        <h1>{t("Return.title")}</h1>
        <div className="return-choices">
          {([
            ["did", t("Return.didIt")],
            ["not_yet", t("Return.notYet")],
            ["external", t("Return.external")],
          ] as const).map(([value, label]) => <button className={returnChoice === value ? "choice-button active" : "choice-button"} key={value} type="button" onClick={() => setReturnChoice(value)}>{label}</button>)}
        </div>
        {returnChoice ? (
          <div className="reflection-form">
            <ScoreField label={t("Return.before")} value={beforeScore} onChange={setBeforeScore} />
            <ScoreField label={t("Return.after")} value={afterScore} onChange={setAfterScore} />
            <label className="field"><span>{t("Return.fact")}</span><textarea value={fact} onChange={(event) => setFact(event.target.value)} placeholder={t("Return.factPlaceholder")} rows={3} maxLength={800} /></label>
            <button className="primary-button" type="button" onClick={() => setStage("done")}>{t("Return.finish")} <span aria-hidden="true">↗</span></button>
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <section className="done-stage">
      <span className="done-mark" aria-hidden="true">✓</span>
      <p className="eyebrow">UNREADY</p>
      <h1>{t("Return.doneTitle")}</h1>
      <p className="experience-lede">{t("Return.doneText")}</p>
      <Link className="secondary-link" href={`/${locale}/start`}>{t("Return.startAnother")}</Link>
    </section>
  );
}

function ScoreField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <fieldset className="score-field">
      <legend>{label}</legend>
      <div>
        {Array.from({ length: 10 }, (_, index) => index + 1).map((score) => (
          <button
            aria-pressed={score === value}
            className={score === value ? "score-button active" : "score-button"}
            key={score}
            type="button"
            onClick={() => onChange(score)}
          >
            {score}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function VisualComic({ plan }: { plan: AgentPlan }) {
  const t = useTranslations("Plan");
  const labels = [t("comicNow"), t("comicMove"), t("comicChanged")];
  const panels = plan.visual_brief?.panels ?? [];
  return (
    <section className="visual-comic" aria-label={plan.visual_brief?.alt_text}>
      {panels.map((panel, index) => (
        <article className={`comic-panel panel-${panel.moment}`} key={panel.order}>
          <span>{labels[index]}</span>
          <div className="comic-figure" aria-hidden="true"><i /><b /><em /></div>
          <p>{panel.character_action}</p>
        </article>
      ))}
    </section>
  );
}
