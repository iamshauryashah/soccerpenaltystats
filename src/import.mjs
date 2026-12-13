import { withInitialSchema } from "./database.mjs";

const apiBase = "https://mcp.strikerapi.com/v1/";

async function requestData(endpoint, parameters, key) {
  const response = await fetch(apiBase + endpoint, {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/json", "x-api-key": key },
    body: JSON.stringify({ league: "soccer", ...parameters }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`${endpoint} returned HTTP ${response.status}`);
  return (await response.json()).data;
}

export async function refreshPenalties(env, date) {
  if (!env.SOCCERSTATSAPI) return;

  const day = date.toISOString().slice(0, 10);
  const month = day.slice(0, 7);
  const reservation = await withInitialSchema(env.DB, () => env.DB.prepare(`
    INSERT INTO monthly_imports (month, attempts, last_attempt_day) VALUES (?, 1, ?)
    ON CONFLICT (month) DO UPDATE
    SET attempts = attempts + 1, last_attempt_day = excluded.last_attempt_day
    WHERE completed = 0 AND attempts < 2 AND last_attempt_day < excluded.last_attempt_day
  `).bind(month, day).run());
  if (!reservation.meta.changes) return;

  const key = env.SOCCERSTATSAPI;
  const league = await requestData("list_teams", {}, key);
  const season = Number(league?.season);
  const teams = league?.teams;
  if (!Number.isInteger(season) || season < 2012 || !Array.isArray(teams) ||
      teams.length !== 20 || new Set(teams.map((team) => team.team_id)).size !== 20 ||
      teams.some((team) => typeof team.team_id !== "string" || !team.team_id)) {
    throw new Error("Expected a Premier League season with 20 distinct clubs");
  }

  const records = new Map();
  for (let start = 0; start < teams.length; start += 5) {
    const batch = teams.slice(start, start + 5);
    const responses = await Promise.all(batch.map((team) =>
      requestData("get_shot_map", { team: team.team_id, season, include_shots: true }, key),
    ));
    for (let index = 0; index < batch.length; index += 1) {
      const team = batch[index];
      const data = responses[index];
    if (!Array.isArray(data?.shots) || data.shots.length >= 2000) {
      throw new Error(`Incomplete shot map for team ${team.team_id}`);
    }
    for (const shot of data.shots) {
      if (shot.penalty !== true) continue;
      if (!shot.game_id || !Number.isInteger(shot.event_id) || !shot.date) {
        throw new Error(`Missing penalty identifiers for team ${team.team_id}`);
      }
      const { game_id, event_id, date, period, minute, team: club, player, outcome, body_part,
        x, y, end_x, end_y } = shot;
      records.set(`${game_id}:${event_id}`, {
        game_id, event_id, date, period, minute, team: club, player, outcome, body_part,
        x, y, end_x, end_y,
      });
      }
    }
  }

  await withInitialSchema(env.DB, () => env.DB.batch([
    env.DB.prepare(`
      INSERT INTO penalty_snapshots (season, refreshed_at, records) VALUES (?, ?, ?)
      ON CONFLICT (season) DO UPDATE SET
        refreshed_at = excluded.refreshed_at, records = excluded.records
      WHERE refreshed_at <= excluded.refreshed_at
    `).bind(season, date.toISOString(), JSON.stringify([...records.values()])),
    env.DB.prepare("UPDATE monthly_imports SET completed = 1 WHERE month = ?").bind(month),
  ]));
}
