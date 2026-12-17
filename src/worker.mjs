import { pageAccess } from './page-access.mjs';
import { refreshPenalties } from "./import.mjs";
import { renderPage } from "./page.mjs";
import { withInitialSchema } from "./database.mjs";
import { combineShootouts } from "./combine-shootouts.mjs";

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [headers, ...values] = rows;
  return values.map((value) => Object.fromEntries(headers.map((header, index) => [header, value[index] ?? ""])));
}

async function readCsvAsset(env, request, filename) {
  const response = await env.ASSETS.fetch(new Request(new URL(`/data/${filename}`, request.url)));
  if (!response.ok) throw new Error(`${filename} returned HTTP ${response.status}`);
  return parseCsv(await response.text());
}

async function readPremierRecords(env, ctx, url) {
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
  return {
    source: "premier", records: snapshot ? JSON.parse(snapshot.records) : [], seasons,
    refreshedAt: snapshot?.refreshed_at,
  };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const denied = await pageAccess(request,env);
    if(denied)return denied;
    if (url.pathname !== "/") return env.ASSETS?.fetch(request) ?? new Response("Not found", { status: 404 });
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    try {
      const requestedSource = url.searchParams.get("source");
      let page;
      let status = 200;
      if (requestedSource !== "statsbomb") {
        try {
          page = await readPremierRecords(env, ctx, url);
        } catch (error) {
          console.error("Could not read Premier League penalty records", error.message);
          page = { source: "premier", records: [], seasons: [] };
          status = 503;
        }
      }
      const useFallback = !requestedSource && page?.records.length === 0;
      if (requestedSource === "statsbomb" || useFallback) {
        const [statsBomb, kaggle] = await Promise.all([
          readCsvAsset(env, request, "StatsBombPenalties.csv"),
          readCsvAsset(env, request, "WorldCupShootouts.csv"),
        ]);
        page = {
          source: "statsbomb", records: combineShootouts(statsBomb, kaggle),
          seasons: [], useFallback,
        };
        status = 200;
      }

      return new Response(request.method === "HEAD" ? null : renderPage(url, page), {
        status,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
          "content-security-policy": "default-src 'none'; img-src 'self'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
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
