/**
 * The circle scales with the route (Lisbon to Berlin gives 450 km). Shared by
 * the game and pipeline/routes.ts, so it imports nothing.
 */
export const routeRadiusKm = (distanceKm: number) => distanceKm / 5.15;
