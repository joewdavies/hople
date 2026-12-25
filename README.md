# Hople

A daily geography game: get from one city to another by naming cities inside a
circle. Preview: https://joewdavies.github.io/hople

```sh
npm install
npm run dev
```

The circle scales with the route: its radius is the distance from start to
destination / 5.15. The routes are in
`src/data/routes.json`, one a day; `pipeline/routes.ts` adds more.

Checks: `npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e`
(`PW_CHANNEL=msedge` uses an installed browser).

## Data

- City names and populations: [GeoNames](https://www.geonames.org/),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), and
  [Wikidata](https://www.wikidata.org/),
  [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The major cities
  load at once; the rest come a file at a time as names are typed
  (`public/data/cities/`, see `src/lib/shards.ts`).
- Borders: [Natural Earth](https://www.naturalearthdata.com/), public domain.

## Privacy

No cookies, ads or accounts. Your results stay in your browser.
[GoatCounter](https://www.goatcounter.com/) counts visits and wins anonymously.
