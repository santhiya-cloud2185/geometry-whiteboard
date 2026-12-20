import { McpServer } from '@modelcontextprotocol/server';
import {
  defaultWhiteboardToolRegistry,
  type WhiteboardToolRegistry,
} from '../../ai/whiteboardToolRegistry';
import {
  whiteboardToolZodSchemas,
  type WhiteboardToolName,
} from '../schemas/whiteboardZodSchemas';

export const WHITEBOARD_MCP_SERVER_NAME = 'geometry-whiteboard-mcp';
export const WHITEBOARD_MCP_SERVER_VERSION = '0.1.0';

/**
 * Creates and configures an independent MCP server exposing all Geometry Whiteboard
 * tools. Reuses WhiteboardToolRegistry.validateAction() as the single source of truth
 * for parameter validation and WhiteboardAction construction.
 */
export function createWhiteboardMcpServer(
  toolRegistry: WhiteboardToolRegistry = defaultWhiteboardToolRegistry
): McpServer {
  const server = new McpServer({
    name: WHITEBOARD_MCP_SERVER_NAME,
    version: WHITEBOARD_MCP_SERVER_VERSION,
  });

  for (const tool of toolRegistry.listTools()) {
    const toolName = tool.name as WhiteboardToolName;
    const inputSchema = whiteboardToolZodSchemas[toolName];

    if (!inputSchema) {
      throw new Error(`Missing Zod schema for whiteboard tool "${tool.name}".`);
    }

    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema,
      },
      async (args: Record<string, unknown>) => {
        const { action, error } = toolRegistry.validateAction(
          { type: tool.name, params: args ?? {} },
          0
        );

        if (error || !action) {
          return {
            isError: true,
            content: [
              {
                type: 'text' as const,
                text: error ?? `Validation failed for tool "${tool.name}".`,
              },
            ],
          };
        }

        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify(action),
            },
          ],
        };
      }
    );
  }

  return server;
}
