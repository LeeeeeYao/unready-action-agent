import type {
  StructuredGenerationRequest,
  StructuredModelProvider,
} from "./types";

export type KimiReasoningEffort = "low" | "high" | "max";

interface KimiProviderOptions {
  apiKey: string;
  textModel?: string;
  baseUrl?: string;
  reasoningEffort?: KimiReasoningEffort;
  requestTimeoutMs?: number;
  fetchImpl?: typeof fetch;
}

interface ChatCompletionPayload {
  choices?: Array<{
    finish_reason?: string | null;
    message?: { content?: string | null };
  }>;
  error?: { message?: string; type?: string };
}

const MFJS_SCHEMA_KEYWORDS = new Set([
  "$defs",
  "$ref",
  "additionalProperties",
  "anyOf",
  "default",
  "description",
  "enum",
  "items",
  "properties",
  "required",
  "type",
]);

function toMoonshotFlavoredSchema(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;

  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!MFJS_SCHEMA_KEYWORDS.has(key)) continue;
    if ((key === "properties" || key === "$defs") && entry && typeof entry === "object" && !Array.isArray(entry)) {
      result[key] = Object.fromEntries(
        Object.entries(entry).map(([name, schema]) => [name, toMoonshotFlavoredSchema(schema)]),
      );
      continue;
    }
    if (key === "anyOf" && Array.isArray(entry)) {
      result[key] = entry.map(toMoonshotFlavoredSchema);
      continue;
    }
    if (key === "items") {
      result[key] = toMoonshotFlavoredSchema(entry);
      continue;
    }
    if (key === "additionalProperties" && entry && typeof entry === "object") {
      result[key] = toMoonshotFlavoredSchema(entry);
      continue;
    }
    result[key] = entry;
  }
  return result;
}

function withoutTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function structuredJsonText(content: string): string {
  let result = content.trim();
  result = result.replace(/^```(?:json)?\s*/i, "");
  result = result.replace(/\s*```\s*$/i, "");
  return result.trim();
}

export class KimiProvider implements StructuredModelProvider {
  private readonly apiKey: string;
  private readonly textModel: string;
  private readonly baseUrl: string;
  private readonly reasoningEffort: KimiReasoningEffort;
  private readonly fetchImpl: typeof fetch;
  private readonly requestTimeoutMs: number;

  constructor(options: KimiProviderOptions) {
    if (!options.apiKey) throw new Error("KIMI_API_KEY or MOONSHOT_API_KEY is required for Kimi generation.");
    this.apiKey = options.apiKey;
    this.textModel = options.textModel ?? "kimi-k3";
    this.baseUrl = withoutTrailingSlash(options.baseUrl ?? "https://api.moonshot.cn/v1");
    this.reasoningEffort = options.reasoningEffort ?? "high";
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.requestTimeoutMs = options.requestTimeoutMs ?? 75_000;
  }

  async generateStructured(request: StructuredGenerationRequest): Promise<unknown> {
    const response = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(this.requestTimeoutMs),
      body: JSON.stringify({
        model: this.textModel,
        messages: [
          { role: "system", content: request.instructions },
          { role: "user", content: request.input },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: request.schemaName,
            schema: toMoonshotFlavoredSchema(request.schema),
            strict: true,
          },
        },
        reasoning_effort: this.reasoningEffort,
        max_completion_tokens: 12000,
      }),
    });

    const payload = (await response.json()) as ChatCompletionPayload;
    if (!response.ok) {
      const detail = payload.error?.message ?? payload.error?.type;
      throw new Error(detail ?? `Kimi Chat Completions API failed with ${response.status}.`);
    }

    const choice = payload.choices?.[0];
    if (choice?.finish_reason === "length") {
      throw new Error("Kimi response was truncated because it reached max_completion_tokens.");
    }
    if (choice?.finish_reason && choice.finish_reason !== "stop") {
      throw new Error(`Kimi did not complete the structured response: ${choice.finish_reason}.`);
    }
    const content = choice?.message?.content;
    if (!content) throw new Error("Kimi response contained no output text.");
    return JSON.parse(structuredJsonText(content)) as unknown;
  }
}
