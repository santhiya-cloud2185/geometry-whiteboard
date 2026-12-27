import crypto from 'node:crypto';
import { query, withTransaction } from '../db/pool';

export interface WhiteboardRecord {
  id: string;
  userId: string;
  title: string;
  canvasState: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface WhiteboardSummary {
  id: string;
  userId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationMessageRecord {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: string;
}

interface WhiteboardRow {
  id: string;
  user_id: string;
  title: string;
  canvas_state: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: Date;
}

function mapWhiteboardRow(row: WhiteboardRow): WhiteboardRecord {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    canvasState: row.canvas_state ?? {},
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function createWhiteboard(
  userId: string,
  title: string,
  canvasState: Record<string, unknown>
): Promise<WhiteboardRecord> {
  await query(
    `INSERT INTO users (id, email, name)
     VALUES ($1, $2, $3)
     ON CONFLICT (id) DO NOTHING`,
    [userId, `${userId}@local`, 'Whiteboard User']
  );

  const id = `wb_${crypto.randomUUID()}`;
  const { rows } = await query<WhiteboardRow>(
    `INSERT INTO whiteboard_work (id, user_id, title, canvas_state)
     VALUES ($1, $2, $3, $4::jsonb)
     RETURNING id, user_id, title, canvas_state, created_at, updated_at`,
    [id, userId, title.trim() || 'Untitled Whiteboard', JSON.stringify(canvasState)]
  );
  if (!rows[0]) {
    throw new Error('Failed to create whiteboard.');
  }
  return mapWhiteboardRow(rows[0]);
}

export async function listWhiteboards(userId: string): Promise<WhiteboardSummary[]> {
  const { rows } = await query<Omit<WhiteboardRow, 'canvas_state'>>(
    `SELECT id, user_id, title, created_at, updated_at
     FROM whiteboard_work
     WHERE user_id = $1
     ORDER BY updated_at DESC`,
    [userId]
  );

  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    title: row.title,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }));
}

export async function getWhiteboardById(
  userId: string,
  whiteboardId: string
): Promise<WhiteboardRecord | null> {
  const { rows } = await query<WhiteboardRow>(
    `SELECT id, user_id, title, canvas_state, created_at, updated_at
     FROM whiteboard_work
     WHERE id = $1 AND user_id = $2`,
    [whiteboardId, userId]
  );
  return rows[0] ? mapWhiteboardRow(rows[0]) : null;
}

export async function updateWhiteboard(
  userId: string,
  whiteboardId: string,
  updates: { title?: string; canvasState?: Record<string, unknown> }
): Promise<WhiteboardRecord | null> {
  const existing = await getWhiteboardById(userId, whiteboardId);
  if (!existing) {
    return null;
  }

  const nextTitle =
    updates.title !== undefined ? updates.title.trim() || 'Untitled Whiteboard' : existing.title;
  const nextCanvas =
    updates.canvasState !== undefined ? updates.canvasState : existing.canvasState;

  const { rows } = await query<WhiteboardRow>(
    `UPDATE whiteboard_work
     SET title = $1, canvas_state = $2::jsonb, updated_at = NOW()
     WHERE id = $3 AND user_id = $4
     RETURNING id, user_id, title, canvas_state, created_at, updated_at`,
    [nextTitle, JSON.stringify(nextCanvas), whiteboardId, userId]
  );

  return rows[0] ? mapWhiteboardRow(rows[0]) : null;
}

export async function deleteWhiteboard(
  userId: string,
  whiteboardId: string
): Promise<boolean> {
  const { rowCount } = await query(
    `DELETE FROM whiteboard_work
     WHERE id = $1 AND user_id = $2`,
    [whiteboardId, userId]
  );
  return (rowCount ?? 0) > 0;
}

export async function saveConversationMessage(
  userId: string,
  whiteboardId: string,
  role: 'user' | 'assistant' | 'system',
  content: string
): Promise<ConversationMessageRecord | null> {
  return withTransaction(async (client) => {
    const wbCheck = await client.query<{ id: string }>(
      `SELECT id FROM whiteboard_work WHERE id = $1 AND user_id = $2`,
      [whiteboardId, userId]
    );
    if (!wbCheck.rows[0]) {
      return null;
    }

    const existingConv = await client.query<{ id: string }>(
      `SELECT id FROM conversations WHERE whiteboard_id = $1 AND user_id = $2 LIMIT 1`,
      [whiteboardId, userId]
    );

    let conversationId = existingConv.rows[0]?.id;
    if (!conversationId) {
      conversationId = `conv_${crypto.randomUUID()}`;
      await client.query(
        `INSERT INTO conversations (id, user_id, whiteboard_id)
         VALUES ($1, $2, $3)`,
        [conversationId, userId, whiteboardId]
      );
    } else {
      await client.query(
        `UPDATE conversations SET updated_at = NOW() WHERE id = $1`,
        [conversationId]
      );
    }

    const messageId = `msg_${crypto.randomUUID()}`;
    const { rows } = await client.query<MessageRow>(
      `INSERT INTO messages (id, conversation_id, role, content)
       VALUES ($1, $2, $3, $4)
       RETURNING id, conversation_id, role, content, created_at`,
      [messageId, conversationId, role, content]
    );

    const row = rows[0];
    if (!row) {
      throw new Error('Failed to save conversation message.');
    }
    return {
      id: row.id,
      conversationId: row.conversation_id,
      role: row.role,
      content: row.content,
      createdAt: row.created_at.toISOString(),
    };
  });
}

export async function getConversationHistory(
  userId: string,
  whiteboardId: string
): Promise<{ conversationId: string | null; messages: ConversationMessageRecord[] } | null> {
  const wbCheck = await query<{ id: string }>(
    `SELECT id FROM whiteboard_work WHERE id = $1 AND user_id = $2`,
    [whiteboardId, userId]
  );
  if (!wbCheck.rows[0]) {
    return null;
  }

  const convResult = await query<{ id: string }>(
    `SELECT id FROM conversations WHERE whiteboard_id = $1 AND user_id = $2 LIMIT 1`,
    [whiteboardId, userId]
  );

  const conversationId = convResult.rows[0]?.id ?? null;
  if (!conversationId) {
    return { conversationId: null, messages: [] };
  }

  const { rows } = await query<MessageRow>(
    `SELECT id, conversation_id, role, content, created_at
     FROM messages
     WHERE conversation_id = $1
     ORDER BY created_at ASC`,
    [conversationId]
  );

  return {
    conversationId,
    messages: rows.map((row) => ({
      id: row.id,
      conversationId: row.conversation_id,
      role: row.role,
      content: row.content,
      createdAt: row.created_at.toISOString(),
    })),
  };
}
