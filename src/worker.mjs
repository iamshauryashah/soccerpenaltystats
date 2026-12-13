import { refreshPenalties } from "./import.mjs";
import { renderPage } from "./page.mjs";
import { withInitialSchema } from "./database.mjs";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== "/") return new Response("Not found", { status: 404 });
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    try {
      const { results: seasons } = await withInitialSchema(env.DB, () => env.DB.prepare(
        "SELECT season FROM penalty_snapshots ORDER BY season DESC",
      ).all());
      if (seasons.length === 0 && env.SOCCERSTATSAPI) {
        ctx.waitUntil(refreshPenalties(env, new Date()).catch((error) => {
          console.error("Initial penalty import failed", error.message);
        }));
      }
      const selected = Number(url.searchParams.get("season"));
      const season = seasons.find((entry) => entry.season === selected)?.season ?? seasons[0]?.season;
      const snapshot = season === undefined ? null : await env.DB.prepare(
        "SELECT refreshed_at, records FROM penalty_snapshots WHERE season = ?",
      ).bind(season).first();

      return new Response(request.method === "HEAD" ? null : renderPage(url, seasons, season, snapshot), {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
          "content-security-policy": "default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
        },
      });
    } catch (error) {
      console.error("Could not read penalty records", error.message);
      return new Response(request.method === "HEAD" ? null : "Penalty records are temporarily unavailable.", {
        status: 503,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      });
    }
  },

  async scheduled(controller, env) {
    await refreshPenalties(env, new Date(controller.scheduledTime));
  },
};
