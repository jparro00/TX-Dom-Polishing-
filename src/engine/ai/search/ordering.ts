// Which of a seat's legal tiles the solver tries, and in what order. Tiles that are alike in the position are tried
// once: two tiles that follow only the same one suit, with the same count, and no tile still out (in a hand or in the
// trick) ranked between them, win and lose the same tricks whichever is played. The order puts the moves most likely
// to settle the question first, so the search can stop early: winning cheaply, keeping a partner's trick, ducking.
// Both run at every node of the search, so they work on masks and the search's own buffers, allocating nothing.

import type { Measure } from "./objective.ts";
import type { CompiledRules } from "./rules.ts";
import { bit, lowestIn } from "./rules.ts";

/** The seat to play and the trick in progress, as move ordering sees them. */
export interface Turn {
  seat: number;
  /** The led tile, or -1 when the seat is leading. */
  lead: number;
  /** The tile winning the trick so far, and its seat (unused when leading). */
  best: number;
  bestSeat: number;
  /** Tiles still out in the other seats' hands. */
  others: number;
}

/** Where ordered moves are written: `tiles` from `at` on, with a score each in `scores`. */
export interface MoveList {
  readonly tiles: Int8Array;
  readonly scores: Int16Array;
  at: number;
}

/** The next tile above `t` in its only suit that is still out, or -1. */
function nextLiveAbove(rules: CompiledRules, t: number, suit: number, live: number): number {
  let next = -1;
  for (let rest = (rules.aboveInSuit[t] ?? 0) & live; rest !== 0; rest &= rest - 1) {
    const u = lowestIn(rest);
    if (next < 0 || rules.rankOf(u, suit) < rules.rankOf(next, suit)) next = u;
  }
  return next;
}

/** The legal tile just above `t` that is alike to it, or -1. `live`: every tile still in a hand or in the trick. */
function alikeAbove(rules: CompiledRules, t: number, legal: number, live: number): number {
  const suit = rules.soleSuit[t] ?? -1;
  if (suit < 0) return -1;
  const above = nextLiveAbove(rules, t, suit, live);
  const alike = above >= 0 && (legal & bit(above)) !== 0 && rules.count[above] === rules.count[t];
  return alike ? above : -1;
}

/** `legal` with each run of alike tiles cut to its top tile. */
export function distinctMoves(rules: CompiledRules, legal: number, live: number): number {
  let kept = legal;
  for (let rest = legal; rest !== 0; rest &= rest - 1) {
    const t = lowestIn(rest);
    if (alikeAbove(rules, t, legal, live) >= 0) kept &= ~bit(t);
  }
  return kept;
}

/** The top tile of the run of alike tiles `t` belongs to: the move searched in its place. */
export function representative(rules: CompiledRules, t: number, legal: number, live: number): number {
  let top = t;
  for (let above = alikeAbove(rules, top, legal, live); above >= 0; above = alikeAbove(rules, top, legal, live))
    top = above;
  return top;
}

/** A tile's strength for ordering: its rank in the suit it would lead, trumps above every other suit. */
function strength(rules: CompiledRules, t: number): number {
  const trump = (rules.trumpMask & bit(t)) !== 0 ? 16 : 0;
  return trump + rules.rankOf(t, rules.led[t] ?? 0);
}

/**
 * How good a lead `t` is for a seat that wants the trick: a tile nobody else can beat in its suit (and, when it isn't
 * trump, nobody can trump) first, then one nobody can beat in its suit, then by strength.
 */
function leadValue(rules: CompiledRules, t: number, others: number): number {
  if ((rules.outranks[t] ?? 0) & others) return strength(rules, t);
  const trumpLead = (rules.trumpMask & bit(t)) !== 0;
  return (trumpLead || (rules.trumpMask & others) === 0 ? 64 : 32) + strength(rules, t);
}

/** How much the seat to play would like playing `t` now: higher is tried first. */
function preference(rules: CompiledRules, t: number, turn: Turn, measure: Measure): number {
  const { favoured, scores, countsPoints } = measure;
  const wantsOwnTrick = favoured[turn.seat] === scores[turn.seat];
  const count = countsPoints ? (rules.count[t] ?? 0) : 0;
  if (turn.lead < 0) return wantsOwnTrick ? leadValue(rules, t, turn.others) : -strength(rules, t);
  const wins = rules.beats(t, turn.best, turn.lead);
  const goodNow = favoured[turn.seat] === scores[turn.bestSeat];
  const goodAfter = wins ? wantsOwnTrick : goodNow;
  if (!goodAfter) return -1000 - 4 * count - strength(rules, t);
  if (wins) return 1000 - strength(rules, t);
  return 1000 + 4 * count + (countsPoints ? -strength(rules, t) : strength(rules, t));
}

/** Moves tile `t`, one of the `n` moves in `list`, to the front, keeping the others' order. */
export function promote(list: MoveList, n: number, t: number): void {
  const { tiles, at } = list;
  let i = tiles.subarray(at, at + n).indexOf(t);
  if (i < 0) return;
  for (; i > 0; i--) tiles[at + i] = tiles[at + i - 1] ?? 0;
  tiles[at] = t;
}

/** Writes `moves` into `list`, best first, and returns how many there are. */
export function orderMoves(rules: CompiledRules, moves: number, turn: Turn, measure: Measure, list: MoveList): number {
  const { tiles, scores, at } = list;
  let n = 0;
  for (let rest = moves; rest !== 0; rest &= rest - 1) {
    const t = lowestIn(rest);
    const score = preference(rules, t, turn, measure);
    let i = at + n;
    for (; i > at && (scores[i - 1] ?? 0) < score; i--) {
      tiles[i] = tiles[i - 1] ?? 0;
      scores[i] = scores[i - 1] ?? 0;
    }
    tiles[i] = t;
    scores[i] = score;
    n++;
  }
  return n;
}
