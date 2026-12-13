const sourceDefinitions = {
  premier: {
    label: "Premier League · StrikerAPI",
    title: "Premier League Penalty Records",
    description: "Browse raw Premier League penalty kick records by season, player, club and outcome.",
    sourceLink: "https://strikerapi.com/data/premier-league-shot-data",
    sourceText: "StrikerAPI",
    columns: [
      ["date", "Date"], ["player", "Player"], ["team", "Club"], ["minute", "Minute"],
      ["outcome", "Outcome"], ["body_part", "Body part"], ["x", "Start X"], ["y", "Start Y"],
      ["end_x", "End X"], ["end_y", "End Y"], ["period", "Period"], ["game_id", "Match ID"],
      ["event_id", "Event ID"],
    ],
    notes: "Coordinates use StrikerAPI’s pitch scale. An em dash indicates a missing value.",
  },
  statsbomb: {
    label: "StatsBomb + World Cup (Kaggle)",
    title: "Combined Penalty Records",
    description: "Browse StatsBomb penalty records and World Cup shootout records with recorded keeper dives.",
    sourceLink: "https://github.com/SamiAGOURRAM/penalty-prediction",
    sourceText: "StatsBomb-derived data",
    columns: [
      ["match_id", "Match ID"], ["competition", "Competition"], ["season", "Season"],
      ["period", "Period"], ["minute", "Minute"], ["is_shootout", "Shootout"],
      ["shootout_kick_order", "Team kick order"], ["kick_number", "Shootout kick #"],
      ["team", "Team"], ["kicker", "Kicker"],
      ["body_part", "Body part"], ["outcome", "Outcome"],
      ["end_x", "End X"], ["end_y", "End Y"], ["end_z", "End Z"], ["direction", "Shot direction (StatsBomb code)"],
      ["zone", "Kaggle shot zone"], ["keeper_dive", "Keeper dive"], ["data_source", "Dataset"],
    ],
    notes: "Keeper dive is from the shooter’s view. Center is the source’s center category. A dash indicates unavailable data. End Z is the shot endpoint height.",
  },
};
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

export function renderPage(url, { source, records, seasons, refreshedAt, useFallback }) {
  const definition = sourceDefinitions[source];
  const columns = definition.columns;
  const clubs = [...new Set(records.map((record) => record.team).filter(Boolean))].sort();
  const outcomes = [...new Set(records.map((record) => record.outcome).filter(Boolean))].sort();
  const query = url.searchParams;
  const player = (query.get("player") ?? "").trim().slice(0, 100);
  const club = clubs.find((value) => value === query.get("club")) ?? "";
  const outcome = outcomes.find((value) => value === query.get("outcome")) ?? "";
  const diveOptions = ["Recorded", "Left", "Center", "Right"];
  const dive = source === "statsbomb" ? diveOptions.find((value) => value === query.get("dive")) ?? "" : "";
  const sort = columns.find(([key]) => key === query.get("sort"))?.[0] ?? columns[0][0];
  const direction = query.get("direction") === "asc" ? "asc" : "desc";
  const filtered = records.filter((record) =>
    (!player || String(record.player ?? record.kicker ?? "").toLowerCase().includes(player.toLowerCase())) &&
    (!club || record.team === club) && (!outcome || record.outcome === outcome) &&
    (!dive || (dive === "Recorded" ? Boolean(record.keeper_dive) : record.keeper_dive === dive)),
  );
  filtered.sort((a, b) => compare(a, b, sort, direction) ||
    compare(a, b, "match_id", "asc") || compare(a, b, "event_id", "asc"));
  const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(lastPage, Math.max(1, Number.parseInt(query.get("page"), 10) || 1));
  const visibleRecords = filtered.slice((page - 1) * pageSize, page * pageSize);
  const seasonName = (year) => `${year}–${String(year + 1).slice(-2)}`;

  function link(changes) {
    return escape(`/?${new URLSearchParams({
      source, season: query.get("season") ?? "", player, club, outcome, dive, sort, direction, ...changes,
    })}`);
  }

  const emptyMessage = records.length ? "No records match these filters." : source === "premier"
    ? 'Premier League records are unavailable. <a href="/?source=statsbomb">Browse the combined penalty records</a>.'
    : "No penalty records are available.";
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
    </div>` : `<p class="empty">${emptyMessage}</p>`;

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
  <meta name="description" content="${escape(definition.description)}">
  <title>${escape(definition.title)}</title>
  <link rel="icon" href="/favicon.ico?v=3" type="image/x-icon">
  <link rel="icon" href="/favicon.png?v=3" type="image/png" sizes="256x256">
  <link rel="apple-touch-icon" href="/favicon.png?v=3">
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <main>
    <header>
      <h1>${escape(definition.title)}</h1>
      <p>Source <a href="${definition.sourceLink}">${escape(definition.sourceText)}</a>${source === "statsbomb" ? ' and <a href="https://www.kaggle.com/datasets/luigibizarro/world-cup-penalty-shootouts-1982-2022">World Cup data (Kaggle)</a>' : ""}${refreshedAt ? ` <span class="separator" aria-hidden="true">·</span> Last updated <time datetime="${escape(refreshedAt)}">${escape(refreshedAt.slice(0, 10))} UTC</time>` : ""}</p>
    </header>
    <section aria-label="Records">
      ${useFallback ? '<p class="notes">Premier League records are unavailable. Showing the combined penalty records.</p>' : ""}
      <form method="get" action="/">
        <label>Dataset<select name="source">${options(Object.entries(sourceDefinitions).map(([key]) => key), source, (key) => sourceDefinitions[key].label)}</select></label>
        ${source === "premier" ? `<label>Season<select name="season">${options(seasons.map((entry) => entry.season), Number(query.get("season")), seasonName)}</select></label>` : ""}
        <label>Player<input type="search" name="player" value="${escape(player)}" maxlength="100"></label>
        <label>Club<select name="club"><option value="">All clubs</option>${options(clubs, club)}</select></label>
        <label>Outcome<select name="outcome"><option value="">All outcomes</option>${options(outcomes, outcome)}</select></label>
        ${source === "statsbomb" ? `<label>Keeper dive<select name="dive"><option value="">All kicks</option>${options(diveOptions, dive)}</select></label>` : ""}
        <input type="hidden" name="sort" value="${escape(sort)}">
        <input type="hidden" name="direction" value="${escape(direction)}">
        <button type="submit">Apply filters</button>
      </form>
      ${table}${pager}
      ${visibleRecords.length ? `<p class="notes">${definition.notes}</p>` : ""}
    </section>
  </main>
</body>
</html>`;
}
