import path from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import type { WhiteboardAction } from '@geometry-whiteboard/shared';

export interface McpToolDefinition {
  name: string;
  description?: string;
  inputSchema: Record<string, unknown>;
}

export interface McpToolCallResult {
  action?: WhiteboardAction;
  error?: string;
}

/**
 * Persistent MCP client that connects to the Geometry Whiteboard MCP server
 * over stdio, discovers tools via tools/list, and invokes tools via tools/call.
 */
export class WhiteboardMcpClient {
  private client: Client | null = null;
  private connectPromise: Promise<void> | null = null;

  constructor(
    private readonly serverEntryPath: string = path.resolve(
      process.cwd(),
      'server/src/mcp/server/stdioEntry.ts'
    )
  ) {}

  async connect(): Promise<void> {
    if (this.client) return;
    if (this.connectPromise) return this.connectPromise;

    this.connectPromise = (async () => {
      const tsxCli = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: [tsxCli, this.serverEntryPath],
      });

      const client = new Client({
        name: 'geometry-whiteboard-mcp-client',
        version: '0.1.0',
      });

      await client.connect(transport);
      this.client = client;
    })();

    try {
      await this.connectPromise;
    } finally {
      this.connectPromise = null;
    }
  }

  private async ensureConnected(): Promise<Client> {
    if (!this.client) {
      await this.connect();
    }
    if (!this.client) {
      throw new Error('MCP client failed to connect.');
    }
    return this.client;
  }

  async listTools(): Promise<McpToolDefinition[]> {
    const client = await this.ensureConnected();
    const result = await client.listTools();
    return result.tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: (tool.inputSchema ?? { type: 'object', properties: {} }) as Record<
        string,
        unknown
      >,
    }));
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<McpToolCallResult> {
    try {
      const client = await this.ensureConnected();
      const result = await client.callTool({
        name,
        arguments: args,
      });

      const firstText = result.content.find(
        (item): item is { type: 'text'; text: string } => item.type === 'text'
      )?.text;

      if (result.isError) {
        return { error: firstText ?? `MCP tool "${name}" returned an error.` };
      }

      if (!firstText) {
        return { error: `MCP tool "${name}" returned empty content.` };
      }

      const action = JSON.parse(firstText) as WhiteboardAction;
      return { action };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : `MCP tool "${name}" invocation failed.`,
      };
    }
  }

  async close(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.client = null;
    }
  }
}

export const defaultWhiteboardMcpClient = new WhiteboardMcpClient();
