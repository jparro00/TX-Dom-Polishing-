// R-055: a long press on one of your tiles lifts it off the table, and letting go turns it end for end in its place;
// it plays nothing, even on your turn. A press that moves sideways first is a drag and turns nothing. Texas 42 single
// player on one phone, with the mouse (the page's pointer events are the same for a finger).

import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { test } from "node:test";
import type { Page } from "playwright";
import type { Phone } from "./phone.ts";
import { settle, shotsOnFailure } from "./phone.ts";
import { rigFor } from "./rig.ts";
import { soloGame, untilFullTurn, yourTiles as hand } from "./solo.ts";

const rig = rigFor([42, 0, 0, 1]);

/** How far each of your tiles is turned, left to right, in whole degrees from 0 to 359. */
async function turns(page: Page): Promise<number[]> {
  const rots: number[] = [];
  for (const spot of await hand(page)) {
    const transform = await page
      .locator(".tiles .tile")
      .nth(spot.index)
      .evaluate((el: HTMLElement) => el.style.transform);
    const deg = Number(/rotate\((-?[\d.]+)deg\)/.exec(transform)?.[1]);
    assert.ok(Number.isFinite(deg), `a turn in ${transform}`);
    rots.push(((Math.round(deg) % 360) + 360) % 360);
  }
  return rots;
}

async function checkTurn(phones: Phone[]): Promise<void> {
  const player = await soloGame(rig(), phones);
  const page = player.phone.page;
  await untilFullTurn(player);

  const before = await hand(page);
  const was = await turns(page);
  const target = before[2];
  if (target === undefined) throw new Error("no hand");
  await page.mouse.move(target.x, target.y);
  await page.mouse.down();
  await page.waitForTimeout(700);
  const lifted = (await page.locator(".tiles .tile").nth(target.index).boundingBox())?.y ?? Infinity;
  const resting = target.y - target.height / 2;
  assert.ok(lifted < resting - 2, `the tile lifts off the table while held (${lifted} vs ${resting})`);
  await page.mouse.up();
  await settle(page);

  const after = await hand(page);
  assert.equal(after.length, 7, "the long press played nothing");
  assert.deepEqual(
    after.map((s) => s.index),
    before.map((s) => s.index),
    "every tile kept its place",
  );
  const now = await turns(page);
  assert.deepEqual(
    now,
    was.map((r, i) => (i === 2 ? (r + 180) % 360 : r)),
    "the pressed tile turned end for end, the others did not",
  );

  // A press that moves sideways straight away is a drag: it turns nothing.
  const first = after[0];
  const last = after.at(-1);
  if (first === undefined || last === undefined) throw new Error("no hand");
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  await page.mouse.move(last.x, first.y, { steps: 14 });
  await page.waitForTimeout(700);
  await page.mouse.up();
  await settle(page);
  const dragged = await turns(page);
  assert.deepEqual(dragged, [...now.slice(1), now[0]], "the dragged tile moved to the end, turned as it was");
  assert.equal((await hand(page)).length, 7, "the drag played nothing");
  await page.context().close();
}

test("Texas 42: a long press lifts a tile and letting go turns it; a drag turns nothing (R-055)", async (t: TestContext) => {
  const phones: Phone[] = [];
  await shotsOnFailure(
    t.name,
    () => phones,
    () => checkTurn(phones),
  );
});
