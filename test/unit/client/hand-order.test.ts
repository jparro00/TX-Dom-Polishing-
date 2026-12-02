// The order your tiles lie in (R-054): highest first until trump is named, then trumps first and each other suit
// together with its double leading; the order you drag them into, with a traded-in tile at its sorted place; and which
// presses on a tile are a drag.

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Tile } from "../../../src/engine/tiles.ts";
import {
  claimTilePress,
  DRAG_PX,
  handOrder,
  moved,
  nearestPlace,
  sortedHand,
} from "../../../src/client/ui/hand-order.ts";
import type { Row } from "../../../src/client/ui/layout/frame.ts";
import { tileInRow } from "../../../src/client/ui/layout/frame.ts";

const HAND: Tile[] = ["21", "55", "64", "50", "66", "31", "52"];

test("before trump is named the hand lies highest first", () => {
  assert.deepEqual(sortedHand(HAND, null), ["66", "64", "55", "52", "50", "31", "21"]);
});

test("with a pip trump, trumps come first, double then highest to lowest, then each suit with its double leading", () => {
  assert.deepEqual(sortedHand(HAND, { kind: "pip", pip: 5 }), ["55", "52", "50", "66", "64", "31", "21"]);
  assert.deepEqual(sortedHand(HAND, { kind: "pip", pip: 1 }), ["31", "21", "66", "64", "55", "52", "50"]);
});

test("with doubles trump, the doubles come first, highest first", () => {
  assert.deepEqual(sortedHand(HAND, { kind: "doubles", followMe: false }), ["66", "55", "64", "52", "50", "31", "21"]);
});

test("no trump sorts by suit, the same as highest first", () => {
  assert.deepEqual(sortedHand(HAND, { kind: "noTrump" }), sortedHand(HAND, null));
});

test("a Nello with doubles as their own suit puts the doubles together first", () => {
  assert.deepEqual(sortedHand(HAND, { kind: "nello", doublesOwnSuit: true }), [
    "66",
    "55",
    "64",
    "52",
    "50",
    "31",
    "21",
  ]);
});

test("the order you chose holds; a tile it lacks goes in at its sorted place", () => {
  const chosen: Tile[] = ["21", "31", "50", "52", "55", "64", "66"];
  assert.deepEqual(handOrder(HAND, null, chosen), chosen);
  assert.deepEqual(handOrder(HAND, null, null), sortedHand(HAND, null));
  const traded: Tile[] = ["21", "55", "64", "50", "66", "31", "43"];
  // The 4-3 sorts fifth (6-6 6-4 5-5 5-0 4-3 3-1 2-1), so it goes in fifth.
  assert.deepEqual(handOrder(traded, null, chosen), ["21", "31", "50", "55", "43", "64", "66"]);
});

test("a tile moved goes to the place it was dropped and the others close up around it", () => {
  const order: Tile[] = ["66", "64", "55", "52"];
  assert.deepEqual(moved(order, "66", 2), ["64", "55", "66", "52"]);
  assert.deepEqual(moved(order, "52", 0), ["52", "66", "64", "55"]);
  assert.deepEqual(moved(order, "64", 9), ["66", "55", "52", "64"]);
});

test("a dragged tile takes the place whose centre is nearest it", () => {
  const row: Row = { x: 200, y: 700, dx: 40, dy: 0, rot: 0, scale: 1 };
  assert.equal(nearestPlace(row, 7, -500), 0);
  assert.equal(nearestPlace(row, 7, 900), 6);
  assert.equal(nearestPlace(row, 7, tileInRow(row, 3, 7).x + 19), 3);
  assert.equal(nearestPlace(row, 7, tileInRow(row, 3, 7).x + 21), 4);
});

test("a press is a tap until it moves; sideways it is a drag, up or down it is not", () => {
  assert.equal(claimTilePress(DRAG_PX - 1, DRAG_PX - 1), "tap");
  assert.equal(claimTilePress(DRAG_PX, 2), "drag");
  assert.equal(claimTilePress(-DRAG_PX - 4, 6), "drag");
  assert.equal(claimTilePress(4, -DRAG_PX - 10), "other", "a swipe up stays a swipe up");
});
