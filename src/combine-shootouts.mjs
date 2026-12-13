// Kaggle game IDs matched to StatsBomb World Cup event files. The full shootout
// sequence was checked against the original event order for each match.
const sharedMatches = {
  27: "7582", 28: "7581", 29: "7585", 30: "8652", 31: "3869219",
  32: "3869220", 33: "3869420", 34: "3869321", 35: "3869685",
};

const countries = {
  ARG: "Argentina", BEL: "Belgium", BRA: "Brazil", BUL: "Bulgaria", CHI: "Chile",
  COL: "Colombia", CRA: "Croatia", CRO: "Croatia", DEN: "Denmark", ENG: "England",
  FRA: "France", GER: "Germany", GHA: "Ghana", GRE: "Greece", IRE: "Ireland",
  ITA: "Italy", JAP: "Japan", KOR: "South Korea", MAR: "Morocco", MEX: "Mexico",
  NED: "Netherlands", PAR: "Paraguay", POR: "Portugal", ROM: "Romania", RUS: "Russia",
  SPA: "Spain", SWE: "Sweden", SWZ: "Switzerland", UKR: "Ukraine", URU: "Uruguay", YUG: "Yugoslavia",
};

const editionEndIds = [1, 4, 8, 11, 14, 16, 20, 22, 26, 30, 35];
const diveLabels = { L: "Left", C: "Center", R: "Right" };
const footLabels = { L: "Left Foot", R: "Right Foot" };

export function combineShootouts(statsBomb, kaggle) {
  const records = statsBomb.map((row) => ({ ...row, keeper_dive: null, data_source: "StatsBomb" }));
  const kaggleOnly = [];

  for (const gameId of new Set(kaggle.map((row) => row.Game_id))) {
    // The source pads some shootouts with rows for kicks that never happened.
    const kicks = kaggle.filter((row) => row.Game_id === gameId && ["0", "1"].includes(row.Goal))
      .sort((a, b) => Number(a.Penalty_Number) - Number(b.Penalty_Number));
    const matchId = sharedMatches[gameId];
    if (!matchId) {
      const season = 1982 + 4 * editionEndIds.findIndex((lastId) => Number(gameId) <= lastId);
      kaggleOnly.push(...kicks.map((kick) => ({
        match_id: `Kaggle ${gameId}`, competition: "FIFA World Cup", season, is_shootout: "True",
        team: countries[kick.Team] ?? kick.Team, body_part: footLabels[kick.Foot],
        outcome: kick.Goal === "1" ? "Goal" : "No goal", kick_number: Number(kick.Penalty_Number),
        keeper_dive: diveLabels[kick.Keeper.toUpperCase()], zone: kick.Zone,
        data_source: "Kaggle",
      })));
      continue;
    }

    const candidates = records.filter((row) => row.match_id === matchId && row.is_shootout === "True" &&
      row.competition === "FIFA World Cup" && row.season === (Number(gameId) <= 30 ? "2018" : "2022"))
      .sort((a, b) => Number(a.shootout_kick_order) - Number(b.shootout_kick_order));
    const byTeam = new Map();
    for (const row of candidates) {
      if (!byTeam.has(row.team)) byTeam.set(row.team, []);
      byTeam.get(row.team).push(row);
    }
    const matched = kicks.map((kick) => byTeam.get(countries[kick.Team])?.shift());
    if (candidates.length !== kicks.length || !matched.every((row, index) =>
      row && (row.outcome === "Goal") === (kicks[index].Goal === "1"))) continue;

    for (const [index, row] of matched.entries()) {
      const kick = kicks[index];
      if (row.body_part !== footLabels[kick.Foot]) continue;
      row.keeper_dive = diveLabels[kick.Keeper.toUpperCase()];
      row.kick_number = Number(kick.Penalty_Number);
      row.zone = kick.Zone;
      row.data_source = "StatsBomb + Kaggle";
    }
  }

  return [...records, ...kaggleOnly];
}
