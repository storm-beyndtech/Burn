/** Every address the site points at. The base is where the live site already is. */
export const BASE = "/burn-by-rugburn";
export const ORIGIN = "https://burn.rugburn.io";

export const links = {
  github: "https://github.com/storm-beyndtech/Burn",
  discord: "https://discord.com/invite/PvnMQ4233V",
  x: "https://x.com/rugburn_tm",
  rugburn: "https://www.rugburn.io/",
  privacy: "https://www.rugburn.io/privacy",
  binance: "https://www.rugburn.io/casefiles/binance-2026-001/case",
  kylie: "https://www.rugburn.io/casefiles/kylie-2026-001/case",
  waitlist: "https://www.rugburn.io/api/burn-waitlist",
} as const;

export const at = (path: string) => `${BASE}${path}`;
