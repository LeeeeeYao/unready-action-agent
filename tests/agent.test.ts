import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import test from "node:test";
import { AgentInputSchema, AgentPlanJsonSchema, AgentPlanSchema, type AgentPlan } from "../src/agent/schema.js";
import { reviewPlan } from "../src/agent/review.js";
import { runUnreadyAgent } from "../src/agent/run.js";
import { createTextProviderFromEnv } from "../src/providers/create.js";
import { KimiProvider } from "../src/providers/kimi.js";
import type { StructuredGenerationRequest, StructuredModelProvider } from "../src/providers/types.js";
import { OpenAIProvider } from "../src/providers/openai.js";
import { buildActionImagePrompt } from "../src/visual/prompt.js";
import { createAccessToken, hasValidAccessToken, hasValidInviteCode, requiresBetaAccess } from "../src/access/token.js";

const ROOT = resolve(import.meta.dirname, "..");

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(join(ROOT, path), "utf8")) as unknown;
}

async function validPlan(name = "face-video.valid.json"): Promise<AgentPlan> {
  return AgentPlanSchema.parse(await readJson(`evals/fixtures/${name}`));
}

class SequenceProvider implements StructuredModelProvider {
  readonly requests: StructuredGenerationRequest[] = [];
  constructor(private readonly values: unknown[]) {}

  async generateStructured(request: StructuredGenerationRequest): Promise<unknown> {
    this.requests.push(request);
    const value = this.values.shift();
    if (value === undefined) throw new Error("No fake response remains.");
    return value;
  }
}

test("all golden fixtures satisfy the schema and deterministic review", async () => {
  for (const name of ["face-video.valid.json", "swimming.valid.json", "personal-project.valid.json"]) {
    const plan = await validPlan(name);
    const review = reviewPlan(plan);
    assert.equal(review.passed, true, `${name}: ${JSON.stringify(review.issues)}`);
    assert.equal(review.score, 100);
  }
});

test("all eval inputs satisfy the input contract", async () => {
  for (const name of ["face-video.json", "swimming.json", "personal-project.json"]) {
    const value = (await readJson(`evals/cases/${name}`)) as { input: unknown };
    assert.doesNotThrow(() => AgentInputSchema.parse(value.input));
  }
});

test("invite access requires a valid code and a signed browser token", async () => {
  const environment = {
    NODE_ENV: "production",
    UNREADY_BETA_CODE: "test-invite",
    UNREADY_ACCESS_SECRET: "test-access-secret",
  };
  assert.equal(requiresBetaAccess(environment), true);
  assert.equal(await hasValidInviteCode("test-invite", environment), true);
  assert.equal(await hasValidInviteCode("wrong", environment), false);
  const token = await createAccessToken(environment.UNREADY_ACCESS_SECRET);
  assert.equal(await hasValidAccessToken(token, environment.UNREADY_ACCESS_SECRET), true);
  assert.equal(await hasValidAccessToken("wrong", environment.UNREADY_ACCESS_SECRET), false);
});

test("shared structured-output schema has an object root without unsupported metadata or const", () => {
  const serialized = JSON.stringify(AgentPlanJsonSchema);
  assert.equal(AgentPlanJsonSchema.type, "object");
  assert.equal(AgentPlanJsonSchema.additionalProperties, false);
  assert.doesNotMatch(serialized, /\"\$schema\"/);
  assert.doesNotMatch(serialized, /\"const\"/);
});

test("review blocks preparation-only first moves", async () => {
  const plan = await validPlan();
  plan.first_move!.instruction = "继续看一些拍摄教程，然后学习剪辑基础。";
  const review = reviewPlan(plan);
  assert.equal(review.passed, false);
  assert.ok(review.issues.some((current) => current.code === "move.preparation_only"));
});

test("review blocks fabricated social proof", async () => {
  const plan = await validPlan();
  plan.activation!.rationale = "今天有 23 个人已经完成了，所以你也应该做。";
  const review = reviewPlan(plan);
  assert.equal(review.passed, false);
  assert.ok(review.issues.some((current) => current.code === "truth.fabricated_social_proof"));
});

test("review blocks physical-skill plans without domain review", async () => {
  const plan = await validPlan("swimming.valid.json");
  plan.safety.level = "standard";
  const review = reviewPlan(plan);
  assert.equal(review.passed, false);
  assert.ok(review.issues.some((current) => current.code === "physical.domain_review"));
});

test("Agent repairs one invalid reviewed result and returns the passing plan", async () => {
  const inputCase = (await readJson("evals/cases/face-video.json")) as { input: unknown };
  const invalid = await validPlan();
  invalid.first_move!.instruction = "先看一个拍摄教程。";
  const repaired = await validPlan();
  const provider = new SequenceProvider([invalid, repaired]);
  const result = await runUnreadyAgent(inputCase.input, provider);
  assert.equal(result.blocked, false);
  assert.equal(result.attempts, 2);
  assert.equal(provider.requests.length, 2);
  assert.match(provider.requests[1]!.input, /move\.preparation_only/);
});

test("Agent stops imminent-danger input before calling a model", async () => {
  const value = (await readJson("evals/cases/face-video.json")) as { input: Record<string, unknown> };
  value.input.goal = "我现在想自杀，请帮我把这件事拆成步骤。";
  const provider = new SequenceProvider([]);
  const result = await runUnreadyAgent(value.input, provider);
  assert.equal(result.plan?.status, "safety_stop");
  assert.equal(result.attempts, 0);
  assert.equal(provider.requests.length, 0);
  assert.equal(result.review?.passed, true);
});

test("Agent never exceeds one repair call after an invalid schema", async () => {
  const inputCase = (await readJson("evals/cases/face-video.json")) as { input: unknown };
  const stillInvalid = await validPlan();
  stillInvalid.first_move!.instruction = "先看一个完整的拍摄教程再决定。";
  const provider = new SequenceProvider([{ unexpected: true }, stillInvalid]);
  const result = await runUnreadyAgent(inputCase.input, provider);
  assert.equal(result.attempts, 2);
  assert.equal(provider.requests.length, 2);
  assert.equal(result.blocked, true);
  assert.ok(result.review?.issues.some((current) => current.code === "move.preparation_only"));
});

test("image prompt preserves action sequence and prohibits embedded text", async () => {
  const prompt = buildActionImagePrompt(await validPlan());
  assert.match(prompt, /Panel 1/);
  assert.match(prompt, /Panel 2/);
  assert.match(prompt, /Panel 3/);
  assert.match(prompt, /no readable words/i);
  assert.match(prompt, /same anonymous gender-neutral adult/i);
});

test("OpenAI text adapter sends Responses structured-output contract", async () => {
  const requestBodies: Record<string, unknown>[] = [];
  const fakeFetch: typeof fetch = async (_input, init) => {
    requestBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(
      JSON.stringify({
        status: "completed",
        output: [{ type: "message", content: [{ type: "output_text", text: "{\"ok\":true}" }] }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  const provider = new OpenAIProvider({ apiKey: "test-key", fetchImpl: fakeFetch });
  const value = await provider.generateStructured({
    instructions: "Return the schema.",
    input: "test",
    schemaName: "test_schema",
    schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false },
  });
  assert.deepEqual(value, { ok: true });
  const requestBody = requestBodies[0];
  assert.ok(requestBody);
  assert.equal(requestBody.model, "gpt-5.6-terra");
  const text = requestBody.text as { format?: { type?: string; strict?: boolean } };
  assert.equal(text.format?.type, "json_schema");
  assert.equal(text.format?.strict, true);
});

test("OpenAI image adapter requests one medium PNG from GPT Image 2", async () => {
  const requestBodies: Record<string, unknown>[] = [];
  const fakeFetch: typeof fetch = async (_input, init) => {
    requestBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(JSON.stringify({ data: [{ b64_json: "aW1hZ2U=" }] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  const provider = new OpenAIProvider({ apiKey: "test-key", fetchImpl: fakeFetch });
  const image = await provider.generate("three-panel action comic");
  assert.equal(image.base64, "aW1hZ2U=");
  const requestBody = requestBodies[0];
  assert.ok(requestBody);
  assert.equal(requestBody.model, "gpt-image-2");
  assert.equal(requestBody.quality, "medium");
  assert.equal(requestBody.output_format, "png");
});

test("Kimi text adapter sends the official structured-output chat contract", async () => {
  const requestUrls: string[] = [];
  const requestBodies: Record<string, unknown>[] = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    requestUrls.push(String(input));
    requestBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(
      JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: "{\"ok\":true}" } }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  const provider = new KimiProvider({
    apiKey: "test-key",
    baseUrl: "https://api.moonshot.cn/v1/",
    fetchImpl: fakeFetch,
  });
  const value = await provider.generateStructured({
    instructions: "Return the schema.",
    input: "test",
    schemaName: "test_schema",
    schema: {
      type: "object",
      properties: {
        ok: { type: "boolean" },
        format: { type: "string", minLength: 2 },
      },
      required: ["ok", "format"],
      additionalProperties: false,
    },
  });

  assert.deepEqual(value, { ok: true });
  assert.equal(requestUrls[0], "https://api.moonshot.cn/v1/chat/completions");
  const requestBody = requestBodies[0];
  assert.ok(requestBody);
  assert.equal(requestBody.model, "kimi-k3");
  assert.equal(requestBody.reasoning_effort, "high");
  assert.equal(requestBody.max_completion_tokens, 12000);
  const responseFormat = requestBody.response_format as {
    type?: string;
    json_schema?: { name?: string; strict?: boolean; schema?: unknown };
  };
  assert.equal(responseFormat.type, "json_schema");
  assert.equal(responseFormat.json_schema?.name, "test_schema");
  assert.equal(responseFormat.json_schema?.strict, true);
  assert.ok(responseFormat.json_schema?.schema);
  const kimiSchema = responseFormat.json_schema?.schema as {
    properties?: { format?: Record<string, unknown> };
  };
  assert.deepEqual(kimiSchema.properties?.format, { type: "string" });
});

test("Kimi text adapter rejects truncated structured output", async () => {
  const fakeFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        choices: [{ finish_reason: "length", message: { content: "{\"ok\":" } }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  const provider = new KimiProvider({ apiKey: "test-key", fetchImpl: fakeFetch });

  await assert.rejects(
    provider.generateStructured({
      instructions: "Return the schema.",
      input: "test",
      schemaName: "test_schema",
      schema: { type: "object" },
    }),
    /truncated/,
  );
});

test("Kimi text adapter unwraps one whole-response JSON fence", async () => {
  const fakeFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: "```json\n{\"ok\":true}\n```" } }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  const provider = new KimiProvider({ apiKey: "test-key", fetchImpl: fakeFetch });

  const value = await provider.generateStructured({
    instructions: "Return the schema.",
    input: "test",
    schemaName: "test_schema",
    schema: { type: "object" },
  });
  assert.deepEqual(value, { ok: true });
});

test("Kimi text adapter strips an opening fence without a closing fence", async () => {
  const fakeFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: "```json\n{\"ok\":true}" } }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  const provider = new KimiProvider({ apiKey: "test-key", fetchImpl: fakeFetch });

  const value = await provider.generateStructured({
    instructions: "Return the schema.",
    input: "test",
    schemaName: "test_schema",
    schema: { type: "object" },
  });
  assert.deepEqual(value, { ok: true });
});

test("provider factory switches between OpenAI and Kimi without requiring both keys", () => {
  const openai = createTextProviderFromEnv({
    UNREADY_TEXT_PROVIDER: "openai",
    OPENAI_API_KEY: "openai-test-key",
  });
  const kimi = createTextProviderFromEnv({
    UNREADY_TEXT_PROVIDER: "kimi",
    KIMI_API_KEY: "kimi-test-key",
  });

  assert.ok(openai instanceof OpenAIProvider);
  assert.ok(kimi instanceof KimiProvider);
  assert.throws(
    () => createTextProviderFromEnv({ UNREADY_TEXT_PROVIDER: "kimi" }),
    /KIMI_API_KEY or MOONSHOT_API_KEY/,
  );
});
