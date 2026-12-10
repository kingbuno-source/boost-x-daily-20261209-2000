// Dec 9 Boost X entry: the X posts are the work, this file only
// sanity-checks their addresses and leaves a tidy copy behind.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BOUNTY = "boost-x-daily-20261209-2000";
const FLOOR = "https://x.com/makefunai/status/2130102330930467037";
const LIMIT = 4;

interface Entry {
  account: string;
  numericId: bigint;
  canonical: string;
}

function parseAddress(raw: unknown, index: number): Entry {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new Error(`posts[${index}] should be an X post address`);
  }
  if (raw.includes("/i/web/status/")) {
    throw new Error(`posts[${index}] needs the account handle in its address`);
  }
  const parts = raw.trim().split("/");
  // Expect: https: / / host / handle / status / id [?...]
  const host = (parts[2] ?? "").toLowerCase();
  const handle = parts[3] ?? "";
  const marker = parts[4] ?? "";
  const idPart = (parts[5] ?? "").split(/[?#]/)[0];
  const hostOk = ["x.com", "www.x.com", "mobile.x.com",
    "twitter.com", "www.twitter.com", "mobile.twitter.com"].includes(host);
  if (!hostOk || marker !== "status" || !/^[A-Za-z0-9_]{1,15}$/.test(handle)
      || !/^[0-9]+$/.test(idPart)) {
    throw new Error(`posts[${index}] is not an x.com/<handle>/status/<id> address`);
  }
  if (handle.toLowerCase() === "makefunai") {
    throw new Error(`posts[${index}] points at make.fun's own account`);
  }
  return {
    account: handle.toLowerCase(),
    numericId: BigInt(idPart),
    canonical: `https://x.com/${handle}/status/${idPart}`,
  };
}

function loadEntries(dir: string): Entry[] {
  const parsed: unknown = JSON.parse(readFileSync(join(dir, "POSTS.json"), "utf8"));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error('POSTS.json should look like {"posts":[...]}');
  }
  const list = (parsed as { posts?: unknown }).posts;
  if (!Array.isArray(list)) throw new Error('"posts" should be a list');
  if (list.length > LIMIT) throw new Error(`at most ${LIMIT} posts, got ${list.length}`);
  const entries = list.map(parseAddress);
  const seen = new Set<string>();
  for (const e of entries) {
    const key = e.numericId.toString();
    if (seen.has(key)) throw new Error(`post ${key} appears twice`);
    seen.add(key);
  }
  const accounts = new Set(entries.map((e) => e.account));
  if (accounts.size > 1) throw new Error("all posts must share one X account");
  entries.sort((a, b) => (a.numericId < b.numericId ? -1 : 1));
  return entries;
}

const sourceDir = process.env.MAKEFUN_BOT_DIR ?? ".";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? ".";
const entries = loadEntries(sourceDir);
mkdirSync(outputDir, { recursive: true });
writeFileSync(
  join(outputDir, "posts.json"),
  JSON.stringify({ posts: entries.map((e) => e.canonical) }) + "\n",
);
const summary = [
  `Bounty: https://make.fun/bounty/${BOUNTY}`,
  `Pool starts at: ${FLOOR}`,
  entries.length === 0
    ? "No post addresses filled in yet."
    : `${entries.length} post(s) from @${entries[0].account}:`,
  ...entries.map((e) => `  ${e.canonical}`),
  "Each post answers a different pool post and that pool post is liked.",
  "Scoring at the deadline: likes + 2 x reposts + 2 x quotes.",
].join("\n");
writeFileSync(join(outputDir, "report.txt"), summary + "\n");
