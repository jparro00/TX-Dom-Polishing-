// Bots thinking on other threads (R-043), whatever threads the platform has: the server's worker threads, the page's
// Web Worker. A thread is handed a seat's view and answers with the bot's move; the thinker here sends each view to the
// thread with the fewest open, so one room's long think never holds up another's while a thread is free. A thread that
// fails is dropped and its open views are thought through again elsewhere; with no thread left, bots think inline.

import { chooseAction } from "../engine/ai/bot.ts";
import type { Action, SeatView } from "../engine/games.ts";
import type { Cancel, Log, Thinker } from "./sources.ts";

/** What a thread is sent: a view to answer, numbered so the answer finds its way back. */
export interface BotAsk {
  readonly id: number;
  readonly view: SeatView;
}

/** What a thread answers: the bot's move (null: it found none), or what went wrong working it out. */
export type BotReply =
  { readonly id: number; readonly action: Action | null } | { readonly id: number; readonly failed: string };

/** What a bot thread does with each ask, on the thread it runs on. */
export function answerAsk(ask: BotAsk): BotReply {
  try {
    return { id: ask.id, action: chooseAction(ask.view) };
  } catch (err) {
    return {
      id: ask.id,
      failed: err instanceof Error ? (err.stack ?? err.message) : String(err),
    };
  }
}

/** One other thread, as the platform gives it. */
export interface BotThread {
  post(ask: BotAsk): void;
  /** `reply` gets each answer; `failed` is called when the thread dies, after which it answers nothing more. */
  listen(reply: (reply: BotReply) => void, failed: (why: string) => void): void;
  /** Ends the thread; `failed` is not called for it. */
  stop(): void;
}

/** How to stop one think, wherever it is sent: it moves with the view when a thread fails. */
interface Ticket {
  cancel: Cancel;
}

interface Open {
  readonly view: SeatView;
  readonly done: (action: Action | null) => void;
  readonly ticket: Ticket;
}

interface Lane {
  readonly thread: BotThread;
  readonly open: Map<number, Open>;
  alive: boolean;
}

/** A thinker over bot threads, falling back on thinking inline when it has none left. */
export class ThreadThinker implements Thinker {
  readonly #lanes: Lane[];
  readonly #log: Log;
  #next = 0;

  constructor(threads: readonly BotThread[], log: Log) {
    this.#log = log;
    this.#lanes = threads.map((thread) => ({
      thread,
      open: new Map<number, Open>(),
      alive: true,
    }));
    for (const lane of this.#lanes)
      lane.thread.listen(
        (reply) => this.#replied(lane, reply),
        (why) => this.#failed(lane, why),
      );
  }

  /** How many threads are still working. */
  get threads(): number {
    return this.#lanes.filter((lane) => lane.alive).length;
  }

  think(view: SeatView, done: (action: Action | null) => void): Cancel {
    const ticket: Ticket = { cancel: () => {} };
    this.#send({ view, done, ticket });
    return () => ticket.cancel();
  }

  /** Sends a view to the freest thread, or thinks it through inline when no thread is left or it can't be sent. */
  #send(open: Open): void {
    open.ticket.cancel = () => {};
    const lane = this.#freest();
    if (lane === null) return this.#inline(open);
    const id = ++this.#next;
    lane.open.set(id, open);
    open.ticket.cancel = () => void lane.open.delete(id);
    try {
      lane.thread.post({ id, view: open.view });
    } catch (err) {
      lane.open.delete(id);
      open.ticket.cancel = () => {};
      this.#log(`a view could not be sent to a bot thread: ${err instanceof Error ? err.message : String(err)}`);
      this.#inline(open);
    }
  }

  #inline(open: Open): void {
    this.#answer(answerAsk({ id: 0, view: open.view }), open.done);
  }

  /** Ends every thread; later views are thought through inline. */
  stop(): void {
    for (const lane of this.#lanes) {
      lane.alive = false;
      lane.open.clear();
      lane.thread.stop();
    }
  }

  #freest(): Lane | null {
    let best: Lane | null = null;
    for (const lane of this.#lanes) if (lane.alive && (best === null || lane.open.size < best.open.size)) best = lane;
    return best;
  }

  #answer(reply: BotReply, done: (action: Action | null) => void): void {
    if ("failed" in reply) {
      this.#log(`a bot failed to think: ${reply.failed}`);
      done(null);
    } else done(reply.action);
  }

  #replied(lane: Lane, reply: BotReply): void {
    const open = lane.open.get(reply.id);
    if (open === undefined) return;
    lane.open.delete(reply.id);
    this.#answer(reply, open.done);
  }

  #failed(lane: Lane, why: string): void {
    if (!lane.alive) return;
    lane.alive = false;
    this.#log(`a bot thread stopped: ${why}`);
    const open = [...lane.open.values()];
    lane.open.clear();
    for (const each of open) this.#send(each);
  }
}
