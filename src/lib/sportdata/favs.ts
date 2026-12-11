import type { HubState, SportFav } from "@/lib/types";

export const isFav = (s: HubState, id: string) => (s.sport.favs ?? []).some((f) => f.id === id);
export const hasBell = (s: HubState, id: string) => (s.sport.bells ?? []).some((f) => f.id === id);

export function toggleFav(s: HubState, f: SportFav): HubState {
  const favs = s.sport.favs ?? [];
  return { ...s, sport: { ...s.sport, favs: favs.some((x) => x.id === f.id) ? favs.filter((x) => x.id !== f.id) : [...favs, f] } };
}
export function toggleBell(s: HubState, f: SportFav): HubState {
  const bells = s.sport.bells ?? [];
  return { ...s, sport: { ...s.sport, bells: bells.some((x) => x.id === f.id) ? bells.filter((x) => x.id !== f.id) : [...bells, f] } };
}
