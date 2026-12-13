# Premier League Penalty Records

A Cloudflare Worker displays individual Premier League penalty records from StrikerAPI in a sortable, filterable table. The page shows the provider’s recorded outcomes and pitch coordinates. It includes no calculated statistics or data download.

## Deploy

1. Clone this repository. Use Node.js and Wrangler 4.45 or newer.
2. Sign in to Cloudflare with `npx wrangler login`.
3. Create the D1 database with `npx wrangler d1 create soccerpenaltystats`. If you already created it, use the existing database. Set its returned UUID as `database_id` under the D1 binding in `wrangler.toml`.
4. To apply the schema before deployment, run `npx wrangler d1 migrations apply DB --remote`. The Worker also initializes the tables automatically when it first needs them.
5. Run `npx wrangler deploy`, then add your [StrikerAPI key](https://strikerapi.com/signup) with `npx wrangler secret put SOCCERSTATSAPI`. Enter the key at Wrangler's prompt. Keep it out of GitHub.

The scheduled Worker checks at 14:00 UTC daily. It imports on the first eligible run each calendar month and skips all remaining days after a success. After a failure it makes one more attempt on a later day. The first deployed import starts on the next scheduled run once the database and key are configured. The site shows the prior snapshot while a refresh runs or fails.

Each import fetches the latest Premier League season reported by StrikerAPI, with one team-list call and one shot-map call per club. A complete import costs 201 credits and two attempts cost at most 402 of the 500 monthly free credits. Other use of your StrikerAPI key shares that allowance. Seasons captured before a new season starts remain available. The site does not automatically backfill older seasons.

## Run locally

Apply the schema with `npx wrangler d1 migrations apply DB --local`, then run `npx wrangler dev`. The page starts empty. For a real local import, put the key in the ignored `.dev.vars` file as `SOCCERSTATSAPI=your_key` and trigger the configured schedule from Wrangler Local Explorer. This uses real API credits.

Data is provided by [StrikerAPI](https://strikerapi.com/data/premier-league-shot-data). See its [usage rights](https://strikerapi.com/docs/usage-rights).

## Included World Cup dataset

`data/WorldCupShootouts.csv` is a local copy of the World Cup shootout dataset from 1982 through 2022. It contains 354 rows across 35 shootouts, including 34 placeholders for kicks that were never taken. The copy was retrieved from the creator's [GitHub repository](https://github.com/LuigiBizarro/world-cup-penalty-shootouts-82-22), which identifies the original [Kaggle dataset](https://www.kaggle.com/datasets/luigibizarro/world-cup-penalty-shootouts-1982-2022). The CSV preserves the source's zone, foot, goalkeeper direction, target, goal, kick number, and elimination fields.

## Included StatsBomb-derived dataset

`data/StatsBombPenalties.csv` is a local copy of the 1,032-record StatsBomb-derived penalty corpus from the [penalty-prediction project](https://github.com/SamiAGOURRAM/penalty-prediction), supplemented with shot endpoint coordinates from [StatsBomb Open Data](https://github.com/statsbomb/open-data).

The combined view loads both source CSVs from `public/data/`. Nine World Cup shootouts overlap. Their match mappings and kick sequences were verified against the StatsBomb event files using team, kick order and goal outcome. A kicking-foot disagreement in two Morocco–Spain rows leaves those keeper dives blank. The table shows 1,272 actual kicks, including 240 Kaggle-only kicks and 78 StatsBomb kicks enriched with Kaggle dive directions. All keeper directions use the shooter's view. A dash represents a missing value.
