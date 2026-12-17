import type { AIGenerateInput, AIGenerateResult, AIModelInfo, AIProvider } from '../types';

// Future env var to check in isConfigured(): process.env.ANTHROPIC_API_KEY
export class ClaudeProvider implements AIProvider {
  readonly provider = 'claude' as const;
  readonly label = 'Anthropic Claude';

  isConfigured(): boolean {
    // Returning false for now; later check ANTHROPIC_API_KEY when wiring real Claude API.
    return false;
  }

  getModels(): AIModelInfo[] {
    const configured = this.isConfigured();
    return [
      {
        id: 'claude-default',
        provider: this.provider,
        label: 'Claude (Placeholder)',
        configured,
        isPlaceholder: true,
      },
    ];
  }

  async generate(_input: AIGenerateInput): Promise<AIGenerateResult> {
    throw new Error('Claude provider is not configured yet.');
  }
}
