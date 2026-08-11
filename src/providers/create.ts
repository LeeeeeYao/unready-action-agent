import { KimiProvider, type KimiReasoningEffort } from "./kimi";
import { OpenAIProvider } from "./openai";
import type { StructuredModelProvider } from "./types";

export type TextProviderName = "openai" | "kimi";

type ProviderEnvironment = Record<string, string | undefined>;

function textProviderName(value: string | undefined): TextProviderName {
  const normalized = value?.trim().toLowerCase() ?? "openai";
  if (normalized === "openai" || normalized === "kimi") return normalized;
  throw new Error(`UNREADY_TEXT_PROVIDER must be "openai" or "kimi", received "${value}".`);
}

function kimiReasoningEffort(value: string | undefined): KimiReasoningEffort {
  const normalized = value?.trim().toLowerCase() ?? "low";
  if (normalized === "low" || normalized === "high" || normalized === "max") return normalized;
  throw new Error(`UNREADY_KIMI_REASONING_EFFORT must be "low", "high", or "max", received "${value}".`);
}

function optionalTimeout(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const timeout = Number(value);
  if (!Number.isInteger(timeout) || timeout < 10_000 || timeout > 120_000) {
    throw new Error("UNREADY_MODEL_TIMEOUT_MS must be an integer between 10000 and 120000.");
  }
  return timeout;
}

export function createTextProviderFromEnv(
  environment: ProviderEnvironment = process.env,
): StructuredModelProvider {
  const provider = textProviderName(environment.UNREADY_TEXT_PROVIDER);
  if (provider === "kimi") {
    const apiKey = environment.KIMI_API_KEY ?? environment.MOONSHOT_API_KEY;
    if (!apiKey) {
      throw new Error("KIMI_API_KEY or MOONSHOT_API_KEY is required when UNREADY_TEXT_PROVIDER=kimi.");
    }
    const requestTimeoutMs = optionalTimeout(environment.UNREADY_MODEL_TIMEOUT_MS);
    return new KimiProvider({
      apiKey,
      textModel: environment.UNREADY_KIMI_TEXT_MODEL ?? "kimi-k3",
      baseUrl: environment.KIMI_BASE_URL ?? "https://api.moonshot.cn/v1",
      reasoningEffort: kimiReasoningEffort(environment.UNREADY_KIMI_REASONING_EFFORT),
      ...(requestTimeoutMs ? { requestTimeoutMs } : {}),
    });
  }

  const apiKey = environment.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is required when UNREADY_TEXT_PROVIDER=openai.");
  return new OpenAIProvider({
    apiKey,
    textModel: environment.UNREADY_OPENAI_TEXT_MODEL ?? environment.UNREADY_TEXT_MODEL ?? "gpt-5.6-terra",
    imageModel: environment.UNREADY_OPENAI_IMAGE_MODEL ?? environment.UNREADY_IMAGE_MODEL ?? "gpt-image-2",
    ...(environment.OPENAI_BASE_URL ? { baseUrl: environment.OPENAI_BASE_URL } : {}),
  });
}
