# Hople

A daily geography game: get from one city to another by naming cities inside a
circle. Preview: https://joewdavies.github.io/hople

```sh
npm install
npm run dev
```

`?r=450`, `600` (default) or `800` tries another circle size.

Checks: `npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e`
(`PW_CHANNEL=msedge` uses an installed browser).

## Data

- City names and populations: [GeoNames](https://www.geonames.org/),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Borders: [Natural Earth](https://www.naturalearthdata.com/), public domain.
