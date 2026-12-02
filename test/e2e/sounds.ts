// Which of the game's sound files the page starts through Web Audio, by name (sfx-shuffle, sfx-play1, ...): the page's
// fetch, decodeAudioData and buffer-source start are wrapped to note each file's name as it is decoded and played.
// Install it after the page loads and before the first press, which is when the page fetches and decodes its sounds.

import type { Page } from "playwright";

interface Noted {
  __played: string[];
}

/** Starts noting the sounds the page plays. */
export async function noteSounds(page: Page): Promise<void> {
  await page.evaluate(() => {
    const noted = window as unknown as Window & Noted;
    noted.__played = [];
    const urlOf = new WeakMap<ArrayBuffer, string>();
    const nameOf = new WeakMap<AudioBuffer, string>();
    const fetched = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const res = await fetched(input, init);
      const url = String(input instanceof Request ? input.url : input);
      if (!url.endsWith(".mp3")) return res;
      const bytes = await res.arrayBuffer();
      urlOf.set(bytes, url);
      return { arrayBuffer: () => Promise.resolve(bytes) } as Response;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (
      this: BaseAudioContext,
      bytes: ArrayBuffer,
    ): Promise<AudioBuffer> {
      const url = urlOf.get(bytes) ?? "";
      return decode.call(this, bytes).then((buffer) => {
        nameOf.set(buffer, /([\w-]+?)-[A-Z0-9]+\.mp3$/.exec(url)?.[1] ?? url);
        return buffer;
      });
    } as typeof decode;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (
      this: AudioBufferSourceNode,
      ...args: Parameters<typeof start>
    ): void {
      noted.__played.push(this.buffer === null ? "" : (nameOf.get(this.buffer) ?? ""));
      start.apply(this, args);
    };
  });
}

/** The sounds played since noting began or was last taken, by name, and forgets them. */
export async function takeSounds(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as Window & Noted).__played.splice(0));
}
