/**
 * Temple bell and tanpura drone, synthesized in the browser.
 * No third-party samples are shipped. The tones are generated with the Web Audio API
 * so cached /api/pronounce files stay voice-only.
 */

export const START_BELL_SECONDS = 1.7;
export const END_BELL_SECONDS = 1.35;
export const VOICE_START_DELAY = 0.42;
export const DRONE_GAIN = 0.038;
export const START_BELL_GAIN = 0.16;
export const END_BELL_GAIN = 0.09;

export type Stoppable = {
  stop: (when?: number) => void;
};

function bellPartials(): Array<{ ratio: number; gain: number; decay: number }> {
  return [
    { ratio: 0.5, gain: 0.28, decay: 2.2 },
    { ratio: 1, gain: 1, decay: 1.7 },
    { ratio: 1.52, gain: 0.2, decay: 1.25 },
    { ratio: 2.01, gain: 0.42, decay: 1.05 },
    { ratio: 2.74, gain: 0.24, decay: 0.82 },
    { ratio: 3.76, gain: 0.12, decay: 0.58 },
    { ratio: 5.18, gain: 0.06, decay: 0.38 },
  ];
}

export function scheduleTempleBell(
  ctx: AudioContext,
  destination: AudioNode,
  when: number,
  options: { frequency: number; duration: number; peak: number },
): Stoppable[] {
  const started: Stoppable[] = [];
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, when);
  master.gain.exponentialRampToValueAtTime(options.peak, when + 0.012);
  master.gain.exponentialRampToValueAtTime(0.0001, when + options.duration);
  master.connect(destination);

  for (const partial of bellPartials()) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(options.frequency * partial.ratio, when);
    gain.gain.setValueAtTime(partial.gain, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(options.duration, partial.decay));
    osc.connect(gain);
    gain.connect(master);
    osc.start(when);
    osc.stop(when + options.duration + 0.05);
    started.push(osc);
  }

  const strike = ctx.createOscillator();
  const strikeGain = ctx.createGain();
  strike.type = "triangle";
  strike.frequency.setValueAtTime(options.frequency * 6.2, when);
  strikeGain.gain.setValueAtTime(0.08, when);
  strikeGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.08);
  strike.connect(strikeGain);
  strikeGain.connect(master);
  strike.start(when);
  strike.stop(when + 0.1);
  started.push(strike);
  return started;
}

export type TanpuraHandle = {
  nodes: Stoppable[];
  gain: GainNode;
  fadeIn: (when: number, seconds?: number) => void;
  fadeOut: (when: number, seconds?: number) => void;
  stop: (when?: number) => void;
};

export function startTanpura(ctx: AudioContext, destination: AudioNode, when: number): TanpuraHandle {
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, when);
  master.connect(destination);

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(1400, when);
  filter.Q.setValueAtTime(0.7, when);
  filter.connect(master);

  const strings = [
    { freq: 146.83, gain: 0.55, detune: -4 },
    { freq: 220.0, gain: 0.42, detune: 3 },
    { freq: 293.66, gain: 0.5, detune: -2 },
    { freq: 146.83, gain: 0.22, detune: 7 },
  ];

  const nodes: Stoppable[] = [];
  for (const string of strings) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(string.freq, when);
    osc.detune.setValueAtTime(string.detune, when);
    gain.gain.setValueAtTime(string.gain, when);
    osc.connect(gain);
    gain.connect(filter);
    osc.start(when);
    nodes.push(osc);

    const buzz = ctx.createOscillator();
    const buzzGain = ctx.createGain();
    buzz.type = "sine";
    buzz.frequency.setValueAtTime(5.4 + string.detune * 0.05, when);
    buzzGain.gain.setValueAtTime(0.012, when);
    buzz.connect(buzzGain);
    buzzGain.connect(gain.gain);
    buzz.start(when);
    nodes.push(buzz);
  }

  return {
    nodes,
    gain: master,
    fadeIn(at, seconds = 1.1) {
      master.gain.cancelScheduledValues(at);
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), at);
      master.gain.exponentialRampToValueAtTime(DRONE_GAIN, at + seconds);
    },
    fadeOut(at, seconds = 0.9) {
      master.gain.cancelScheduledValues(at);
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), at);
      master.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    },
    stop(at = ctx.currentTime) {
      try {
        master.gain.cancelScheduledValues(at);
        master.gain.setValueAtTime(0.0001, at);
      } catch {
        /* the context may already be closed */
      }
      for (const node of nodes) {
        try {
          node.stop(at);
        } catch {
          /* already stopped */
        }
      }
    },
  };
}
