import type {
  ImageGenerationProvider,
  ImageGenerationRequest,
  ImageGenerationResult,
} from '../types';
import { buildStyledImagePrompt } from './geminiImageProvider';

const DEFAULT_CLOUDFLARE_IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const REQUEST_TIMEOUT_MS = 45_000;

interface CloudflareImageJsonResponse {
  success?: boolean;
  result?: {
    image?: string;
  };
  errors?: Array<{
    code?: number;
    message?: string;
  }>;
}

export class CloudflareImageProvider implements ImageGenerationProvider {
  readonly provider = 'cloudflare' as const;
  readonly label = 'Cloudflare Workers AI';

  private getAccountId(): string | undefined {
    const id = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
    return id ? id : undefined;
  }

  private getApiToken(): string | undefined {
    const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
    return token ? token : undefined;
  }

  getDefaultModelId(): string {
    const envModel = process.env.CLOUDFLARE_IMAGE_MODEL?.trim();
    return envModel ? envModel : DEFAULT_CLOUDFLARE_IMAGE_MODEL;
  }

  isConfigured(): boolean {
    return Boolean(this.getAccountId() && this.getApiToken());
  }

  async generateImage(request: ImageGenerationRequest): Promise<ImageGenerationResult> {
    const accountId = this.getAccountId();
    const apiToken = this.getApiToken();
    if (!accountId || !apiToken) {
      throw new Error(
        'CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN must be configured on the server.'
      );
    }

    const prompt = request.prompt?.trim();
    if (!prompt) {
      throw new Error('Image generation prompt must be a non-empty string.');
    }

    const modelId = request.modelId?.trim() || this.getDefaultModelId();
    const styledPrompt = buildStyledImagePrompt(prompt, request.style ?? 'realistic');
    const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${modelId}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt: styledPrompt,
          steps: 4,
        }),
        signal: controller.signal,
      });

      if (response.status === 401 || response.status === 403) {
        throw new Error(
          'Cloudflare Workers AI authentication failed. Check CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN.'
        );
      }

      if (response.status === 429) {
        throw new Error(
          'Cloudflare Workers AI daily free Neuron quota or rate limit exceeded. Try again after 00:00 UTC.'
        );
      }

      const contentType = response.headers.get('content-type') || '';

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(
          `Cloudflare Workers AI request failed (${response.status}): ${errorText || response.statusText}`
        );
      }

      if (contentType.startsWith('image/')) {
        const buffer = Buffer.from(await response.arrayBuffer());
        if (buffer.length === 0) {
          throw new Error('Cloudflare Workers AI returned an empty image response.');
        }
        const base64Data = buffer.toString('base64');
        const mimeType = contentType.split(';')[0] || 'image/png';
        return {
          mimeType,
          base64Data,
          dataUrl: `data:${mimeType};base64,${base64Data}`,
          provider: this.provider,
          modelId,
          revisedPrompt: styledPrompt,
        };
      }

      const payload = (await response.json()) as CloudflareImageJsonResponse;
      if (payload.success === false) {
        const errMsg =
          payload.errors?.map((e) => e.message).filter(Boolean).join('; ') ||
          'Unknown Cloudflare Workers AI error.';
        throw new Error(`Cloudflare Workers AI error: ${errMsg}`);
      }

      const base64Data = payload.result?.image?.trim();
      if (!base64Data) {
        throw new Error('Cloudflare Workers AI returned no image data.');
      }

      const mimeType = 'image/png';
      return {
        mimeType,
        base64Data,
        dataUrl: `data:${mimeType};base64,${base64Data}`,
        provider: this.provider,
        modelId,
        revisedPrompt: styledPrompt,
      };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('Cloudflare Workers AI image generation timed out.');
      }
      throw error instanceof Error
        ? error
        : new Error(`Cloudflare Workers AI image generation failed: ${String(error)}`);
    } finally {
      clearTimeout(timeoutId);
    }
  }
}
