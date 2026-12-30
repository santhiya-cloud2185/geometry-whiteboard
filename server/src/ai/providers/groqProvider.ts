import type {
  AIGenerateInput,
  AIGenerateResult,
  AIModelInfo,
  AIProvider,
  AIToolCall,
} from '../types';
import { getAiCredential } from '../../services/aiCredentialsStore';

const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_RATE_LIMIT_RETRIES = 2;
const MAX_RETRY_DELAY_MS = 5_000;

export const GROQ_SUPPORTED_MODELS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B' },
  { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B' },
  { id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B' },
];

const ALLOWED_GROQ_MODEL_IDS = new Set(GROQ_SUPPORTED_MODELS.map((m) => m.id));

interface GroqChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
      tool_calls?: Array<{
        id?: string;
        type?: string;
        function?: {
          name?: string;
          arguments?: string;
        };
      }>;
    };
  }>;
  error?: {
    message?: string;
    type?: string;
    code?: string;
  };
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const dateMs = Date.parse(headerValue);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class GroqProvider implements AIProvider {
  readonly provider = 'groq' as const;
  readonly label = 'Groq';

  private getApiKey(): string | undefined {
    return getAiCredential('GROQ_API_KEY');
  }

  private getDefaultModelId(): string {
    const envModel = process.env.GROQ_MODEL?.trim();
    if (envModel && ALLOWED_GROQ_MODEL_IDS.has(envModel)) {
      return envModel;
    }
    return DEFAULT_GROQ_MODEL;
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  getModels(): AIModelInfo[] {
    const configured = this.isConfigured();
    return GROQ_SUPPORTED_MODELS.map((model) => ({
      id: model.id,
      provider: this.provider,
      label: model.label,
      configured,
      isPlaceholder: !configured,
    }));
  }

  async generate(input: AIGenerateInput): Promise<AIGenerateResult> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('GROQ_API_KEY is not configured on the server.');
    }

    if (!input.messages || input.messages.length === 0) {
      throw new Error('At least one message is required to generate a response.');
    }

    const requestedModel = input.modelId?.trim();
    const model = requestedModel || this.getDefaultModelId();
    if (!ALLOWED_GROQ_MODEL_IDS.has(model)) {
      throw new Error(`Unsupported Groq model "${model}".`);
    }

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
    if (input.systemInstruction?.trim()) {
      messages.push({ role: 'system', content: input.systemInstruction.trim() });
    }
    for (const msg of input.messages) {
      if (msg.content.trim()) {
        messages.push({ role: msg.role, content: msg.content });
      }
    }

    if (messages.length === 0) {
      throw new Error('No valid messages provided.');
    }

    const body: Record<string, unknown> = {
      model,
      messages,
      temperature: 0.4,
    };

    if (input.tools && input.tools.length > 0) {
      body.tools = input.tools.map((tool) => ({
        type: 'function',
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters,
        },
      }));
      body.tool_choice = 'auto';
    }

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= MAX_RATE_LIMIT_RETRIES; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      try {
        const response = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (response.status === 429) {
          const retryAfterMs = parseRetryAfterMs(response.headers.get('retry-after'));
          const errPayload = (await response.json().catch(() => ({}))) as GroqChatCompletionResponse;
          const errMsg = errPayload?.error?.message ?? '';

          if (/daily|day|quota/i.test(errMsg)) {
            throw new Error(
              'Groq daily usage limit reached. Please try again later or switch to another model.'
            );
          }

          if (attempt < MAX_RATE_LIMIT_RETRIES) {
            const delayMs =
              retryAfterMs !== null
                ? Math.min(retryAfterMs, MAX_RETRY_DELAY_MS)
                : 1000 * (attempt + 1);
            await sleep(delayMs);
            continue;
          }

          throw new Error(
            'Groq is currently busy (rate limit reached). Please wait a moment and try again, or switch to another model.'
          );
        }

        if (response.status === 401 || response.status === 403) {
          throw new Error(
            'Groq authentication failed. Please check the server GROQ_API_KEY configuration.'
          );
        }

        if (!response.ok) {
          const errPayload = (await response.json().catch(() => ({}))) as GroqChatCompletionResponse;
          const apiMsg = errPayload?.error?.message;
          if (response.status === 404 || (apiMsg && /model/i.test(apiMsg))) {
            throw new Error(`The selected Groq model (${model}) is currently unavailable.`);
          }
          throw new Error(apiMsg || `Groq request failed with status ${response.status}.`);
        }

        const data = (await response.json()) as GroqChatCompletionResponse;
        const choice = data.choices?.[0]?.message;
        const text = choice?.content?.trim() ?? '';

        const toolCalls: AIToolCall[] = [];
        if (Array.isArray(choice?.tool_calls)) {
          for (const tc of choice.tool_calls) {
            const fnName = tc?.function?.name?.trim();
            if (!fnName) continue;
            let parsedArgs: Record<string, unknown> = {};
            if (typeof tc.function?.arguments === 'string' && tc.function.arguments.trim()) {
              try {
                const raw = JSON.parse(tc.function.arguments);
                if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
                  parsedArgs = raw as Record<string, unknown>;
                }
              } catch {
                // Keep empty args; MCP/toolRegistry validation will report missing required fields.
              }
            }
            toolCalls.push({ name: fnName, args: parsedArgs });
          }
        }

        if (!text && toolCalls.length === 0) {
          throw new Error('Groq returned an empty response.');
        }

        return {
          text,
          ...(toolCalls.length > 0 ? { toolCalls } : {}),
        };
      } catch (err) {
        clearTimeout(timeoutId);
        if (err instanceof Error && err.name === 'AbortError') {
          lastError = new Error('Groq request timed out. Please try again.');
          break;
        }
        lastError = err instanceof Error ? err : new Error('Unknown Groq API error.');
        // Only retry on 429 (handled above via continue); break on all other errors.
        break;
      }
    }

    throw lastError ?? new Error('Groq generation failed.');
  }
}
