import type {
  GeminiFunctionDeclaration,
  GeminiSchemaProperty,
} from '../../ai/whiteboardToolRegistry';
import type { McpToolDefinition } from '../client/whiteboardMcpClient';

const JSON_TYPE_TO_GEMINI: Record<string, GeminiSchemaProperty['type']> = {
  string: 'STRING',
  number: 'NUMBER',
  integer: 'INTEGER',
  boolean: 'BOOLEAN',
  array: 'ARRAY',
  object: 'OBJECT',
};

function convertSchemaProperty(raw: unknown): GeminiSchemaProperty {
  if (typeof raw !== 'object' || raw === null) {
    return { type: 'STRING' };
  }

  const schema = raw as Record<string, unknown>;
  const rawType = typeof schema.type === 'string' ? schema.type.toLowerCase() : 'string';
  const type = JSON_TYPE_TO_GEMINI[rawType] ?? 'STRING';

  const result: GeminiSchemaProperty = { type };

  if (typeof schema.description === 'string') {
    result.description = schema.description;
  }

  if (type === 'ARRAY' && schema.items !== undefined) {
    result.items = convertSchemaProperty(schema.items);
  }

  if (type === 'OBJECT' && typeof schema.properties === 'object' && schema.properties !== null) {
    const props: Record<string, GeminiSchemaProperty> = {};
    for (const [key, val] of Object.entries(schema.properties as Record<string, unknown>)) {
      props[key] = convertSchemaProperty(val);
    }
    result.properties = props;

    if (Array.isArray(schema.required)) {
      result.required = schema.required.filter((r): r is string => typeof r === 'string');
    }
  }

  return result;
}

/**
 * Converts dynamically discovered MCP tool definitions into Gemini-compatible
 * function declarations for Gemini Native Function Calling.
 */
export function mcpToolsToGeminiDeclarations(
  tools: McpToolDefinition[]
): GeminiFunctionDeclaration[] {
  return tools.map((tool) => {
    const converted = convertSchemaProperty({
      type: 'object',
      ...tool.inputSchema,
    });

    return {
      name: tool.name,
      description: tool.description ?? '',
      parameters: {
        type: 'OBJECT',
        properties: converted.properties ?? {},
        ...(converted.required && converted.required.length > 0
          ? { required: converted.required }
          : {}),
      },
    };
  });
}
