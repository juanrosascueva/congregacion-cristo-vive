import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { httpRouter, makeFunctionReference } from "convex/server";
import { MCP_TOOLS, MCP_TOOL_BY_NAME } from "./mcpTools";

const http = httpRouter();
const protocolVersions = new Set(["2025-03-26", "2025-06-18", "2025-11-25"]);
const MAX_BODY_BYTES = 1_000_000;

function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders },
  });
}

function rpcError(id: unknown, code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

function allowedOrigin(origin: string): boolean {
  const configured = typeof process !== "undefined" ? process.env.MCP_ALLOWED_ORIGINS || "" : "";
  const allowlist = new Set([
    "https://chatgpt.com",
    "https://chat.openai.com",
    ...configured.split(",").map(value => value.trim()).filter(Boolean),
  ]);
  return allowlist.has(origin);
}

http.route({
  path: "/mcp",
  method: "OPTIONS",
  handler: httpAction(async (_ctx, request) => {
    const origin = request.headers.get("Origin");
    if (origin && !allowedOrigin(origin)) return new Response(null, { status: 403 });
    return new Response(null, { status: 204, headers: {
      "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, MCP-Protocol-Version",
      "Access-Control-Max-Age": "86400",
      ...(origin ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {}),
    } });
  }),
});

http.route({
  path: "/mcp",
  method: "GET",
  handler: httpAction(async () => new Response(null, { status: 405, headers: { Allow: "POST, OPTIONS" } })),
});

http.route({
  path: "/mcp",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const origin = request.headers.get("Origin");
    if (origin && !allowedOrigin(origin)) return new Response("Forbidden origin", { status: 403 });
    if (!request.headers.get("Accept")?.includes("application/json") || !request.headers.get("Accept")?.includes("text/event-stream")) {
      return new Response("Accept must include application/json and text/event-stream", { status: 406 });
    }
    if (!request.headers.get("Content-Type")?.toLowerCase().includes("application/json")) {
      return new Response("Content-Type must be application/json", { status: 415 });
    }
    const declaredSize = Number(request.headers.get("Content-Length") || 0);
    if (declaredSize > MAX_BODY_BYTES) return new Response("Request too large", { status: 413 });
    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES) return new Response("Request too large", { status: 413 });

    let message: any;
    try { message = JSON.parse(body); } catch { return jsonResponse(rpcError(null, -32700, "Parse error"), 400); }
    if (!message || Array.isArray(message) || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
      return jsonResponse(rpcError(message?.id, -32600, "Invalid Request"), 400);
    }
    const id = message.id;
    const isNotification = id === undefined;
    const method = message.method as string;
    const responseHeaders: Record<string, string> = {};
    if (origin) {
      responseHeaders["Access-Control-Allow-Origin"] = origin;
      responseHeaders.Vary = "Origin";
    }

    if (method === "notifications/initialized" || method === "notifications/cancelled") {
      return new Response(null, { status: 202, headers: responseHeaders });
    }

    const versionHeader = request.headers.get("MCP-Protocol-Version");
    if (versionHeader && !protocolVersions.has(versionHeader)) return new Response("Unsupported MCP protocol version", { status: 400 });

    if (method === "initialize") {
      const requested = message.params?.protocolVersion;
      const version = protocolVersions.has(requested) ? requested : "2025-03-26";
      return jsonResponse({
        jsonrpc: "2.0", id,
        result: {
          protocolVersion: version,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "FARO", version: "1.0.0" },
          instructions: "FARO requiere una credencial MCP creada por un usuario activo. Cada herramienta aplica el rol y alcance de esa cuenta.",
        },
      }, 200, responseHeaders);
    }

    if (method === "ping") return jsonResponse({ jsonrpc: "2.0", id, result: {} }, 200, responseHeaders);
    if (isNotification) return new Response(null, { status: 202, headers: responseHeaders });

    const authorization = request.headers.get("Authorization") || "";
    const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return jsonResponse(rpcError(id, -32001, "Se requiere Authorization: Bearer <credencial MCP>"), 401, responseHeaders);

    const identity = await ctx.runQuery((internal as any).mcp.authenticate, { token });
    if (!identity) return jsonResponse(rpcError(id, -32001, "Credencial MCP inválida, vencida o revocada"), 401, responseHeaders);

    if (method === "tools/list") {
      const tools = MCP_TOOLS.map(({ name, description, inputSchema, annotations }) => ({ name, description, inputSchema, annotations }));
      return jsonResponse({ jsonrpc: "2.0", id, result: { tools } }, 200, responseHeaders);
    }
    if (method === "tools/call") {
      const name = message.params?.name;
      const tool = MCP_TOOL_BY_NAME.get(name);
      if (!tool) return jsonResponse(rpcError(id, -32602, "Herramienta no disponible"), 200, responseHeaders);
      if (tool.adminOnly && !["admin", "administrador", "pastor", "director"].includes(identity.role.toLowerCase())) {
        return jsonResponse({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: "Esta operación requiere una cuenta administradora, pastora o directora." }], isError: true } }, 200, responseHeaders);
      }
      const args = message.params?.arguments ?? {};
      if (typeof args !== "object" || args === null || Array.isArray(args)) {
        return jsonResponse(rpcError(id, -32602, "Los argumentos deben ser un objeto JSON"), 200, responseHeaders);
      }
      try {
        const callArgs = { ...args, ...(tool.acceptsToken ? { token } : {}) };
        const ref = makeFunctionReference<any>(tool.path.replace(".", ":"));
        const result = tool.kind === "query"
          ? await (ctx as any).runQuery(ref, callArgs)
          : tool.kind === "mutation"
            ? await (ctx as any).runMutation(ref, callArgs)
            : await (ctx as any).runAction(ref, callArgs);
        return jsonResponse({
          jsonrpc: "2.0", id,
          result: { content: [{ type: "text", text: JSON.stringify(result ?? null) }], structuredContent: { data: result ?? null }, isError: false },
        }, 200, responseHeaders);
      } catch (error) {
        const text = error instanceof Error ? error.message : "Error al ejecutar la operación";
        return jsonResponse({
          jsonrpc: "2.0", id,
          result: { content: [{ type: "text", text }], isError: true },
        }, 200, responseHeaders);
      }
    }
    if (method === "resources/list") return jsonResponse({ jsonrpc: "2.0", id, result: { resources: [] } }, 200, responseHeaders);
    return jsonResponse(rpcError(id, -32601, "Method not found"), 200, responseHeaders);
  }),
});

export default http;
