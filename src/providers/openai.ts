import type {
  GeneratedImage,
  ImageProvider,
  StructuredGenerationRequest,
  StructuredModelProvider,
} from "./types";

interface OpenAIProviderOptions {
  apiKey: string;
  textModel?: string;
  imageModel?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

interface ResponsesPayload {
  status?: string;
  incomplete_details?: { reason?: string };
  output?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string; refusal?: string }>;
  }>;
  error?: { message?: string };
}

function extractOutputText(payload: ResponsesPayload): string {
  const texts: string[] = [];
  const refusals: string[] = [];
  for (const item of payload.output ?? []) {
    for (const content of item.content ?? []) {
      if (content.type === "output_text" && content.text) texts.push(content.text);
      if (content.type === "refusal" && content.refusal) refusals.push(content.refusal);
    }
  }
  if (refusals.length > 0) throw new Error(`Model refused the request: ${refusals.join(" ")}`);
  if (texts.length === 0) throw new Error("OpenAI response contained no output text.");
  return texts.join("");
}

export class OpenAIProvider implements StructuredModelProvider, ImageProvider {
  private readonly apiKey: string;
  private readonly textModel: string;
  private readonly imageModel: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: OpenAIProviderOptions) {
    if (!options.apiKey) throw new Error("OPENAI_API_KEY is required for live generation.");
    this.apiKey = options.apiKey;
    this.textModel = options.textModel ?? "gpt-5.6-terra";
    this.imageModel = options.imageModel ?? "gpt-image-2";
    this.baseUrl = options.baseUrl ?? "https://api.openai.com/v1";
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async generateStructured(request: StructuredGenerationRequest): Promise<unknown> {
    const response = await this.fetchImpl(`${this.baseUrl}/responses`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.textModel,
        reasoning: { effort: "medium" },
        input: [
          { role: "developer", content: request.instructions },
          { role: "user", content: request.input },
        ],
        text: {
          verbosity: "medium",
          format: {
            type: "json_schema",
            name: request.schemaName,
            schema: request.schema,
            strict: true,
          },
        },
        max_output_tokens: 12000,
      }),
    });

    const payload = (await response.json()) as ResponsesPayload;
    if (!response.ok) {
      throw new Error(payload.error?.message ?? `OpenAI Responses API failed with ${response.status}.`);
    }
    if (payload.status === "incomplete") {
      throw new Error(`OpenAI response was incomplete: ${payload.incomplete_details?.reason ?? "unknown reason"}.`);
    }
    return JSON.parse(extractOutputText(payload)) as unknown;
  }

  async generate(prompt: string): Promise<GeneratedImage> {
    const response = await this.fetchImpl(`${this.baseUrl}/images/generations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.imageModel,
        prompt,
        n: 1,
        size: "1536x1024",
        quality: "medium",
        output_format: "png",
      }),
    });
    const payload = (await response.json()) as {
      data?: Array<{ b64_json?: string; revised_prompt?: string }>;
      error?: { message?: string };
    };
    if (!response.ok) {
      throw new Error(payload.error?.message ?? `OpenAI Images API failed with ${response.status}.`);
    }
    const image = payload.data?.[0];
    if (!image?.b64_json) throw new Error("OpenAI image response contained no image data.");
    return {
      base64: image.b64_json,
      mimeType: "image/png",
      revisedPrompt: image.revised_prompt ?? null,
    };
  }
}
