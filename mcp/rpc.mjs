// Minimal MCP server over stdio (newline-delimited JSON-RPC). No dependencies.
import { createInterface } from "node:readline";

export function serve({ name, tools }) {
  const send = (m) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
  const rl = createInterface({ input: process.stdin });
  rl.on("line", async (line) => {
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    if (!msg || typeof msg !== "object" || Array.isArray(msg)) return;
    const { id, method, params } = msg;
    if (id === undefined) return; // notification
    if (method === "ping") return send({ id, result: {} });
    if (method === "initialize") {
      return send({ id, result: { protocolVersion: params?.protocolVersion ?? "2024-11-05", capabilities: { tools: {} }, serverInfo: { name, version: "0.1.0" } } });
    }
    if (method === "tools/list") {
      return send({ id, result: { tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
    }
    if (method === "tools/call") {
      const tool = tools.find((t) => t.name === params?.name);
      if (!tool) return send({ id, error: { code: -32602, message: "unknown tool" } });
      try {
        const text = await tool.run(params.arguments ?? {});
        return send({ id, result: { content: [{ type: "text", text: String(text ?? "") }] } });
      } catch (e) {
        return send({ id, result: { isError: true, content: [{ type: "text", text: `NO SOURCE: ${e?.message ?? e}` }] } });
      }
    }
    send({ id, error: { code: -32601, message: "method not found" } });
  });
}
