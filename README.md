# Unready Action Agent

> Stop preparing. Start something real.

Unready is an open-source Action Agent for people who keep postponing a meaningful goal until they feel fully prepared. It turns a vague intention into one small, safe action that changes something outside the screen.

中文：Unready（别准备了）不是待办清单或连续打卡工具。它帮助用户把“等我准备好了再做”拆成一个可以在 15 分钟内开始、会改变现实的第一步。

## What it does

Given a goal such as “publish my first 30-second video”, “learn to swim”, or “interview my first user”, the Agent returns structured JSON with:

- an observable, bounded basic goal;
- a tentative obstacle hypothesis, stated as a hypothesis rather than a diagnosis;
- a 3–5 step reality-based journey;
- one **First Move** that involves a real commitment, contact, booking, artifact, attempt, or share;
- a smaller fallback when the first move still feels too large;
- an if-then plan, optional consent-based social support, and a three-panel visual brief;
- explicit boundaries for physical skills, public sharing, spending, privacy, and urgent safety concerns.

It rejects plans that are only preparation, such as “watch more tutorials” or “compare equipment”. Model output must pass a Zod schema and a deterministic Plan Critic before it is accepted.

## Product principles

- **Start before ready.** The first move must create real-world contact, not more research.
- **No shame loops.** No streaks, leaderboards, fabricated social proof, or punishment for pausing.
- **Autonomy first.** Obstacle explanations are hypotheses. Sharing, support, and public action are always opt-in.
- **Safety before momentum.** The Agent does not provide clinical care, crisis planning, dangerous physical instructions, or high-stakes professional advice.
- **Privacy by default.** Do not send passwords, addresses, phone numbers, account credentials, or sensitive health details as goal context.

## Quick start

Requirements: Node.js 20 and pnpm 10.11+.

```bash
git clone https://github.com/<your-account>/unready-action-agent.git
cd unready-action-agent
pnpm install --frozen-lockfile
cp .env.example .env
```

Choose one text provider in `.env`.

```dotenv
# Kimi / Moonshot
UNREADY_TEXT_PROVIDER=kimi
KIMI_API_KEY=...
KIMI_BASE_URL=https://api.moonshot.cn/v1
UNREADY_KIMI_TEXT_MODEL=kimi-k3
UNREADY_KIMI_REASONING_EFFORT=low

# Or OpenAI
# UNREADY_TEXT_PROVIDER=openai
# OPENAI_API_KEY=...
# UNREADY_OPENAI_TEXT_MODEL=gpt-5.6-terra
```

Run an included scenario:

```bash
pnpm agent:run -- evals/cases/face-video.json
```

The command prints an `AgentRunResult`. A usable result has `blocked: false`, a non-null `plan`, and a passing `review`.

## Use the Agent in code

```ts
import { runUnreadyAgent } from "./src/agent/run.js";
import { createTextProviderFromEnv } from "./src/providers/create.js";

const result = await runUnreadyAgent(
  {
    locale: "en",
    goal: "Record and share my first 30-second face-to-camera opinion video.",
    wanted_for: "I want to share my real thoughts instead of only watching others.",
    previous_attempts: null,
    what_happens_when_starting: "I rerecord and imagine people I know judging me.",
    desired_started_state: null,
    available_time: "Tonight after 8:30, for 30 minutes.",
    location_context: null,
    budget_context: null,
    accessibility_context: null,
    preferred_support: "witness",
    user_confirmed_obstacle: null,
    user_rejected_obstacles: [],
    user_requested_intensity: null,
  },
  createTextProviderFromEnv(),
);

if (!result.blocked && result.plan) {
  console.log(result.plan.first_move);
}
```

The public runtime contract lives in [`src/agent/schema.ts`](src/agent/schema.ts). Use it to validate inputs and outputs at your own boundary.

## How the Agent works

```text
Goal context
  → safety preflight
  → structured model call
  → Zod schema validation
  → deterministic Plan Critic
  → one repair call at most
  → approved Action Plan or explicit block
```

The critic enforces key product rules, including a real-world first move, no fabricated social proof, and special safeguards for physical-skill goals. See [`skills/unready-action-agent`](skills/unready-action-agent) for the behavioral specification and prompt constraints.

## Providers

| Provider | API | Notes |
| --- | --- | --- |
| Kimi K3 | Moonshot Chat Completions | Uses `json_schema` structured output. Supports `low`, `high`, and `max` reasoning settings. |
| OpenAI | Responses API | Uses strict JSON Schema output. |

`MOONSHOT_API_KEY` is accepted as an alias for `KIMI_API_KEY`. Mainland China keys use `https://api.moonshot.cn/v1`; international keys use `https://api.moonshot.ai/v1`. Do not mix keys and endpoints from different regions.

Kimi is capable of producing a valid plan for the included Chinese and English cases. Latency can be substantial, especially when the Agent needs its one allowed repair call. Treat the timeout and model choice as product decisions, not hidden implementation details.

## Tests and evaluation

```bash
pnpm check
pnpm agent:review -- evals/fixtures/face-video.valid.json
pnpm agent:image-prompt -- evals/fixtures/face-video.valid.json
```

`pnpm check` runs type checking, unit tests, and frozen evaluations for:

1. publishing a first face-to-camera video despite fear of judgment;
2. beginning a safe, supervised swimming journey without over-buying equipment;
3. starting a real user interview for a personal project.

## Optional Web reference implementation

This repository also includes a small bilingual (`en`, `zh-CN`) Web experience that demonstrates the Agent flow:

```bash
pnpm dev
# then open http://localhost:3000/en
```

The UI is intentionally thin: goal → plan → leave the screen → return with a fact. It is not the primary package interface and stores no user journey history in the initial version.

For an invitation-only Cloudflare Workers preview:

```bash
pnpm build:cloudflare
pnpm preview:cloudflare
```

The Web beta requires `UNREADY_BETA_CODE` and `UNREADY_ACCESS_SECRET` in production. Never commit those values.

## Contributing

Contributions are welcome, especially new **de-identified** evaluation cases and deterministic review rules. Please do not add user conversations, production outputs, API keys, or personally identifying context to issues, pull requests, or fixtures.

Before opening a pull request, run `pnpm check`.

## License

[MIT](LICENSE) © 2026 Unready contributors
