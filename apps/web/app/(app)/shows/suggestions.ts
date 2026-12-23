import type { Show } from "@live-memoir/core";

/** 表單的自動完成:這個人以前填過的藝人、場館、城市 */
export function suggestionsFrom(shows: readonly Show[]) {
  const unique = (values: string[]) => [...new Set(values.filter(Boolean))];
  return {
    artists: unique(shows.flatMap((s) => s.artists)),
    venues: unique(shows.map((s) => s.venue)),
    cities: unique(shows.map((s) => s.city)),
  };
}
