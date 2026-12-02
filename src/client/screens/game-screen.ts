// The table: felt, a tile for each of the game's set, the HUD, the choice card, the BONES drawer and the menu. Playback
// hands it one frame at a time (ui/playback.ts); it moves the tiles to the frame, with the frame's sound cues, and
// redraws what is around them. Tapping one of your tiles plays it when that is a legal move; while Texas Moon's bid
// winner chooses, swiping one of their tiles up trades it for the widow on the table, until the card sends the trade.
// Dragging one of your tiles sideways moves it in your hand, and the others slide over (R-054).

import type { GameEvent, GameId } from "../../engine/games.ts";
import type { Tile } from "../../engine/tiles.ts";
import type { RoomInfo } from "../../protocol/messages.ts";
import { boardOf } from "../ui/boards.ts";
import { cuesFor } from "../ui/cues.ts";
import { dominoDefs } from "../ui/domino.ts";
import { canHint, HINT_MS, hintOf } from "../ui/hint.ts";
import { historyStrips } from "../ui/history.ts";
import { claimTilePress, LIFT_PX, moved, nearestPlace } from "../ui/hand-order.ts";
import { hud } from "../ui/hud.ts";
import type { Geometry, Insets } from "../ui/layout/frame.ts";
import { atPlace, layout, tileInRow } from "../ui/layout/frame.ts";
import type { Frame } from "../ui/plan.ts";
import type { Screen } from "../ui/playback.ts";
import type { Cast } from "../ui/stage.ts";
import { yourOrder } from "../ui/sprites.ts";
import { cast, pile, transition } from "../ui/stage.ts";
import type { Table } from "../ui/table.ts";
import { swipeTrade, withArranged, withTrade } from "../ui/table.ts";
import type { Place } from "../ui/tile-layer.ts";
import { placeOf, TileLayer } from "../ui/tile-layer.ts";
import type { Reading } from "../ui/viewport.ts";
import { ScreenWatch } from "../ui/viewport.ts";
import { BonesView } from "./bones-view.ts";
import { el, reducedMotion, shown } from "./dom.ts";
import { HudView } from "./hud-view.ts";
import type { Layers } from "./layers.ts";
import type { MenuActions } from "./menu-view.ts";
import { Menu } from "./menu-view.ts";
import type { PanelActions } from "./panel-view.ts";
import { PanelView } from "./panel-view.ts";
import type { SettingsActions } from "./settings-view.ts";
import { SettingsSheet } from "./settings-view.ts";
import type { Sounds } from "./sound.ts";
import { TEXTURES } from "./texture-files.ts";
import "./screens.css";

export interface GameActions extends PanelActions, MenuActions, SettingsActions {}

/** A press that ends this far above where it started, and more up than across, is a swipe up. */
const SWIPE_PX = 24;

/** A tap this soon after a drag is let go is the drag's own click: it plays nothing. */
const AFTER_DRAG_MS = 400;

/** A press on a tile: its element, where it started, and what it has become so far (hand-order.ts claimTilePress). */
interface Press {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  claim: "tap" | "drag" | "other";
}

/** A tile of yours being dragged: its element and tile, where its place was when the drag began, and where it is held. */
interface Drag {
  readonly id: number;
  readonly tile: Tile;
  readonly fromX: number;
  readonly pressX: number;
  at: Place | null;
}

/** The order you dragged your tiles into, with the hand it is for and whether trump was named when you chose it. */
interface Arranged {
  readonly order: readonly Tile[];
  readonly handNo: number;
  readonly trumped: boolean;
}

export class GameScreen implements Screen {
  readonly #root = el("div", "game off");
  readonly #sounds: Sounds;
  readonly #actions: GameActions;
  readonly #hud: HudView;
  readonly #tiles: TileLayer;
  readonly #panel: PanelView;
  readonly #bones: BonesView;
  readonly #menu: Menu;
  readonly #settings: SettingsSheet;
  #hintTimer: ReturnType<typeof setTimeout> | undefined;
  readonly #probe = el("div", "insetProbe");
  readonly #watch = new ScreenWatch();
  /** A frame is booked to read the screen. */
  #watching = false;
  /** The game the table is laid out for: Texas 42 until a frame of another game it can draw comes. */
  #game: GameId = "t42";
  #geo: Geometry;
  #cast: Cast | null = null;
  #table: Table | null = null;
  #room: RoomInfo | null = null;
  /** The frame showing is the latest. */
  #frameLatest = false;
  /** Its moves may be made: the latest, and no move sent from it yet. */
  #latest = false;
  /** The game speed the last frame was shown at. */
  #speed = 1;
  /** Texas Moon: the tile swiped up to trade for the widow, shown traded until the trade is sent or the frame moves on. */
  #trade: Tile | null = null;
  #press: Press | null = null;
  #drag: Drag | null = null;
  /** When the last drag was let go (performance.now()). */
  #droppedAt = -Infinity;
  /**
   * Your tiles' order as you dragged it (R-054). Trump being named sorts the hand afresh, so an order chosen in the
   * bidding goes then; one chosen after holds to the end of the hand.
   */
  #arranged: Arranged | null = null;

  constructor(parent: HTMLElement, actions: GameActions, sounds: Sounds, layers: Layers) {
    this.#actions = actions;
    this.#sounds = sounds;
    const hudLayer = el("div", "hud");
    const tileLayer = el("div", "tiles");
    const defs = el("div");
    defs.innerHTML = dominoDefs(TEXTURES);
    this.#root.append(defs, el("div", "felt"), hudLayer, tileLayer, this.#probe);
    parent.append(this.#root);
    this.#hud = new HudView(hudLayer);
    this.#tiles = new TileLayer(tileLayer, sounds);
    this.#panel = new PanelView(this.#root, actions, sounds);
    this.#bones = new BonesView(this.#root, layers);
    const items = { hint: () => this.#hint(), settings: () => this.#settings.open(this.#room) };
    this.#menu = new Menu(this.#root, actions, items, sounds, layers);
    this.#settings = new SettingsSheet(this.#root, actions, sounds, layers);
    this.#geo = this.#layOut(this.#read());
    tileLayer.addEventListener("click", (e) => this.#tapped(e.target));
    tileLayer.addEventListener("pointerdown", (e) => this.#pressed(e));
    // A swipe or a drag ends wherever the finger leaves the screen: a mouse is over the felt by then, a finger still on
    // the tile.
    this.#root.addEventListener("pointermove", (e) => this.#movedPress(e));
    this.#root.addEventListener("pointerup", (e) => this.#released(e));
    this.#root.addEventListener("pointercancel", () => this.#cancelled());
    this.#place();
    this.#watchScreen();
  }

  /**
   * Set on every change the app routes; the menu and the drawer close only when the screen comes or goes, not on each
   * move. A hidden screen leaves no layer open: the next press would only close it.
   */
  set visible(on: boolean) {
    if (on === !this.#root.classList.contains("off")) return;
    shown(this.#root, on);
    this.#menu.close();
    this.#settings.close();
    this.#bones.close();
    if (on) this.#menu.refresh();
  }

  /** Forgets what is drawn: the next frame is drawn fresh (a new game, or after the view went away). */
  reset(): void {
    this.#cast = null;
    this.#table = null;
    this.#trade = null;
    this.#arranged = null;
    this.#drag = null;
    this.#press = null;
    this.#panel.reset();
    this.#bones.close();
    this.#unmark();
  }

  setRoom(room: RoomInfo | null): void {
    this.#room = room;
    this.#redraw();
  }

  /** A sent move was refused: the card and the tiles may be used again. */
  unlock(): void {
    this.#latest = this.#frameLatest;
    this.#panel.unlock();
    this.#hintable();
  }

  show(frame: Frame, speed: number, latest: boolean, quiet: boolean): number {
    const table = frame.table;
    if (table.game !== this.#game) {
      this.#game = table.game;
      this.#cast = null;
      this.#relayout(this.#read());
    }
    this.#table = table;
    this.#frameLatest = latest;
    this.#latest = latest;
    this.#speed = speed;
    this.#keepTrade(table);
    this.#keepArranged(table);
    this.#unmark();
    const ms = this.#move(this.#shown(), frame.event, speed, quiet);
    this.#holdAgain();
    this.#redraw(true);
    return ms;
  }

  outdated(): void {
    this.#frameLatest = false;
    this.#latest = false;
    this.#panel.outdated();
    this.#hintable();
  }

  /** The menu's Hint: marks the tile the bot would play for you, or the bid, trump or answer on the card. */
  #hint(): void {
    const action = hintOf(this.#table, this.#latest);
    if (action === null) return;
    if (action.type !== "play" && action.type !== "swap") {
      this.#panel.hint(action);
      return;
    }
    const id = this.#cast?.ids.get(action.tile);
    if (id === undefined) return;
    this.#tiles.mark(id);
    clearTimeout(this.#hintTimer);
    this.#hintTimer = setTimeout(() => this.#unmark(), HINT_MS);
  }

  #unmark(): void {
    clearTimeout(this.#hintTimer);
    this.#tiles.mark(null);
  }

  /** Hint works only on your move, on the latest frame. */
  #hintable(): void {
    this.#menu.canHint(canHint(this.#table, this.#latest));
  }

  /**
   * Moves the tiles to the table: from the pile when the first frame shown is a deal, else from what is drawn. Quiet:
   * with no sound cues.
   */
  #move(table: Table, event: GameEvent | null, speed: number, quiet: boolean): number {
    if (this.#cast === null) {
      if (event?.type !== "dealt") {
        this.#cast = cast(table, this.#geo);
        this.#tiles.place(this.#cast);
        return 0;
      }
      this.#cast = pile(table, this.#geo);
      this.#tiles.place(this.#cast);
    }
    const next = transition(this.#cast, table, this.#geo);
    this.#cast = next.cast;
    const cues = quiet ? [] : cuesFor(event, table, next.cast, next.steps);
    return this.#tiles.run(next.steps, speed, reducedMotion(), cues);
  }

  /** fresh: a new frame is showing. */
  #redraw(fresh = false): void {
    const table = this.#table;
    if (table === null) return;
    this.#hud.draw(hud(table, this.#room), historyStrips(table, this.#geo.history));
    this.#panel.draw(table, this.#room, this.#latest, fresh);
    this.#bones.draw(table);
    this.#hintable();
  }

  #tapped(target: EventTarget | null): void {
    if (performance.now() - this.#droppedAt < AFTER_DRAG_MS) return;
    const table = this.#table;
    const key = this.#keyOf(this.#tiles.idOf(target));
    if (table === null || key === null) return;
    const mine = table.hand.find((t) => t === key);
    if (mine === undefined) return;
    const legal = this.#latest && table.legal.some((a) => a.type === "play" && a.tile === mine);
    if (legal && this.#actions.act({ type: "play", tile: mine })) {
      this.#latest = false;
      this.#unmark();
      this.#hintable();
      return;
    }
    if (table.phase === "play") this.#sounds.play("invalid");
  }

  /** The key of the tile drawn by element `id`, or null for none. */
  #keyOf(id: number | null): string | null {
    if (id === null || this.#cast === null) return null;
    return [...this.#cast.ids].find(([, i]) => i === id)?.[0] ?? null;
  }

  /** The tiles slide to the table as drawn now, with no sound: a drag or a trade being chosen moved them. */
  #slide(): void {
    if (this.#cast === null) return;
    const next = transition(this.#cast, this.#shown(), this.#geo);
    this.#cast = next.cast;
    this.#tiles.run(next.steps, this.#speed, reducedMotion(), []);
  }

  /** A new frame keeps the trade being chosen only while it still offers that trade. */
  #keepTrade(table: Table): void {
    if (this.#trade !== null && withTrade(table, this.#trade) === table) this.#chooseTrade(null);
  }

  /** A new frame keeps the order you chose only for its hand, and one chosen in the bidding only until trump. */
  #keepArranged(table: Table): void {
    const kept = this.#arranged;
    if (kept === null) return;
    if (kept.handNo !== table.handNo || kept.trumped !== (table.contract !== null)) this.#arranged = null;
  }

  /** The table as drawn: the frame, with the trade being chosen and your tiles in the order you chose. */
  #shown(): Table {
    if (this.#table === null) throw new Error("no table showing");
    return withArranged(withTrade(this.#table, this.#trade), this.#arranged?.order ?? null);
  }

  #chooseTrade(tile: Tile | null): void {
    this.#trade = tile;
    this.#panel.trade(tile);
  }

  #pressed(e: PointerEvent): void {
    const id = this.#tiles.idOf(e.target);
    this.#press = id === null ? null : { id, x: e.clientX, y: e.clientY, claim: "tap" };
  }

  /** A press on a tile moving: once it goes sideways on one of your tiles, that tile is dragged along the hand. */
  #movedPress(e: PointerEvent): void {
    const press = this.#press;
    if (press === null) return;
    if (press.claim === "tap") {
      press.claim = claimTilePress(e.clientX - press.x, e.clientY - press.y);
      if (press.claim === "drag") this.#drag = this.#startDrag(press);
    }
    if (this.#drag !== null) this.#dragTo(this.#drag, e.clientX);
  }

  /** The drag of the tile pressed, or null when it is not one of your tiles face up. */
  #startDrag(press: Press): Drag | null {
    if (this.#table === null) return null;
    const table = this.#shown();
    const key = this.#keyOf(press.id);
    const tile = table.hand.find((t) => t === key);
    if (tile === undefined) return null;
    this.#unmark();
    const order = yourOrder(table);
    const from = tileInRow(atPlace(this.#geo.rows, 0), order.indexOf(tile), order.length);
    return { id: press.id, tile, fromX: from.x, pressX: press.x, at: null };
  }

  /**
   * The dragged tile follows the finger along the row; when it passes nearer another place in the hand it takes that
   * place, and the tiles between slide over.
   */
  #dragTo(drag: Drag, clientX: number): void {
    if (this.#table === null || this.#cast === null) return;
    const x = drag.fromX + clientX - drag.pressX;
    const order = yourOrder(this.#shown());
    const to = nearestPlace(atPlace(this.#geo.rows, 0), order.length, x);
    if (order.indexOf(drag.tile) !== to) {
      const table = this.#table;
      this.#arranged = { order: moved(order, drag.tile, to), handNo: table.handNo, trumped: table.contract !== null };
      this.#slide();
    }
    const pose = this.#cast.poses[drag.id];
    if (pose === undefined) return;
    drag.at = { ...placeOf(pose), x, y: pose.y - LIFT_PX };
    this.#tiles.hold(drag.id, drag.at);
  }

  /** After the tiles move to a new frame, the tile being dragged goes back under the finger, if it is still yours. */
  #holdAgain(): void {
    const drag = this.#drag;
    if (drag === null) return;
    if (this.#table === null || !this.#shown().hand.includes(drag.tile)) {
      this.#drag = null;
      return;
    }
    if (drag.at !== null) this.#tiles.hold(drag.id, drag.at);
  }

  /** Lets go of the tile being dragged: it settles into its place. */
  #dropDrag(): void {
    const drag = this.#drag;
    this.#drag = null;
    if (drag === null) return;
    this.#droppedAt = performance.now();
    const pose = this.#cast?.poses[drag.id];
    if (pose !== undefined && drag.at !== null) this.#tiles.drop(drag.id, drag.at, pose);
  }

  /** The browser took the press away (a system gesture): a drag ends where it is. */
  #cancelled(): void {
    this.#press = null;
    this.#dropDrag();
  }

  /** The key of the tile a press ending here swiped up, or null when it was no swipe up on a tile. */
  #swipedUp(e: PointerEvent): string | null {
    const press = this.#press;
    this.#press = null;
    if (press === null || press.claim === "drag") return null;
    const up = press.y - e.clientY;
    if (up < SWIPE_PX || up < Math.abs(e.clientX - press.x)) return null;
    return this.#keyOf(press.id);
  }

  /**
   * A swipe up on one of your tiles while you may trade for the widow: that tile trades places with the widow, or
   * swiping the widow's tile back takes the trade back.
   */
  #released(e: PointerEvent): void {
    if (this.#drag !== null) {
      this.#press = null;
      this.#dropDrag();
      return;
    }
    const key = this.#swipedUp(e);
    const table = this.#table;
    if (key === null || table === null || this.#cast === null || !this.#latest) return;
    const tile = swipeTrade(table, key);
    if (tile === undefined) return;
    this.#sounds.play("click");
    this.#chooseTrade(tile);
    this.#slide();
  }

  /**
   * The table is laid out again whenever the screen's size or safe areas change (R-014, ui/viewport.ts). Each of
   * these says they may have: the table's own box changing size (it covers the screen), the inset probe's padding
   * changing, a resize, a turn of the phone (which may move the insets with no resize), the page coming back.
   */
  #watchScreen(): void {
    const changed = (): void => this.#changed();
    const observer = new ResizeObserver(changed);
    observer.observe(this.#root);
    observer.observe(this.#probe, { box: "border-box" });
    addEventListener("resize", changed);
    // Safari before 16.4 has no screen.orientation; its resize and the observers still say most changes.
    if ("orientation" in screen) screen.orientation.addEventListener("change", changed);
    visualViewport?.addEventListener("resize", changed);
    addEventListener("pageshow", changed);
    document.addEventListener("visibilitychange", changed);
  }

  /** Reads the screen every frame until the readings hold still, laying the table out for each new one. */
  #changed(): void {
    this.#watch.poke();
    if (this.#watching) return;
    this.#watching = true;
    requestAnimationFrame(() => this.#frame());
  }

  #frame(): void {
    const reading = this.#read();
    const verdict = this.#watch.frame(reading);
    if (verdict.relayout) this.#relayout(reading);
    if (verdict.done) this.#watching = false;
    else requestAnimationFrame(() => this.#frame());
  }

  /** The screen's size (the table's own box: it covers the screen) and safe areas, from the probe's padding. */
  #read(): Reading {
    const style = getComputedStyle(this.#probe);
    const px = (v: string): number => Number.parseFloat(v) || 0;
    const insets: Insets = {
      top: px(style.paddingTop),
      right: px(style.paddingRight),
      bottom: px(style.paddingBottom),
      left: px(style.paddingLeft),
    };
    return { w: this.#root.clientWidth || innerWidth, h: this.#root.clientHeight || innerHeight, insets };
  }

  #layOut(reading: Reading): Geometry {
    this.#watch.frame(reading);
    return layout(reading.w, reading.h, reading.insets, boardOf(this.#game));
  }

  /**
   * Everything placed from the new geometry: the HUD, the card, the BONES button and drawer, the menu and its sheets
   * (open or not), and the tiles. The tiles are drawn at once where the frame showing leaves them on the new layout:
   * a tile part way along a move was crossing the old shape of the screen, so it lands rather than finish that path.
   * Playback keeps its own clock, so the next frame comes when it would have.
   */
  #relayout(reading: Reading): void {
    this.#geo = layout(reading.w, reading.h, reading.insets, boardOf(this.#game));
    this.#place();
    if (this.#table !== null && this.#cast !== null) {
      this.#cast = cast(this.#shown(), this.#geo);
      this.#tiles.place(this.#cast);
      this.#holdAgain();
    }
    this.#redraw();
  }

  #place(): void {
    this.#hud.place(this.#geo);
    this.#panel.place(this.#geo, boardOf(this.#game).tricks);
    this.#bones.place(this.#geo);
    this.#menu.place(this.#geo);
  }
}
