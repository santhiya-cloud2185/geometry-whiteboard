export type ImageGenerationProviderId = 'cloudflare' | 'gemini' | 'openai' | 'huggingface';

export type ImageDrawingStyle =
  | 'realistic'
  | 'graphite_pencil'
  | 'coloured_pencil'
  | 'watercolour'
  | 'digital_painting'
  | 'line_art';

export interface ImageGenerationRequest {
  prompt: string;
  style?: ImageDrawingStyle;
  aspectRatio?: string;
  width?: number;
  height?: number;
  modelId?: string;
}

export interface ImageGenerationResult {
  mimeType: string;
  base64Data: string;
  dataUrl: string;
  provider: ImageGenerationProviderId;
  modelId: string;
  revisedPrompt?: string;
}

export interface ImageGenerationProvider {
  readonly provider: ImageGenerationProviderId;
  readonly label: string;
  isConfigured(): boolean;
  getDefaultModelId(): string;
  generateImage(request: ImageGenerationRequest): Promise<ImageGenerationResult>;
}
