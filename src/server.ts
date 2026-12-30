#!/usr/bin/env node
/**
 * dd-mini-crm-dashboard: a read-only dashboard for a Dirty Dialogues agency.
 *
 * A tiny local web server. The API key stays on the server; the browser only
 * ever talks to this server. Every Dirty Dialogues call is a GET to a read
 * route documented in https://api.dirtydialogues.com/skill.md. There are no
 * write calls in this code.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { DdApiError, DdClient, requireApiKey } from "./dd.js";

const key = requireApiKey();
const dd = new DdClient(key);
const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "127.0.0.1";
const CACHE_MS = 60_000; // the unread counts are cached 60 s upstream; polling faster gains nothing

/** Each panel: one GET route from skill.md (MCP tool name in the comment). */
const PANELS: Record<string, { path: string; query?: Record<string, string>; scope: string }> = {
  whoami: { path: "/whoami", scope: "(none)" }, // whoami
  models: { path: "/organisations/models", scope: "org:read" }, // list_models
  unreadPerModel: { path: "/organisations/dashboard/model-unread/v2", scope: "analytics:read" }, // get_model_unread_counts
  unreadChats: {
    path: "/chats/all/v2",
    query: { models: "ALL", platforms: "ALL", filters: "unread" },
    scope: "chats:read",
  }, // list_all_chats_v2
  audience: { path: "/organisations/dashboard/audience", scope: "analytics:read" }, // get_dashboard_audience
  liveSales: { path: "/sales/live", scope: "sales:read" }, // list_live_sales (last 24 h)
  recentSales: { path: "/organisations/dashboard/recent-sales", scope: "analytics:read" }, // list_dashboard_recent_sales
  revenue: { path: "/organisations/dashboard/new-revenue", scope: "analytics:read" }, // get_dashboard_revenue
};

type PanelResult = { ok: true; data: unknown } | { ok: false; status: number; error: string; scope: string };

let cache: { at: number; body: string } | undefined;
let inflight: Promise<string> | undefined;

async function loadAll(): Promise<string> {
  const entries = await Promise.all(
    Object.entries(PANELS).map(async ([name, p]): Promise<[string, PanelResult]> => {
      try {
        return [name, { ok: true, data: await dd.get(p.path, { query: p.query }) }];
      } catch (e) {
        const status = e instanceof DdApiError ? e.status : 0;
        return [name, { ok: false, status, error: e instanceof Error ? e.message : String(e), scope: p.scope }];
      }
    }),
  );
  return JSON.stringify({ fetched_at: new Date().toISOString(), panels: Object.fromEntries(entries) });
}

async function summary(force: boolean): Promise<string> {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.body;
  inflight ??= loadAll().finally(() => (inflight = undefined));
  const body = await inflight;
  cache = { at: Date.now(), body };
  return body;
}

const htmlPath = fileURLToPath(new URL("../public/index.html", import.meta.url));

const server = createServer(async (req, res) => {
  try {
    if (req.method !== "GET") {
      res.writeHead(405, { Allow: "GET" }).end();
      return;
    }
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(await readFile(htmlPath));
    } else if (url.pathname === "/api/summary") {
      // ?refresh=1 skips the cache, but never more than once per 15 s
      const force = url.searchParams.get("refresh") === "1" && (!cache || Date.now() - cache.at > 15_000);
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(await summary(force));
    } else {
      res.writeHead(404).end("Not found");
    }
  } catch (e) {
    res.writeHead(500, { "Content-Type": "text/plain" }).end(e instanceof Error ? e.message : "error");
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Read-only dashboard on http://${HOST}:${PORT}  (no write calls are made)`);
});
