import type {
  McpRequest,
  McpResponse,
  RegisteredTool,
  ToolDescriptor,
  ToolResult,
} from './types.js';

export const MCP_PROTOCOL_VERSION = '2025-06-18';

export class McpToolError extends Error {
  readonly code: number;

  constructor(message: string, code = -32602) {
    super(message);
    this.name = 'McpToolError';
    this.code = code;
  }
}

export class ToolRegistry {
  private readonly tools = new Map<string, RegisteredTool>();

  constructor(tools: readonly RegisteredTool[] = []) {
    for (const tool of tools) {
      if (this.tools.has(tool.name)) {
        throw new Error(`Duplicate AI tool name: ${tool.name}`);
      }
      this.tools.set(tool.name, tool);
    }
  }

  list(): readonly ToolDescriptor[] {
    return [...this.tools.values()].map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      readOnly: tool.readOnly,
    }));
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  async call(name: string, input: Record<string, unknown>): Promise<ToolResult> {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new McpToolError(`Unknown tool: ${name}`, -32601);
    }
    const parsed = tool.parse ? tool.parse(input) : input;
    return tool.handler(parsed);
  }
}

function errorResponse(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown,
): McpResponse {
  return { jsonrpc: '2.0', id, error: { code, message, ...(data === undefined ? {} : { data }) } };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

/**
 * Minimal MCP server over JSON-RPC 2.0. The transport is provided by the API
 * (POST /ai/mcp); keeping the protocol logic pure makes it reusable by stdio
 * bridges and testable without HTTP.
 */
export async function handleMcpRequest(
  registry: ToolRegistry,
  request: McpRequest,
): Promise<McpResponse | null> {
  const id = request.id ?? null;
  if (request.jsonrpc !== '2.0' || typeof request.method !== 'string') {
    return errorResponse(id, -32600, 'Invalid JSON-RPC request');
  }

  if (request.method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'p01-platform', version: '1.0.0' },
      },
    };
  }

  if (request.method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }

  if (request.method === 'tools/list') {
    return { jsonrpc: '2.0', id, result: { tools: registry.list() } };
  }

  if (request.method === 'tools/call') {
    const params = asRecord(request.params);
    const name = typeof params?.name === 'string' ? params.name : '';
    const args = asRecord(params?.arguments) ?? {};
    if (name.length === 0) {
      return errorResponse(id, -32602, 'tools/call requires a tool name');
    }
    try {
      const result = await registry.call(name, args);
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: result.content }],
          ...(result.data === undefined ? {} : { structuredContent: result.data }),
          isError: false,
        },
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Tool execution failed';
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: message }],
          isError: true,
        },
      };
    }
  }

  return errorResponse(id, -32601, `Method not found: ${request.method}`);
}
