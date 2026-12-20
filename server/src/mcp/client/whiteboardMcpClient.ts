import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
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

export interface McpServerLaunchConfig {
  command: string;
  args: string[];
}

export interface ResolveMcpLaunchOptions {
  nodeEnv?: string;
  serverEntryPath?: string;
  baseDir?: string;
}

/**
 * Resolves the command and arguments used to launch the Geometry Whiteboard
 * MCP stdio server, independent of `process.cwd()`.
 */
export function resolveMcpServerLaunchConfig(
  options: ResolveMcpLaunchOptions = {}
): McpServerLaunchConfig {
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV;
  const isProduction = nodeEnv === 'production';
  const baseDir = options.baseDir ?? __dirname;

  if (isProduction) {
    const entryPath =
      options.serverEntryPath ?? path.resolve(baseDir, '../server/stdioEntry.js');
    return {
      command: process.execPath,
      args: [entryPath],
    };
  }

  const entryPath =
    options.serverEntryPath ?? path.resolve(baseDir, '../server/stdioEntry.ts');
  const tsxCli = path.resolve(
    path.dirname(require.resolve('tsx/package.json')),
    'dist/cli.mjs'
  );

  return {
    command: process.execPath,
    args: [tsxCli, entryPath],
  };
}

/**
 * Persistent MCP client that connects to the Geometry Whiteboard MCP server
 * over stdio, discovers tools via tools/list, and invokes tools via tools/call.
 */
export class WhiteboardMcpClient {
  private client: Client | null = null;
  private connectPromise: Promise<void> | null = null;

  constructor(private readonly serverEntryPath?: string) {}

  async connect(): Promise<void> {
    if (this.client) return;
    if (this.connectPromise) return this.connectPromise;

    this.connectPromise = (async () => {
      const { command, args } = resolveMcpServerLaunchConfig({
        serverEntryPath: this.serverEntryPath,
      });
      const transport = new StdioClientTransport({
        command,
        args,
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

      const contentItems = Array.isArray(result.content) ? result.content : [];
      const firstText = contentItems.find(
        (item: unknown): item is { type: 'text'; text: string } =>
          typeof item === 'object' &&
          item !== null &&
          (item as { type?: unknown }).type === 'text' &&
          typeof (item as { text?: unknown }).text === 'string'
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
