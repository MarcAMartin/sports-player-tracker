import type { MetadataRoute } from "next";
import { LEAGUES } from "@player-radar/shared";
import { leagueHref, teamHref } from "@/lib/links";
import { serverApi, soft } from "@/lib/server-api";

const SITE = "https://www.mystatline.com";

/** Rebuilt once a day: the public pages, every league and every team in it. */
export const revalidate = 86400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const pages: MetadataRoute.Sitemap = [
    { url: SITE, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${SITE}/games`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${SITE}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE}/support`, changeFrequency: "yearly", priority: 0.2 },
  ];
  for (const l of LEAGUES) pages.push({ url: `${SITE}${leagueHref(l.key)}`, lastModified: now, changeFrequency: "daily", priority: 0.8 });
  const teams = await Promise.all(LEAGUES.map(async (l) => ({ league: l.key, list: (await soft(serverApi.teams(l.key))) ?? [] })));
  for (const { league, list } of teams)
    for (const t of list) pages.push({ url: `${SITE}${teamHref(league, t.id)}`, lastModified: now, changeFrequency: "daily", priority: 0.6 });
  return pages;
}
