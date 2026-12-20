import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createWhiteboardMcpServer } from './whiteboardMcpServer';

async function main(): Promise<void> {
  const server = createWhiteboardMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Geometry Whiteboard MCP Server running on stdio');
}

main().catch((error) => {
  console.error('Failed to start Geometry Whiteboard MCP Server:', error);
  process.exit(1);
});
