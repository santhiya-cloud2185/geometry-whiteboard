import type { AIGenerateInput, AIGenerateResult, AIModelInfo, AIProvider } from '../types';

// Future env var to check in isConfigured(): process.env.OPENAI_API_KEY
export class OpenAIProvider implements AIProvider {
  readonly provider = 'openai' as const;
  readonly label = 'OpenAI';

  isConfigured(): boolean {
    // Returning false for now; later check OPENAI_API_KEY when wiring real OpenAI API.
    return false;
  }

  getModels(): AIModelInfo[] {
    const configured = this.isConfigured();
    return [
      {
        id: 'openai-default',
        provider: this.provider,
        label: 'OpenAI (Placeholder)',
        configured,
        isPlaceholder: true,
      },
    ];
  }

  async generate(_input: AIGenerateInput): Promise<AIGenerateResult> {
    throw new Error('OpenAI provider is not configured yet.');
  }
}