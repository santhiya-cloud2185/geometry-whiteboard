import type {
  ImageDrawingStyle,
  ImageGenerationProvider,
  ImageGenerationRequest,
  ImageGenerationResult,
} from '../types';
import { getAiCredential } from '../../../services/aiCredentialsStore';

const DEFAULT_GEMINI_IMAGE_MODEL = 'gemini-2.5-flash-image';

const STYLE_PROMPT_PREFIX: Record<ImageDrawingStyle, string> = {
  realistic:
    'Create a highly detailed, realistic illustration with natural lighting, rich textures, and accurate anatomy',
  graphite_pencil:
    'Create a detailed graphite pencil sketch on clean white paper, with realistic shading, cross-hatching, and fine pencil strokes',
  coloured_pencil:
    'Create a detailed coloured pencil artwork on clean white paper, with rich layered pigment, fine texture, and natural shading',
  watercolour:
    'Create a detailed watercolour painting on clean white paper, with soft pigment washes, natural colour blending, and delicate brushwork',
  digital_painting:
    'Create a rich, detailed digital painting with natural lighting, depth, and crisp artistic detail',
  line_art:
    'Create clean, detailed black-and-white line art illustration on a pure white background with crisp ink lines',
};

export function buildStyledImagePrompt(prompt: string, style: ImageDrawingStyle = 'realistic'): string {
  const prefix = STYLE_PROMPT_PREFIX[style] ?? STYLE_PROMPT_PREFIX.realistic;
  return `${prefix}. Subject: ${prompt.trim()}. Clean white background suitable for a whiteboard. Do not include any pencil, pen, drawing tools, icons, watermarks, or UI overlays in the image.`;
}

async function loadGoogleGenAI() {
  const mod = await import('@google/genai');
  return mod.GoogleGenAI;
}

export class GeminiImageProvider implements ImageGenerationProvider {
  readonly provider = 'gemini' as const;
  readonly label = 'Google Gemini Image Generation';

  private getApiKey(): string | undefined {
    return getAiCredential('GEMINI_API_KEY');
  }

  getDefaultModelId(): string {
    const envModel = process.env.GEMINI_IMAGE_MODEL?.trim();
    return envModel ? envModel : DEFAULT_GEMINI_IMAGE_MODEL;
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  async generateImage(request: ImageGenerationRequest): Promise<ImageGenerationResult> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }

    const prompt = request.prompt?.trim();
    if (!prompt) {
      throw new Error('Image generation prompt must be a non-empty string.');
    }

    const modelId = request.modelId?.trim() || this.getDefaultModelId();
    const styledPrompt = buildStyledImagePrompt(prompt, request.style ?? 'realistic');

    const GoogleGenAI = await loadGoogleGenAI();
    const ai = new GoogleGenAI({ apiKey });

    try {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: styledPrompt,
        config: {
          responseModalities: ['IMAGE'],
        },
      });

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const imagePart = parts.find((part) => Boolean(part.inlineData?.data));
      const base64Data = imagePart?.inlineData?.data;
      const mimeType = imagePart?.inlineData?.mimeType || 'image/png';

      if (!base64Data) {
        throw new Error('Gemini image model returned no image data.');
      }

      return {
        mimeType,
        base64Data,
        dataUrl: `data:${mimeType};base64,${base64Data}`,
        provider: this.provider,
        modelId,
        revisedPrompt: styledPrompt,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        throw new Error(
          `Gemini image generation quota/billing is unavailable for model "${modelId}". Enable paid billing in Google AI Studio or check your quota.`
        );
      }
      throw new Error(`Gemini image generation failed: ${message}`);
    }
  }
}
