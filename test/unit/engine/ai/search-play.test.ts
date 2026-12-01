// The searching bot (ai/search-play.ts) on positions from Josh's examples (R-042).

import { test } from "node:test";
import assert from "node:assert/strict";
import { searchPlay } from "../../../../src/engine/ai/search-play.ts";
import type { PerSeat } from "../../../../src/engine/seats.ts";
import type { Tile } from "../../../../src/engine/tiles.ts";
import { view } from "../../../../src/engine/t42/view.ts";
import { inPlay, playAll } from "../t42/fixtures.ts";

const SIXES = { kind: "pip", pip: 6 } as const;

// Seat 0 holds six trumps and the 4-2; only seat 1's 4-4 beats the 4-2 for the other side.
const HANDS: PerSeat<readonly Tile[]> = [
  ["66", "65", "64", "63", "62", "61", "42"],
  ["44", "31", "30", "21", "20", "10", "00"],
  ["60", "55", "54", "43", "52", "51", "50"],
  ["53", "41", "40", "33", "32", "22", "11"],
];

test("against 84, a defender keeps the double that sets it", () => {
  // Seat 0 bids 84 in sixes and leads trumps; seat 1, out of them, must keep its 4-4 for the 4-2.
  const start = inPlay({ hands: HANDS, bidder: 0, bid: { points: 42, marks: 2, nello: false }, contract: SIXES });
  const state = playAll(start, ["66", "00", "60", "11", "65", "10", "50", "22", "64"]).state;
  const move = searchPlay(view(state, 1));
  assert.equal(move?.type, "play");
  assert.notDeepEqual(move, { type: "play", tile: "44" });
});

test("the searching bot leaves Nello and other games to the old play", () => {
  const nello = inPlay({
    hands: HANDS,
    bidder: 0,
    bid: { points: 42, marks: 1, nello: true },
    contract: { kind: "nello", doublesOwnSuit: false },
  });
  assert.equal(searchPlay(view(nello, 0)), null);
});
