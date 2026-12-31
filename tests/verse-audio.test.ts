import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MIX_CONTEXT_WAIT_MS,
  enablePlaybackAudioSession,
  logPlaybackIssue,
  mixContextReady,
  resetVerseAudioForTests,
  toggleVerseAudio,
  verseAudioSnapshot,
} from "@/lib/verseAudio";

const source = readFileSync(path.resolve(__dirname, "../lib/verseAudio.ts"), "utf8");

type FakePlayer = {
  src: string;
  preload: string;
  playsInline: boolean;
  playCalls: number;
  pause: () => void;
  load: () => void;
  play: () => Promise<void>;
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
  addEventListener: (type: string, listener: () => void) => void;
  dispatch: (type: string) => void;
};

const players: FakePlayer[] = [];

class FakeAudio {
  src = "";
  preload = "";
  playsInline = false;
  playCalls = 0;
  private listeners = new Map<string, Array<() => void>>();

  constructor() {
    players.push(this);
  }

  setAttribute() {}
  removeAttribute(name: string) {
    if (name === "src") this.src = "";
  }
  load() {}
  pause() {}
  play() {
    this.playCalls += 1;
    queueMicrotask(() => this.dispatch("playing"));
    return Promise.resolve();
  }
  addEventListener(type: string, listener: () => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }
  dispatch(type: string) {
    for (const listener of this.listeners.get(type) ?? []) listener();
  }
}

class BrokenAudioContext {
  state = "suspended";
  currentTime = 0;
  destination = {};
  resume() {
    return Promise.resolve();
  }
  createBuffer() {
    throw new Error("unlock failed");
  }
  createBufferSource() {
    throw new Error("no buffer source");
  }
  createGain() {
    throw new Error("no gain");
  }
  createOscillator() {
    throw new Error("no oscillator");
  }
  decodeAudioData() {
    return Promise.reject(new Error("decode failed"));
  }
}

function installBrowserStubs(options?: { audioContext?: unknown; audioSession?: { type: string } }) {
  players.length = 0;
  const audioSession = options?.audioSession ?? { type: "auto" };
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("AudioContext", options?.audioContext ?? BrokenAudioContext);
  vi.stubGlobal("navigator", { audioSession });
  vi.stubGlobal("URL", {
    createObjectURL: () => "blob:kshan-voice",
    revokeObjectURL: () => undefined,
  });
  return audioSession;
}

async function flushPlayback() {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 500));
}

describe("verse playback helpers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("marks the page as playback when audioSession is present", () => {
    const audioSession = { type: "auto" };
    expect(enablePlaybackAudioSession({ audioSession })).toBe(true);
    expect(audioSession.type).toBe("playback");
  });

  it("returns false when the browser has no audioSession", () => {
    expect(enablePlaybackAudioSession({})).toBe(false);
    expect(enablePlaybackAudioSession(null)).toBe(false);
  });

  it("treats only a running context as ready for bell and drone", () => {
    expect(mixContextReady("running")).toBe(true);
    expect(mixContextReady("suspended")).toBe(false);
    expect(mixContextReady("closed")).toBe(false);
    expect(mixContextReady(undefined)).toBe(false);
    expect(MIX_CONTEXT_WAIT_MS).toBeGreaterThan(100);
    expect(MIX_CONTEXT_WAIT_MS).toBeLessThan(1000);
  });

  it("logs a short step name without verse text or tokens", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    logPlaybackIssue("html-play", new Error("NotAllowedError"));
    expect(warn).toHaveBeenCalledWith("[kshan-audio]", "html-play", "NotAllowedError");
    const printed = warn.mock.calls.flat().join(" ");
    expect(printed).not.toMatch(/verseId|Bearer|pronounce\?/);
  });

  it("plays the verse through HTML audio and unlocks it in the tap path", () => {
    expect(source).toMatch(/enablePlaybackAudioSession/);
    expect(source).toMatch(/audioSession\.type = "playback"/);
    expect(source).toMatch(/unlockHtmlPlayer\(player\)/);
    expect(source).toMatch(/playHtmlVoice/);
    expect(source).toMatch(/new Audio\(\)/);
    expect(source).toMatch(/playsinline/);
    expect(source).toMatch(/playDecodedLastResort/);
    expect(source).toMatch(/decode-timeout/);
    expect(source).not.toMatch(/await ctx\.decodeAudioData/);
    expect(source).not.toMatch(/[—–]/);
  });
});

describe("verse playback fallback", () => {
  beforeEach(() => {
    resetVerseAudioForTests();
  });

  afterEach(() => {
    resetVerseAudioForTests();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("unlocks HTML audio during the tap even when Web Audio throws", async () => {
    const audioSession = installBrowserStubs();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Blob(["fake-mp3"], { type: "audio/mpeg" }), { status: 200 })),
    );

    toggleVerseAudio("2.47");

    expect(audioSession.type).toBe("playback");
    expect(players).toHaveLength(1);
    expect(players[0]?.playCalls).toBeGreaterThanOrEqual(1);
    expect(verseAudioSnapshot()).toEqual({ verseId: "2.47", status: "loading" });

    await flushPlayback();

    expect(players[0]?.src).toBe("blob:kshan-voice");
    expect(players[0]?.playCalls).toBeGreaterThanOrEqual(2);
    expect(verseAudioSnapshot()).toEqual({ verseId: "2.47", status: "playing" });
  });

  it("still starts the voice when AudioContext stays suspended", async () => {
    class SuspendedAudioContext extends BrokenAudioContext {
      state = "suspended";
      createBuffer() {
        return { duration: 0 };
      }
      createBufferSource() {
        return {
          buffer: null,
          connect() {},
          start() {},
        };
      }
    }

    installBrowserStubs({ audioContext: SuspendedAudioContext });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Blob(["fake-mp3"], { type: "audio/mpeg" }), { status: 200 })),
    );

    toggleVerseAudio("2.47");
    await flushPlayback();

    expect(players[0]?.playCalls).toBeGreaterThanOrEqual(2);
    expect(verseAudioSnapshot().status).toBe("playing");
  });
});
