export interface StructuredGenerationRequest {
  instructions: string;
  input: string;
  schemaName: string;
  schema: Record<string, unknown>;
}

export interface StructuredModelProvider {
  generateStructured(request: StructuredGenerationRequest): Promise<unknown>;
}

export interface GeneratedImage {
  base64: string;
  mimeType: "image/png" | "image/webp" | "image/jpeg";
  revisedPrompt: string | null;
}

export interface ImageProvider {
  generate(prompt: string): Promise<GeneratedImage>;
}
