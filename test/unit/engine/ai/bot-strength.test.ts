// The strength harness (tools/match.ts): bot against bot on the same seeded deals, every seating of the two, in each
// game. It must run each game to its end, repeat itself exactly, call two equal bots even and tell a stronger bot from
// a weaker one. Later stages of R-042 add their "the new bot beats the old" matches here.

import { test } from "node:test";
import assert from "node:assert/strict";
import { chooseAction } from "../../../../src/engine/ai/bot.ts";
import type { GameId } from "../../../../src/engine/games.ts";
import type { Bot, MatchResult } from "../../../../tools/match.ts";
import { playMatch } from "../../../../tools/match.ts";
import { games } from "../../scale.ts";

/** Games a match plays: a few in `npm test`, the counts R-042 measures by in `npm run test:stress`. */
const MATCH_GAMES: { readonly [Game in GameId]: number } = {
  t42: games(4, 1000),
  tn51: games(4, 1000),
  moon: games(6, 300),
};

const GAME_IDS = ["t42", "tn51", "moon"] as const;

/** A bot that plays the first move it is offered: legal, and no attempt to play well. */
const firstMove: Bot = (view) => view.legal[0] ?? null;

/** A result without its decision times, which are the clock's and differ from run to run. */
function untimed(result: MatchResult): unknown {
  return { ...result, time: null };
}

for (const game of GAME_IDS) {
  test(`a ${game} match plays every seating of every deal to the end, and the same deals play the same match`, () => {
    const spec = { game, games: game === "moon" ? 12 : 4, a: chooseAction, b: firstMove, firstDeal: 7 };
    const result = playMatch(spec);
    const seatings = game === "moon" ? 6 : 2;
    assert.equal(result.games, spec.games);
    assert.equal(result.deals, spec.games / seatings);
    assert.equal(result.a.wins + result.b.wins, result.games, "every game has one winner");
    assert.ok(result.hands >= result.games && result.a.contracts + result.b.contracts > 0);
    assert.ok(result.time[0].decisions > 0 && result.time[1].decisions > 0, "both bots were asked for moves");
    assert.deepEqual(untimed(playMatch(spec)), untimed(result));
  });

  test(`${game}: today's bots against themselves come out even`, () => {
    const result = playMatch({ game, games: MATCH_GAMES[game], a: chooseAction, b: chooseAction });
    assert.ok(result.share.low <= 0.5 && result.share.high >= 0.5, JSON.stringify(result.share));
    assert.deepEqual(result.a, result.b, "seated every way on the same deals, equal bots do the same");
  });

  test(`${game}: today's bots beat a bot that plays the first move offered`, () => {
    const result = playMatch({ game, games: game === "moon" ? 12 : 8, a: chooseAction, b: firstMove });
    assert.ok(result.share.low > 0.5, JSON.stringify(result.share));
  });
}
