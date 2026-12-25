# City list: proof of completeness

Written by `node pipeline/proof.ts`.

## Checks

| check | places | names | missed | explained | unexplained |
| --- | --: | --: | --: | --: | --: |
| national capitals | 203 | 500 | 0 | 0 | 0 |
| regional capitals | 3264 | 6016 | 0 | 0 | 0 |
| Natural Earth places | 7342 | 8292 | 0 | 0 | 0 |
| Wikidata cities and towns | 22689 | 35222 | 105 | 105 | 0 |
| awkward names | 688 | 1815 | 0 | 0 | 0 |

## Misses by category

- Wikidata cities and towns: Belarusian spelling of a Ukrainian town; the item still lists the Soviet Union, whose languages include Belarusian: 29
- Wikidata cities and towns: a metropolitan area or metropolitan municipality, not a city: 23
- Wikidata cities and towns: Wikidata's point is not where the town is; it is found at GeoNames' point: 18
- Wikidata cities and towns: the walled Baghdad of the year 762, gone; Baghdad is found: 5
- Wikidata cities and towns: the item has two points and the fixture took the wrong one; found at the other: 5
- Wikidata cities and towns: a business district of Moscow: 5
- Wikidata cities and towns: a federal state of Somalia, not a city: 4
- Wikidata cities and towns: a new area (district) of Tianjin, not a city: 4
- Wikidata cities and towns: names of Konya Province; the city Konya is found: 3
- Wikidata cities and towns: names of Kocaeli Province; its city is found as Izmit: 3
- Wikidata cities and towns: a district of Shanghai, not a city: 2
- Wikidata cities and towns: an island; its city, Lapu-Lapu, is found: 2
- Wikidata cities and towns: a province of Vietnam given city status: it has no one point: 1
- Wikidata cities and towns: a province of Vietnam, not a city: 1

## Coordinates

GeoNames and Wikidata are over 25 km apart for 325 places. By resolution:

- GeoNames kept: both points are in its region: 218 (over 100 km: 49)
- GeoNames kept: only its point is in the city's region: 77 (over 100 km: 51)
- GeoNames kept: neither point has neighbours of its region: 19 (over 100 km: 4)
- moved to Wikidata: only its point is in the city's region: 8 (over 100 km: 4)
- override: 3 (over 100 km: 2)

## File sizes

- 7048 files, 39946 kB, 17019 kB gzipped
- core.json: 1588 kB, 676 kB gzipped
- p-san.json: 712 kB, 259 kB gzipped
- p-bou.json: 276 kB, 84 kB gzipped
- p-cha.json: 204 kB, 79 kB gzipped
- p-vil.json: 202 kB, 78 kB gzipped
