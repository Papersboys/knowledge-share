import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import { resolve } from "node:path";
import { fileURLToPath, URL } from "node:url";
import process from "node:process";
import { z } from "zod";
import { extract, InputError } from "./extract.mjs";
import { Store } from "./store.mjs";

const types = { mjs: "text/javascript", html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml" };
const files = ["index.html", "contexts.mjs", "context-data.mjs", "app.js", "transfer.js", "style.css", "network.svg", "mark.svg"];

export function api(store) {
  function library() {
    const result = store.library();
    for (const connection of result.connections) {
      if (!connection.enabled) continue;
      const args = [fileURLToPath(new URL("./mcp.mjs", import.meta.url)), connection.credential];
      const stdio = { command: process.execPath, args };
      if (connection.client === "codex") {
        connection.config = "[mcp_servers.knowledge_share]\ncommand = " +
          JSON.stringify(stdio.command) + "\nargs = " + JSON.stringify(args);
      } else {
        const config = connection.client === "claude"
          ? { mcpServers: { knowledge_share: { type: "stdio", ...stdio } } }
          : { mcp_servers: { knowledge_share: { transport: "stdio", ...stdio, enabled: true,
            mode: "optional" } } };
        connection.config = JSON.stringify(config, null, 2);
      }
    }
    return result;
  }
  const actions = new Map([
    ["/api/library", library],
    ["/api/preview", extract],
    ["/api/approve", data => store.approve(data)],
    ["/api/reject", data => store.reject(data.id)],
    ["/api/access", data => store.connection(data.client, data.enable)]
  ]);
  return createServer(async (req, res) => {
    const host = "127.0.0.1:" + req.socket.localPort;
    const origin = req.headers.origin;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "frame-ancestors 'none'; object-src 'none'");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    const json = (status, data) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(data));
    };
    if (req.headers.host !== host || (origin && origin !== "http://" + host)) {
      return json(403, { error: "仅限本机同源访问" });
    }
    try {
      const file = req.url === "/" ? "index.html" : req.url.slice(1);
      if (req.method === "GET" && files.includes(file)) {
        const data = readFileSync(new URL("../ui/" + file, import.meta.url));
        res.writeHead(200, { "Content-Type": types[file.split(".").pop()] + "; charset=utf-8" });
        return res.end(data);
      }
      if (req.method !== "POST" || !actions.has(req.url)) return json(404, { error: "无此接口" });
      if (req.headers["x-knowledge-share"] !== "local" ||
        req.headers["content-type"] !== "application/json") return json(403, { error: "请求被拒绝" });
      const limit = 10 * 1024 * 1024;
      const chunks = [];
      let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > limit) return json(413, { error: "内容过大，请分段导入" });
        chunks.push(chunk);
      }
      const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!data || typeof data !== "object") throw new InputError("无效的请求");
      return json(200, actions.get(req.url)(data));
    } catch (error) {
      if (error instanceof InputError) return json(400, { error: error.message });
      if (error instanceof z.ZodError || error instanceof SyntaxError) {
        return json(400, { error: "请检查必填内容、长度和文件格式" });
      }
      return json(500, { error: "本地服务处理失败，请检查数据目录与文件权限" });
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.umask(0o077);
  const home = resolve(process.env.KS_HOME || fileURLToPath(new URL("../.local/library", import.meta.url)));
  const port = Number(process.env.PORT || 4173);
  const store = new Store(home, process.env.KS_PROJECT);
  api(store).listen(port, "127.0.0.1", () => {
    process.stdout.write("Knowledge Share · http://127.0.0.1:" + port + "/\n");
  });
}
