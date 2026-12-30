const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export interface SavedWhiteboardSummary {
  id: string;
  userId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface SavedWhiteboard extends SavedWhiteboardSummary {
  canvasState: Record<string, unknown>;
}

export interface SavedConversationMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: string;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { message?: string };
      if (body.message) message = body.message;
    } catch {
      // ignore parse error
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export async function createSavedWhiteboard(
  title: string,
  canvasState: Record<string, unknown>
): Promise<SavedWhiteboard> {
  const data = await apiFetch<{ whiteboard: SavedWhiteboard }>('/api/whiteboards', {
    method: 'POST',
    body: JSON.stringify({ title, canvasState }),
  });
  return data.whiteboard;
}

export async function listSavedWhiteboards(): Promise<SavedWhiteboardSummary[]> {
  const data = await apiFetch<{ whiteboards: SavedWhiteboardSummary[] }>('/api/whiteboards');
  return data.whiteboards;
}

export async function getSavedWhiteboard(id: string): Promise<SavedWhiteboard> {
  const data = await apiFetch<{ whiteboard: SavedWhiteboard }>(`/api/whiteboards/${encodeURIComponent(id)}`);
  return data.whiteboard;
}

export async function updateSavedWhiteboard(
  id: string,
  updates: { title?: string; canvasState?: Record<string, unknown> }
): Promise<SavedWhiteboard> {
  const data = await apiFetch<{ whiteboard: SavedWhiteboard }>(
    `/api/whiteboards/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(updates),
    }
  );
  return data.whiteboard;
}

export async function deleteSavedWhiteboard(id: string): Promise<void> {
  await apiFetch<{ success: boolean }>(`/api/whiteboards/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function saveWhiteboardMessage(
  whiteboardId: string,
  role: 'user' | 'assistant' | 'system',
  content: string
): Promise<SavedConversationMessage> {
  const data = await apiFetch<{ message: SavedConversationMessage }>(
    `/api/whiteboards/${encodeURIComponent(whiteboardId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({ role, content }),
    }
  );
  return data.message;
}

export async function getWhiteboardMessages(
  whiteboardId: string
): Promise<{ conversationId: string | null; messages: SavedConversationMessage[] }> {
  return apiFetch<{ conversationId: string | null; messages: SavedConversationMessage[] }>(
    `/api/whiteboards/${encodeURIComponent(whiteboardId)}/messages`
  );
}

export type AiSettingsProviderId = 'gemini' | 'groq' | 'cloudflare';

export interface AiCredentialFieldStatus {
  key: string;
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

export async function getAiProviderSettings(): Promise<AiProviderSettingsStatus[]> {
  const data = await apiFetch<{ providers: AiProviderSettingsStatus[] }>('/api/settings/ai');
  return data.providers;
}

export async function saveAiProviderSettings(
  providerId: AiSettingsProviderId,
  values: Record<string, string>
): Promise<AiProviderSettingsStatus> {
  const data = await apiFetch<{ provider: AiProviderSettingsStatus }>(
    `/api/settings/ai/${encodeURIComponent(providerId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ values }),
    }
  );
  return data.provider;
}

export async function removeAiProviderSettings(
  providerId: AiSettingsProviderId
): Promise<AiProviderSettingsStatus> {
  const data = await apiFetch<{ provider: AiProviderSettingsStatus }>(
    `/api/settings/ai/${encodeURIComponent(providerId)}`,
    {
      method: 'DELETE',
    }
  );
  return data.provider;
}
