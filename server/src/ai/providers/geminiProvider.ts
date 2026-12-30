import type { AIGenerateInput, AIGenerateResult, AIModelInfo, AIProvider } from '../types';
import { getAiCredential } from '../../services/aiCredentialsStore';

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

async function loadGoogleGenAI() {
  const mod = await import('@google/genai');
  return mod.GoogleGenAI;
}

export class GeminiProvider implements AIProvider {
  readonly provider = 'gemini' as const;
  readonly label = 'Google Gemini';

  private getApiKey(): string | undefined {
    return getAiCredential('GEMINI_API_KEY');
  }

  private getModelId(): string {
    const envModel = process.env.GEMINI_MODEL?.trim();
    return envModel ? envModel : DEFAULT_GEMINI_MODEL;
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  getModels(): AIModelInfo[] {
    const configured = this.isConfigured();
    return [
      {
        id: this.getModelId(),
        provider: this.provider,
        label: configured ? 'Gemini (Configured)' : 'Gemini (Not Configured)',
        configured,
        isPlaceholder: !configured,
      },
    ];
  }

  async generate(input: AIGenerateInput): Promise<AIGenerateResult> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }

    if (!input.messages || input.messages.length === 0) {
      throw new Error('At least one message is required to generate a response.');
    }

    const GoogleGenAI = await loadGoogleGenAI();
    const ai = new GoogleGenAI({ apiKey });
    const model = input.modelId?.trim() || this.getModelId();

    const collectedSystemParts: string[] = [];
    if (input.systemInstruction?.trim()) {
      collectedSystemParts.push(input.systemInstruction.trim());
    }

    const contents = input.messages
      .filter((msg) => {
        if (msg.role === 'system') {
          if (msg.content.trim()) {
            collectedSystemParts.push(msg.content.trim());
          }
          return false;
        }
        return true;
      })
      .map((msg) => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      }));

    if (contents.length === 0) {
      throw new Error('No user or assistant messages provided.');
    }

    try {
      const config: Record<string, unknown> = {};
      if (collectedSystemParts.length > 0) {
        config.systemInstruction = collectedSystemParts.join('\n\n');
      }
      if (input.tools && input.tools.length > 0) {
        config.tools = [{ functionDeclarations: input.tools }];
      }

      const response = await ai.models.generateContent({
        model,
        contents,
        config: Object.keys(config).length > 0 ? config : undefined,
      });

      const text = response.text?.trim() ?? '';
      const toolCalls = (response.functionCalls ?? [])
        .filter((call): call is { name: string; args?: Record<string, unknown> } =>
          Boolean(call?.name)
        )
        .map((call) => ({
          name: call.name,
          args: (call.args && typeof call.args === 'object' ? call.args : {}) as Record<
            string,
            unknown
          >,
        }));

      if (!text && toolCalls.length === 0) {
        throw new Error('Gemini returned an empty response.');
      }

      return {
        text,
        ...(toolCalls.length > 0 ? { toolCalls } : {}),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown Gemini API error';
      throw new Error(`Gemini generation failed: ${message}`);
    }
  }
}