export type AIProviderId = 'gemini' | 'groq' | 'openai' | 'claude';

export interface AIModelInfo {
  id: string;
  provider: AIProviderId;
  label: string;
  configured: boolean;
  isPlaceholder: boolean;
}

export interface AIChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AIToolDeclaration {
  name: string;
  description: string;
  parameters: unknown;
}

export interface AIToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface AIGenerateInput {
  modelId: string;
  messages: AIChatMessage[];
  systemInstruction?: string;
  tools?: AIToolDeclaration[];
}

export interface AIGenerateResult {
  text: string;
  toolCalls?: AIToolCall[];
}

export interface AIProvider {
  readonly provider: AIProviderId;
  readonly label: string;
  getModels(): AIModelInfo[];
  isConfigured(): boolean;
  generate(input: AIGenerateInput): Promise<AIGenerateResult>;
}