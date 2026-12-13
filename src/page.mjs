const columns = [
  ["date", "Date"],
  ["player", "Player"],
  ["team", "Club"],
  ["minute", "Minute"],
  ["outcome", "Outcome"],
  ["body_part", "Body part"],
  ["x", "Start X"],
  ["y", "Start Y"],
  ["end_x", "End X"],
  ["end_y", "End Y"],
  ["period", "Period"],
  ["game_id", "Match ID"],
  ["event_id", "Event ID"],
];
const pageSize = 25;
const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escape(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => escapes[character]);
}

function options(values, selected, label = String) {
  return values.map((value) =>
    `<option value="${escape(value)}"${value === selected ? " selected" : ""}>${escape(label(value))}</option>`,
  ).join("");
}

function compare(a, b, key, direction) {
  const left = a[key];
  const right = b[key];
  if (left == null) return right == null ? 0 : 1;
  if (right == null) return -1;
  const result = typeof left === "number" && typeof right === "number"
    ? left - right
    : String(left).localeCompare(String(right), "en", { numeric: true });
  return direction === "asc" ? result : -result;
}

export function renderPage(url, seasons, season, snapshot) {
  const records = snapshot ? JSON.parse(snapshot.records) : [];
  const clubs = [...new Set(records.map((record) => record.team).filter(Boolean))].sort();
  const outcomes = [...new Set(records.map((record) => record.outcome).filter(Boolean))].sort();
  const query = url.searchParams;
  const player = (query.get("player") ?? "").trim().slice(0, 100);
  const club = clubs.find((value) => value === query.get("club")) ?? "";
  const outcome = outcomes.find((value) => value === query.get("outcome")) ?? "";
  const sort = columns.find(([key]) => key === query.get("sort"))?.[0] ?? "date";
  const direction = query.get("direction") === "asc" ? "asc" : "desc";
  const filtered = records.filter((record) =>
    (!player || String(record.player ?? "").toLowerCase().includes(player.toLowerCase())) &&
    (!club || record.team === club) && (!outcome || record.outcome === outcome),
  );
  filtered.sort((a, b) => compare(a, b, sort, direction) ||
    compare(a, b, "game_id", "asc") || compare(a, b, "event_id", "asc"));
  const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(lastPage, Math.max(1, Number.parseInt(query.get("page"), 10) || 1));
  const visibleRecords = filtered.slice((page - 1) * pageSize, page * pageSize);
  const seasonName = (year) => `${year}–${String(year + 1).slice(-2)}`;

  function link(changes) {
    return escape(`/?${new URLSearchParams({
      season, player, club, outcome, sort, direction, ...changes,
    })}`);
  }

  const table = visibleRecords.length ? `
    <div class="table-scroll" role="region" aria-label="Penalty records" tabindex="0">
      <table>
        <thead><tr>${columns.map(([key, label]) => {
          const active = key === sort;
          const next = active && direction === "asc" ? "desc" : "asc";
          const ariaSort = active ? ` aria-sort="${direction === "asc" ? "ascending" : "descending"}"` : "";
          return `<th scope="col"${ariaSort}><a href="${link({ sort: key, direction: next })}">${label}${active ? (direction === "asc" ? " ↑" : " ↓") : ""}</a></th>`;
        }).join("")}</tr></thead>
        <tbody>${visibleRecords.map((record) =>
          `<tr>${columns.map(([key]) => `<td>${escape(record[key] ?? "—")}</td>`).join("")}</tr>`,
        ).join("")}</tbody>
      </table>
    </div>` : `<p class="empty">${records.length ? "No records match these filters." : "No penalty records are available for this season."}</p>`;

  const pager = lastPage > 1 ? `
    <nav class="pager" aria-label="Record pages">
      ${page > 1 ? `<a href="${link({ page: page - 1 })}">Previous</a>` : ""}
      <span>Page ${page} of ${lastPage}</span>
      ${page < lastPage ? `<a href="${link({ page: page + 1 })}">Next</a>` : ""}
    </nav>` : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Browse raw Premier League penalty kick records by season, player, club and outcome.">
  <title>Premier League Penalty Records</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <main>
    <header>
      <h1>Premier League Penalty Records</h1>
      <p>Source <a href="https://strikerapi.com/data/premier-league-shot-data">StrikerAPI</a>${snapshot ? ` <span class="separator" aria-hidden="true">·</span> Last updated <time datetime="${escape(snapshot.refreshed_at)}">${escape(snapshot.refreshed_at.slice(0, 10))} UTC</time>` : ""}</p>
    </header>
    <section aria-label="Records">
      ${snapshot ? `
        <form method="get" action="/">
          <label>Season<select name="season">${options(seasons.map((entry) => entry.season), season, seasonName)}</select></label>
          <label>Player<input type="search" name="player" value="${escape(player)}" maxlength="100"></label>
          <label>Club<select name="club"><option value="">All clubs</option>${options(clubs, club)}</select></label>
          <label>Outcome<select name="outcome"><option value="">All outcomes</option>${options(outcomes, outcome)}</select></label>
          <input type="hidden" name="sort" value="${sort}">
          <input type="hidden" name="direction" value="${direction}">
          <button type="submit">Apply filters</button>
        </form>
        ${table}${pager}
        ${visibleRecords.length ? '<p class="notes">Coordinates use StrikerAPI’s pitch scale. An em dash indicates a missing value.</p>' : ""}
      ` : '<p class="empty">Penalty records will appear after the first data import.</p>'}
    </section>
  </main>
</body>
</html>`;
}
