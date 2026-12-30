import { AsyncLocalStorage } from 'node:async_hooks';

export type AiSettingsProviderId = 'gemini' | 'groq' | 'cloudflare';

export type AiCredentialKey =
  | 'GEMINI_API_KEY'
  | 'GROQ_API_KEY'
  | 'CLOUDFLARE_ACCOUNT_ID'
  | 'CLOUDFLARE_API_TOKEN';

export interface AiCredentialFieldStatus {
  key: AiCredentialKey;
  label: string;
  placeholder: string;
  configured: boolean;
  isSecret: boolean;
}

export interface AiProviderSettingsStatus {
  id: AiSettingsProviderId;
  name: string;
  description: string;
  configured: boolean;
  source: 'settings' | 'env' | 'none';
  fields: AiCredentialFieldStatus[];
}

interface ProviderDefinition {
  id: AiSettingsProviderId;
  name: string;
  description: string;
  fields: Array<{
    key: AiCredentialKey;
    label: string;
    placeholder: string;
    isSecret: boolean;
  }>;
}

const PROVIDER_DEFINITIONS: ProviderDefinition[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    description:
      'Powers AI explanations, step-by-step geometry help, and optional realistic illustrations.',
    fields: [
      {
        key: 'GEMINI_API_KEY',
        label: 'Gemini API Key',
        placeholder: 'Paste your Google Gemini API key (e.g., AIza...)',
        isSecret: true,
      },
    ],
  },
  {
    id: 'groq',
    name: 'Groq',
    description:
      'Provides fast conversational AI responses for learning mode and geometry questions.',
    fields: [
      {
        key: 'GROQ_API_KEY',
        label: 'Groq API Key',
        placeholder: 'Paste your Groq API key (e.g., gsk_...)',
        isSecret: true,
      },
    ],
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare Workers AI',
    description:
      'Generates realistic drawings and illustrations on the whiteboard (FLUX.1 Schnell).',
    fields: [
      {
        key: 'CLOUDFLARE_ACCOUNT_ID',
        label: 'Cloudflare Account ID',
        placeholder: 'Enter your Cloudflare Account ID',
        isSecret: false,
      },
      {
        key: 'CLOUDFLARE_API_TOKEN',
        label: 'Cloudflare API Token',
        placeholder: 'Paste your Cloudflare Workers AI API token',
        isSecret: true,
      },
    ],
  },
];

// Runtime-only in-memory store for user-configured AI credentials, keyed by userId.
// Never serialized to logs or returned in API responses.
const runtimeCredentialsByUser = new Map<string, Map<AiCredentialKey, string>>();
const userContextStorage = new AsyncLocalStorage<string>();

/**
 * Runs a callback with the given authenticated userId bound to the AI credential context.
 */
export function runWithAiUserCredentials<T>(userId: string, fn: () => T): T {
  return userContextStorage.run(userId, fn);
}

/**
 * Resolves an AI provider credential for the current authenticated user,
 * falling back to server environment variables.
 */
export function getAiCredential(key: AiCredentialKey, userId?: string): string | undefined {
  const effectiveUserId = userId ?? userContextStorage.getStore();
  if (effectiveUserId) {
    const userMap = runtimeCredentialsByUser.get(effectiveUserId);
    const runtimeValue = userMap?.get(key)?.trim();
    if (runtimeValue) {
      return runtimeValue;
    }
  }
  const envValue = process.env[key]?.trim();
  return envValue ? envValue : undefined;
}

/**
 * Returns non-sensitive status metadata for all supported AI providers for a specific user.
 * Actual secret values are never included.
 */
export function getAiProvidersStatus(userId: string): AiProviderSettingsStatus[] {
  const userMap = runtimeCredentialsByUser.get(userId);
  return PROVIDER_DEFINITIONS.map((def) => {
    const fieldStatuses: AiCredentialFieldStatus[] = def.fields.map((field) => ({
      key: field.key,
      label: field.label,
      placeholder: field.placeholder,
      configured: Boolean(getAiCredential(field.key, userId)),
      isSecret: field.isSecret,
    }));

    const hasRuntime = def.fields.some((f) => Boolean(userMap?.get(f.key)?.trim()));
    const hasEnv = def.fields.every((f) => Boolean(process.env[f.key]?.trim()));
    const allConfigured = fieldStatuses.every((f) => f.configured);

    let source: 'settings' | 'env' | 'none' = 'none';
    if (hasRuntime && allConfigured) {
      source = 'settings';
    } else if (hasEnv) {
      source = 'env';
    } else if (hasRuntime) {
      source = 'settings';
    }

    return {
      id: def.id,
      name: def.name,
      description: def.description,
      configured: allConfigured,
      source,
      fields: fieldStatuses,
    };
  });
}

/**
 * Saves or updates credentials for a supported AI provider for a specific user.
 */
export function saveAiProviderCredentials(
  userId: string,
  providerId: AiSettingsProviderId,
  values: Partial<Record<AiCredentialKey, string>>
): AiProviderSettingsStatus {
  const def = PROVIDER_DEFINITIONS.find((p) => p.id === providerId);
  if (!def) {
    throw new Error(`Unsupported AI provider: ${providerId}`);
  }

  let userMap = runtimeCredentialsByUser.get(userId);
  if (!userMap) {
    userMap = new Map<AiCredentialKey, string>();
    runtimeCredentialsByUser.set(userId, userMap);
  }

  for (const field of def.fields) {
    const raw = values[field.key];
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (trimmed) {
        userMap.set(field.key, trimmed);
      }
    }
  }

  const updated = getAiProvidersStatus(userId).find((p) => p.id === providerId);
  if (!updated) {
    throw new Error(`Failed to resolve status for provider: ${providerId}`);
  }
  return updated;
}

/**
 * Removes user-configured credentials for a supported AI provider for a specific user.
 * Server environment variables (if set) remain intact as fallback.
 */
export function removeAiProviderCredentials(
  userId: string,
  providerId: AiSettingsProviderId
): AiProviderSettingsStatus {
  const def = PROVIDER_DEFINITIONS.find((p) => p.id === providerId);
  if (!def) {
    throw new Error(`Unsupported AI provider: ${providerId}`);
  }

  const userMap = runtimeCredentialsByUser.get(userId);
  if (userMap) {
    for (const field of def.fields) {
      userMap.delete(field.key);
    }
    if (userMap.size === 0) {
      runtimeCredentialsByUser.delete(userId);
    }
  }

  const updated = getAiProvidersStatus(userId).find((p) => p.id === providerId);
  if (!updated) {
    throw new Error(`Failed to resolve status for provider: ${providerId}`);
  }
  return updated;
}
