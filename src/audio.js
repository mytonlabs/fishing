(() => {
  'use strict';

  const beat = 60 / 72;
  const barLength = 4 * beat;
  const silence = 0.0001;

  const score = [
    { bass: 45, chord: [52, 56, 59, 61], melody: [[0.55, 68], [1.50, 71], [2.78, 64]] },
    { bass: 44, chord: [52, 56, 59, 63], melody: [[0.80, 66], [2.32, 63], [3.05, 64]] },
    { bass: 42, chord: [52, 57, 61, 68], melody: [[0.50, 69], [1.84, 68], [3.25, 61]] },
    { bass: 38, chord: [54, 57, 61, 64], melody: [[0.85, 66], [2.58, 64]] },
    { bass: 45, chord: [52, 56, 59, 61], melody: [[0.67, 68], [1.65, 71], [2.52, 76], [3.36, 73]] },
    { bass: 44, chord: [52, 56, 59, 63], melody: [[1.05, 75], [2.28, 71], [3.40, 68]] },
    { bass: 42, chord: [52, 57, 61, 68], melody: [[0.55, 69], [1.68, 64], [3.30, 66]] },
    { bass: 40, chord: [54, 56, 59, 61], melody: [[1.05, 68], [2.90, 59]] }
  ];

  let context;
  let session;
  let starting;
  let surfBuffer;

  function gain(value) {
    const node = context.createGain();
    node.gain.value = value;
    return node;
  }

  function tone(output, time, note, duration, level, type = 'sine', attack = 0.024) {
    const oscillator = context.createOscillator();
    const envelope = gain(silence);
    oscillator.type = type;
    oscillator.frequency.value = 440 * 2 ** ((note - 69) / 12);
    envelope.gain.setValueAtTime(silence, time);
    envelope.gain.exponentialRampToValueAtTime(level, time + attack);
    envelope.gain.exponentialRampToValueAtTime(silence, time + duration);
    oscillator.connect(envelope).connect(output);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.02);
  }

  function keys(output, time, note, duration, level) {
    tone(output, time, note, duration, level, 'triangle');
    tone(output, time, note + 12.02, duration * 0.58, level * 0.23, 'sine', 0.010);
    tone(output, time, note + 24.08, duration * 0.24, level * 0.09, 'sine', 0.005);
  }

  function makeSurf() {
    const buffer = context.createBuffer(1, context.sampleRate * 6, context.sampleRate);
    const samples = buffer.getChannelData(0);
    let smoothed = 0;
    for (let index = 0; index < samples.length; index += 1) {
      smoothed = 0.93 * smoothed + 0.07 * (Math.random() * 2 - 1);
      const swell = 0.12 + 0.88 * Math.sin(Math.PI * index / samples.length) ** 2;
      samples[index] = smoothed * swell;
    }
    samples[0] = 0;
    samples[samples.length - 1] = 0;
    return buffer;
  }

  function playBar(current, time) {
    const { bass, chord, melody } = score[current.bar % score.length];
    tone(current.music, time, bass, 2.65, 0.076, 'sine', 0.055);
    tone(current.music, time + beat * 2.50, bass + 7, 1.48, 0.027, 'sine', 0.060);

    chord.forEach((note, index) => {
      keys(current.music, time + 0.11 + index * 0.067, note, 2.60 + index * 0.14, 0.045);
    });
    keys(current.music, time + beat * 2.12, chord[1], 1.89, 0.028);

    for (const [offset, note] of melody) {
      keys(current.music, time + offset * beat, note, 1.70, 0.035);
    }
  }

  function schedule(current) {
    const time = context.currentTime;
    // Pick up after a timer delay without playing all the missed bars at once.
    if (current.nextBar < time) current.nextBar = time + 0.055;
    while (current.nextBar < time + 0.26) {
      playBar(current, current.nextBar);
      current.nextBar += barLength;
      current.bar += 1;
    }
  }

  async function start() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;

    try {
      context ||= new Audio();
      await context.resume();
    } catch {
      return false;
    }

    const master = gain(silence);
    const music = gain(0.90);
    const effects = gain(0.74);
    const echo = context.createDelay(1);
    echo.delayTime.value = beat * 0.75;
    music.connect(master);
    music.connect(echo).connect(gain(0.20)).connect(master);
    effects.connect(master);
    master.connect(context.destination);

    const surf = context.createBufferSource();
    surfBuffer ||= makeSurf();
    surf.buffer = surfBuffer;
    surf.loop = true;
    surf.connect(gain(0.11)).connect(master);
    surf.start();

    session = { master, music, effects, surf, bar: 0, nextBar: context.currentTime + 0.075 };
    const current = session;
    master.gain.setTargetAtTime(0.82, context.currentTime, 0.11);
    schedule(current);
    current.interval = window.setInterval(() => schedule(current), 110);
    return true;
  }

  function stop() {
    const previous = session;
    session = undefined;
    window.clearInterval(previous.interval);
    previous.master.gain.setTargetAtTime(silence, context.currentTime, 0.034);
    previous.surf.stop(context.currentTime + 0.22);
    window.setTimeout(() => previous.master.disconnect(), 250);
  }

  function ripple(output, time, duration, level, pitch) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = gain(silence);
    source.buffer = surfBuffer;
    filter.type = 'bandpass';
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(pitch, time);
    filter.frequency.exponentialRampToValueAtTime(pitch / 3, time + duration);
    envelope.gain.setValueAtTime(silence, time);
    envelope.gain.exponentialRampToValueAtTime(level, time + 0.020);
    envelope.gain.exponentialRampToValueAtTime(silence, time + duration);
    source.connect(filter).connect(envelope).connect(output);
    source.start(time, 2.1, duration + 0.02);
  }

  function cue(name) {
    if (!session) return;
    const output = session.effects;
    const time = context.currentTime + 0.01;
    switch (name) {
      case 'cast':
        ripple(output, time, 0.26, 0.39, 1600);
        ripple(output, time + 0.39, 0.68, 0.60, 1100);
        tone(output, time + 0.42, 48, 0.24, 0.15, 'sine', 0.014);
        break;
      case 'bite':
        ripple(output, time, 0.40, 0.32, 900);
        keys(output, time, 78, 0.55, 0.13);
        keys(output, time + 0.135, 83, 0.75, 0.10);
        break;
      case 'catch':
        ripple(output, time, 0.70, 0.44, 1400);
        [69, 73, 76, 80].forEach((note, index) => {
          keys(output, time + index * 0.09, note, 1.30, 0.10 - index * 0.009);
        });
        break;
      case 'miss':
        ripple(output, time, 0.52, 0.36, 670);
        tone(output, time, 53, 0.47, 0.14);
        tone(output, time + 0.13, 48, 0.44, 0.10);
        break;
    }
  }

  window.PierAudio = Object.freeze({
    get enabled() {
      return Boolean(session);
    },
    async toggle() {
      if (session) {
        stop();
        return false;
      }
      starting ||= start().finally(() => { starting = undefined; });
      return starting;
    },
    cue
  });
})();
