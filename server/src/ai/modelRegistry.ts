import { ClaudeProvider } from './providers/claudeProvider';
import { GeminiProvider } from './providers/geminiProvider';
import { GroqProvider } from './providers/groqProvider';
import { OpenAIProvider } from './providers/openaiProvider';
import type { AIModelInfo, AIProvider, AIProviderId } from './types';

export interface ProviderStatusSummary {
  provider: AIProviderId;
  label: string;
  configured: boolean;
}

export class ModelRegistry {
  private readonly providers: AIProvider[];

  constructor(providers?: AIProvider[]) {
    this.providers = providers ?? [
      new GeminiProvider(),
      new GroqProvider(),
      new OpenAIProvider(),
      new ClaudeProvider(),
    ];
  }

  getProviders(): ProviderStatusSummary[] {
    return this.providers.map((p) => ({
      provider: p.provider,
      label: p.label,
      configured: p.isConfigured(),
    }));
  }

  getModels(): AIModelInfo[] {
    return this.providers.flatMap((p) => p.getModels());
  }

  getProvider(providerId: AIProviderId): AIProvider | undefined {
    return this.providers.find((p) => p.provider === providerId);
  }

  getDefaultConfiguredProvider(): AIProvider | undefined {
    return this.providers.find((p) => p.isConfigured());
  }
}

export const defaultModelRegistry = new ModelRegistry();