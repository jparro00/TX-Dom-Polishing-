// The baseline bot for strength matches (R-042): today's bots, frozen. Rather than a copy in the tree (which the
// duplication rule forbids, and which would drift with the code it copies), the baseline is the engine as it was at
// one commit, read out of git history into a fresh temporary folder and loaded from there. Later changes to the bots
// can't reach it. It plays through the same entry point as today's bots (`chooseAction`), given today's views.

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Bot } from "./match.ts";

/** The bots as of 2026-12-01: palladium 7a976af, before R-042 changed them. A hash, because tags don't travel. */
export const BASELINE_COMMIT = "7a976afa0f850fa9b7d02b7b6ba35bd8b3abf987";

/** The baseline bot, or why it can't be loaded (no git, or a clone without that commit, such as a shallow one). */
export type Baseline = { readonly bot: Bot } | { readonly missing: string };

function botIn(loaded: unknown): Bot | null {
  if (typeof loaded !== "object" || loaded === null || !("chooseAction" in loaded)) return null;
  const choose = loaded.chooseAction;
  return typeof choose === "function" ? (choose as Bot) : null;
}

/** Writes `src/engine` at `commit` into `folder`, as ES modules. */
function extract(folder: string, commit: string): void {
  const here = fileURLToPath(new URL(".", import.meta.url));
  const repo = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: here, encoding: "utf8" });
  execFileSync("git", ["archive", "--format=tar", "-o", join(folder, "engine.tar"), commit, "src/engine"], {
    cwd: repo.trim(),
    stdio: "pipe",
  });
  execFileSync("tar", ["-xf", "engine.tar"], { cwd: folder, stdio: "pipe" });
  writeFileSync(join(folder, "package.json"), '{ "type": "module" }\n');
}

/**
 * Loads the bots as they were at `commit` (a full hash). Their modules stay loaded once imported, so the folder they
 * came from is removed at once.
 */
export async function loadBotAt(commit: string): Promise<Baseline> {
  const folder = mkdtempSync(join(tmpdir(), "tx-dom-baseline-"));
  try {
    extract(folder, commit);
    const bot = botIn(await import(pathToFileURL(join(folder, "src", "engine", "ai", "bot.ts")).href));
    return bot === null ? { missing: `commit ${commit.slice(0, 7)} has no chooseAction` } : { bot };
  } catch (error) {
    const why = error instanceof Error ? error.message.split("\n")[0] : String(error);
    return { missing: `the bots at commit ${commit.slice(0, 7)} can't be read from git: ${why}` };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** The baseline bot (BASELINE_COMMIT). */
export function loadBaseline(): Promise<Baseline> {
  return loadBotAt(BASELINE_COMMIT);
}

/** The bots before R-059 (palladium dca10b9): one 40k-node search budget for every decision. */
export const PRE_R059_COMMIT = "dca10b93e7ff318879a5834bf39bbd90dc8e63f8";

/** The bots before R-060 (palladium 11f1ee6): a bot partner's bids read like a human's. */
export const PRE_R060_COMMIT = "11f1ee6e239f45303229bda582d2da0c34009abf";

/** The bots after R-042 stage 2 (palladium 33b3eca): Texas 42's search play with the old bidding. */
export const STAGE2_COMMIT = "33b3eca05755ac22f308a4e4d94524c6637c6398";
