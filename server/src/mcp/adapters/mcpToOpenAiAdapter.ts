import type { AIToolDeclaration } from '../../ai/types';
import type { McpToolDefinition } from '../client/whiteboardMcpClient';

/**
 * Converts dynamically discovered MCP tool definitions into OpenAI/Groq-compatible
 * function declarations (standard JSON Schema parameters).
 */
export function mcpToolsToOpenAiDeclarations(
  tools: McpToolDefinition[]
): AIToolDeclaration[] {
  return tools.map((tool) => {
    const schema = (tool.inputSchema ?? {}) as Record<string, unknown>;
    const properties =
      typeof schema.properties === 'object' && schema.properties !== null
        ? schema.properties
        : {};
    const required = Array.isArray(schema.required)
      ? schema.required.filter((r): r is string => typeof r === 'string')
      : [];

    return {
      name: tool.name,
      description: tool.description ?? '',
      parameters: {
        type: 'object',
        properties,
        ...(required.length > 0 ? { required } : {}),
      },
    };
  });
}
