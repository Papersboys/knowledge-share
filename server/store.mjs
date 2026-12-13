import { redact } from "../ui/context-data.mjs";
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import { mkdirSync, writeFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { agent, clients, entry, InputError, sessionName } from "./extract.mjs";

const digest = value => createHash("sha256").update(value).digest("hex");
const size = value => Buffer.byteLength(JSON.stringify(value));
const item = row => ({ ...JSON.parse(row.body), id: row.id, updated: row.created,
  author: row.author, revision: 1, verified: false, session: row.batch });

function sanitize(data) {
  return entry.parse(Object.fromEntries(Object.entries(entry.parse(data))
    .map(([key, value]) => [key, redact(value)])));
}

export class Store {
  constructor(home, project = "demo") {
    if (!/^[\w.-]{1,80}$/.test(project)) throw new InputError("无效的项目名");
    this.project = project;
    this.home = home;
    mkdirSync(home, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(join(home, "knowledge.sqlite"));
    this.db.exec(`
      PRAGMA busy_timeout=5000;
      PRAGMA journal_mode=WAL;
      PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS grants(
        principal TEXT PRIMARY KEY, client TEXT, tokenHash TEXT UNIQUE, project TEXT, seen INTEGER,
        UNIQUE(project, client)
      );
      CREATE TABLE IF NOT EXISTS notes(
        id TEXT PRIMARY KEY, project TEXT, batch TEXT, label TEXT, author TEXT, body TEXT,
        created INTEGER, status TEXT, request TEXT, digest TEXT,
        UNIQUE(project, author, request)
      );
      CREATE INDEX IF NOT EXISTS feed ON notes(project, status, created);
    `);
  }

  tx(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  connection(client, enable) {
    agent.parse(client);
    z.boolean().parse(enable);

    return this.tx(() => {
      const existing = this.db.prepare("SELECT * FROM grants WHERE project=? AND client=?")
        .get(this.project, client);
      if (enable && !existing) {
        const secret = randomBytes(32).toString("hex");
        const principal = client + "-" + randomUUID();
        writeFileSync(join(this.home, principal + ".key"), secret, { mode: 0o600, flag: "wx" });
        this.db.prepare("INSERT INTO grants VALUES(?,?,?,?,NULL)")
          .run(principal, client, digest(secret), this.project);
      } else if (!enable && existing) {
        this.db.prepare("DELETE FROM grants WHERE principal=?").run(existing.principal);
        try { unlinkSync(join(this.home, existing.principal + ".key")); } catch (error) {
          if (error.code !== "ENOENT") throw error;
        }
      }
      return { enabled: enable };
    });
  }

  library() {
    const rows = this.db.prepare(`SELECT * FROM notes WHERE project=? AND status!='rejected'
      ORDER BY created DESC, rowid DESC`).all(this.project);
    const connections = clients.map(client => {
      const record = this.db.prepare("SELECT principal,seen FROM grants WHERE project=? AND client=?")
        .get(this.project, client);
      return { client, enabled: Boolean(record), seen: record?.seen || null,
        credential: record ? join(this.home, record.principal + ".key") : null };
    });
    return { project: this.project, connections,
      items: rows.filter(r => r.status === "approved").map(item),
      pending: rows.filter(r => r.status === "pending").map(item),
      sessions: [...new Map(rows.filter(r => r.status === "approved")
        .map(r => [r.batch, { id: r.batch, name: r.label, updated: r.created }])).values()] };
  }

  approve(input) {
    const schema = z.strictObject({
      name: sessionName, items: z.array(entry).min(1).max(200),
      pendingId: z.uuid().optional()
    });
    const { name, items, pendingId } = schema.parse(input);
    return this.tx(() => {
      if (pendingId) {
        const row = this.db.prepare("SELECT * FROM notes WHERE id=? AND project=? AND status='pending'")
          .get(pendingId, this.project);
        if (!row || items.length !== 1) throw new InputError("投稿已处理或不存在");
        const data = sanitize(items[0]);
        data.agent = item(row).agent;
        this.db.prepare("UPDATE notes SET status='approved', body=?, created=? WHERE id=?")
          .run(JSON.stringify(data), Date.now(), pendingId);
        return { ids: [pendingId] };
      }
      const batch = randomUUID();
      const ids = items.map(data => {
        const id = randomUUID();
        this.db.prepare(`INSERT INTO notes VALUES(?,?,?,?,?,?,?,'approved',NULL,NULL)`)
          .run(id, this.project, batch, redact(name), "local-user",
            JSON.stringify(sanitize(data)), Date.now());
        return id;
      });
      return { ids };
    });
  }

  reject(id) {
    z.uuid().parse(id);
    const result = this.db.prepare(`UPDATE notes SET status='rejected', body='{}', label=''
      WHERE project=? AND id=? AND status='pending'`).run(this.project, id);
    if (!result.changes) throw new InputError("投稿已处理或不存在");
    return { rejected: true };
  }

  invoke(secret, tool, args) {
    return this.tx(() => {
      const grant = this.db.prepare("SELECT * FROM grants WHERE tokenHash=?").get(digest(secret));
      if (!grant) throw new InputError("ACCESS_REVOKED");
      const { principal, client, project } = grant;
      this.db.prepare("UPDATE grants SET seen=? WHERE principal=?").run(Date.now(), principal);
      if (tool === "knowledge_publish") {
        if (args.project !== project) throw new InputError("ACCESS_DENIED");
        const body = sanitize({ title: args.subject, agent: client,
          type: ({ finding: "find", procedure: "guide" })[args.kind] || args.kind,
          claim: args.claim, source: args.source, appliesTo: args.appliesTo });
        const hash = digest(JSON.stringify(args, Object.keys(args).sort()));
        const request = digest(args.requestId);
        const prev = this.db.prepare("SELECT * FROM notes WHERE project=? AND author=? AND request=?")
          .get(project, principal, request);
        if (prev) {
          if (prev.digest !== hash) throw new InputError("REQUEST_CONFLICT");
          return { id: prev.id, revision: 1, status: prev.status };
        }
        const id = randomUUID();
        this.db.prepare(`INSERT INTO notes VALUES(?,?,?,?,?,?,?,'pending',?,?)`)
          .run(id, project, id, "MCP · " + body.title, principal,
            JSON.stringify(body), Date.now(), request, hash);
        return { id, revision: 1, status: "pending" };
      }
      if (tool === "knowledge_get") {
        const row = this.db.prepare("SELECT * FROM notes WHERE project=? AND id=? AND status='approved'")
          .get(project, args.id);
        if (args.project !== project || !row || args.revision !== 1) throw new InputError("NOT_FOUND");
        return this.export(row);
      }
      if (tool !== "context_build") throw new InputError("UNKNOWN_TOOL");
      const result = { items: [] };
      let bytes = size(result);
      if (bytes > args.budget) throw new InputError("BUDGET_TOO_SMALL");
      if (args.project !== project) return result;
      const terms = args.query.toLowerCase().split(/\s+/).flatMap(term =>
        /^\p{Script=Han}{4,}$/u.test(term) ? term.match(/.{1,2}/gu) : [term]);
      const rows = this.db.prepare(`SELECT * FROM notes WHERE project=? AND status='approved'
        ORDER BY created DESC, rowid DESC`).iterate(project);
      for (const row of rows) {
        const data = this.export(row);
        const text = Object.values(data).join(" ").toLowerCase();
        if (!terms.every(term => text.includes(term))) continue;
        const cost = size(data) + Number(result.items.length > 0);
        if (bytes + cost > args.budget) continue;
        result.items.push(data);
        bytes += cost;
      }
      return result;
    });
  }

  export(row) {
    const { id, title, agent, author, type, claim, source, appliesTo, revision } = item(row);
    return { id, title, agent, author, type, claim, source, appliesTo, revision,
      verification: "asserted" };
  }
}
