import { CloudflareImageProvider } from './providers/cloudflareImageProvider';
import { GeminiImageProvider } from './providers/geminiImageProvider';
import type { ImageGenerationProvider, ImageGenerationProviderId } from './types';

export interface ImageProviderStatusSummary {
  provider: ImageGenerationProviderId;
  label: string;
  configured: boolean;
  defaultModelId: string;
}

export class ImageGenerationRegistry {
  private readonly providers: ImageGenerationProvider[];

  constructor(providers?: ImageGenerationProvider[]) {
    this.providers = providers ?? [new CloudflareImageProvider(), new GeminiImageProvider()];
  }

  getProviders(): ImageProviderStatusSummary[] {
    return this.providers.map((p) => ({
      provider: p.provider,
      label: p.label,
      configured: p.isConfigured(),
      defaultModelId: p.getDefaultModelId(),
    }));
  }

  getProvider(providerId: ImageGenerationProviderId): ImageGenerationProvider | undefined {
    return this.providers.find((p) => p.provider === providerId);
  }

  getDefaultConfiguredProvider(): ImageGenerationProvider | undefined {
    const preferredId = process.env.IMAGE_GENERATION_PROVIDER?.trim() as
      | ImageGenerationProviderId
      | undefined;
    if (preferredId) {
      const preferred = this.getProvider(preferredId);
      if (preferred?.isConfigured()) {
        return preferred;
      }
    }
    return this.providers.find((p) => p.isConfigured());
  }
}

export const defaultImageGenerationRegistry = new ImageGenerationRegistry();
