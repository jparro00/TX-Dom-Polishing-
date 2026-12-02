// What a press on a tile becomes. Held still on one of your tiles it lifts the tile off the table, and letting go
// turns it end for end and sets it back down in its place (R-055). Moved sideways first, it drags the tile along your
// hand and the others slide over (R-054). Swiped up, the game screen may make it a trade for Texas Moon's widow. Let
// go without any of these, it is a tap, which the game screen's click handles.

import type { Tile } from "../../engine/tiles.ts";
import {
  claimTilePress,
  LIFT_PX,
  LIFT_SCALE,
  LONG_PRESS_MS,
  moved,
  nearestPlace,
  TURN_MS,
  turnedOnce,
} from "../ui/hand-order.ts";
import type { Geometry } from "../ui/layout/frame.ts";
import { atPlace, tileInRow } from "../ui/layout/frame.ts";
import { yourOrder } from "../ui/sprites.ts";
import type { Cast } from "../ui/stage.ts";
import type { Arrangement, Table } from "../ui/table.ts";
import type { Place, TileLayer } from "../ui/tile-layer.ts";
import { placeOf } from "../ui/tile-layer.ts";

/** A press that ends this far above where it started, and more up than across, is a swipe up. */
const SWIPE_PX = 24;

/** A tap this soon after a drag or a turn is let go is that press's own click: it plays nothing. */
const AFTER_LET_GO_MS = 400;

/** What the game screen lends a press: the table as drawn, and the means to rearrange your tiles. */
export interface PressHost {
  /** The table as drawn, or null before a frame shows. */
  shown(): Table | null;
  cast(): Cast | null;
  geo(): Geometry;
  arranged(): Arrangement | null;
  /** Your tiles arranged with `change`, for the hand showing. */
  arrange(change: Partial<Arrangement>): void;
  /** The tiles slide to the table as drawn now. */
  slide(): void;
  /** Takes the hint's mark off. */
  unmark(): void;
}

/** A press on a tile: its element, where it started, and what it has become so far. */
interface Press {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  claim: "tap" | "drag" | "other" | "lift";
}

/** A tile of yours held up off the table: its element and tile, and where it is held (null until it is). */
interface Held {
  readonly id: number;
  readonly tile: Tile;
  at: Place | null;
}

/** A tile of yours being dragged: where its place was when the drag began, and where the press began. */
interface Drag extends Held {
  readonly fromX: number;
  readonly pressX: number;
}

/** The key of the tile drawn by element `id` in `cast`, or null for none. */
export function keyOf(cast: Cast | null, id: number | null): string | null {
  if (id === null || cast === null) return null;
  return [...cast.ids].find(([, i]) => i === id)?.[0] ?? null;
}

export class HandPress {
  readonly #host: PressHost;
  readonly #tiles: TileLayer;
  #press: Press | null = null;
  #drag: Drag | null = null;
  /** The tile a long press lifted, to turn when it is let go. */
  #lifted: Held | null = null;
  #liftTimer: ReturnType<typeof setTimeout> | undefined;
  /** When the last drag or turn was let go (performance.now()). */
  #letGoAt = -Infinity;

  constructor(host: PressHost, tiles: TileLayer) {
    this.#host = host;
    this.#tiles = tiles;
  }

  /** A click now is the click of a drag or a turn just let go: it plays nothing. */
  get justLetGo(): boolean {
    return performance.now() - this.#letGoAt < AFTER_LET_GO_MS;
  }

  /** Forgets any press: a new game, or the view went away. */
  reset(): void {
    this.#endPress();
    this.#drag = null;
    this.#lifted = null;
  }

  pressed(e: PointerEvent): void {
    this.#endPress();
    const id = this.#tiles.idOf(e.target);
    if (id === null) return;
    this.#press = { id, x: e.clientX, y: e.clientY, claim: "tap" };
    this.#liftTimer = setTimeout(() => this.#lift(), LONG_PRESS_MS);
  }

  /** A press on a tile moving: once it goes sideways on one of your tiles, that tile is dragged along the hand. */
  moved(e: PointerEvent): void {
    const press = this.#press;
    if (press === null) return;
    if (press.claim === "tap") {
      press.claim = claimTilePress(e.clientX - press.x, e.clientY - press.y);
      if (press.claim === "drag") this.#drag = this.#startDrag(press);
    }
    if (this.#drag !== null) this.#dragTo(this.#drag, e.clientX);
  }

  /**
   * The press let go: a lifted tile turns, a dragged one settles. Returns the key of the tile it swiped up, or null
   * when it was no swipe up on a tile.
   */
  released(e: PointerEvent): string | null {
    const press = this.#press;
    this.#endPress();
    if (this.#lifted !== null) {
      this.#setDown(true);
      return null;
    }
    if (this.#drag !== null || press === null || press.claim === "drag") {
      this.#dropDrag();
      return null;
    }
    const up = press.y - e.clientY;
    if (up < SWIPE_PX || up < Math.abs(e.clientX - press.x)) return null;
    return keyOf(this.#host.cast(), press.id);
  }

  /** The browser took the press away (a system gesture): a drag ends where it is, a lifted tile goes back unturned. */
  cancelled(): void {
    this.#endPress();
    this.#dropDrag();
    this.#setDown(false);
  }

  /** After the tiles move to a new frame, a tile held up goes back where it was held, if it is still yours. */
  holdAgain(): void {
    const table = this.#host.shown();
    const mine = (held: Held | null): boolean => held !== null && table !== null && table.hand.includes(held.tile);
    if (!mine(this.#drag)) this.#drag = null;
    if (!mine(this.#lifted)) this.#lifted = null;
    const dragAt = this.#drag?.at ?? null;
    if (this.#drag !== null && dragAt !== null) this.#tiles.hold(this.#drag.id, dragAt);
    if (this.#lifted !== null) {
      this.#lifted.at = this.#liftPlace(this.#lifted.id);
      if (this.#lifted.at !== null) this.#tiles.hold(this.#lifted.id, this.#lifted.at);
    }
  }

  /** The press is over: no long press is waiting on it. */
  #endPress(): void {
    clearTimeout(this.#liftTimer);
    this.#press = null;
  }

  /** The tile in your hand, face up, that element `id` draws, if it is one. */
  #yourTile(id: number): Tile | undefined {
    const key = keyOf(this.#host.cast(), id);
    return this.#host.shown()?.hand.find((t) => t === key);
  }

  /**
   * A press held still on one of your tiles lifts it off the table, bigger, to show it may be let go; moving it after
   * that drags nothing.
   */
  #lift(): void {
    const press = this.#press;
    if (press === null || press.claim !== "tap") return;
    const tile = this.#yourTile(press.id);
    if (tile === undefined) return;
    press.claim = "lift";
    this.#host.unmark();
    this.#lifted = { id: press.id, tile, at: null };
    this.holdAgain();
  }

  /** Where a lifted tile is held: above its place in the row, bigger. */
  #liftPlace(id: number): Place | null {
    const pose = this.#host.cast()?.poses[id];
    if (pose === undefined) return null;
    return { ...placeOf(pose), y: pose.y - LIFT_PX, scale: pose.scale * LIFT_SCALE };
  }

  /** Lets go of the lifted tile: it settles back into its place, turning end for end as it does when `turn`. */
  #setDown(turn: boolean): void {
    const lifted = this.#lifted;
    this.#lifted = null;
    if (lifted === null) return;
    this.#letGoAt = performance.now();
    if (turn) {
      this.#host.arrange({ turned: turnedOnce(this.#host.arranged()?.turned ?? [], lifted.tile) });
      this.#host.slide();
    }
    const pose = this.#host.cast()?.poses[lifted.id];
    if (pose !== undefined && lifted.at !== null) this.#tiles.drop(lifted.id, lifted.at, pose, TURN_MS);
  }

  /** The drag of the tile pressed, or null when it is not one of your tiles face up. */
  #startDrag(press: Press): Drag | null {
    const table = this.#host.shown();
    const tile = this.#yourTile(press.id);
    if (table === null || tile === undefined) return null;
    clearTimeout(this.#liftTimer);
    this.#host.unmark();
    const order = yourOrder(table);
    const from = tileInRow(atPlace(this.#host.geo().rows, 0), order.indexOf(tile), order.length);
    return { id: press.id, tile, fromX: from.x, pressX: press.x, at: null };
  }

  /**
   * The dragged tile follows the finger along the row; when it passes nearer another place in the hand it takes that
   * place, and the tiles between slide over.
   */
  #dragTo(drag: Drag, clientX: number): void {
    const table = this.#host.shown();
    if (table === null) return;
    const x = drag.fromX + clientX - drag.pressX;
    const order = yourOrder(table);
    const to = nearestPlace(atPlace(this.#host.geo().rows, 0), order.length, x);
    if (order.indexOf(drag.tile) !== to) {
      this.#host.arrange({ order: moved(order, drag.tile, to) });
      this.#host.slide();
    }
    const pose = this.#host.cast()?.poses[drag.id];
    if (pose === undefined) return;
    drag.at = { ...placeOf(pose), x, y: pose.y - LIFT_PX };
    this.#tiles.hold(drag.id, drag.at);
  }

  /** Lets go of the tile being dragged: it settles into its place. */
  #dropDrag(): void {
    const drag = this.#drag;
    this.#drag = null;
    if (drag === null) return;
    this.#letGoAt = performance.now();
    const pose = this.#host.cast()?.poses[drag.id];
    if (pose !== undefined && drag.at !== null) this.#tiles.drop(drag.id, drag.at, pose);
  }
}
