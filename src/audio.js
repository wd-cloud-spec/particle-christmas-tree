const BPM = 72;
const STEP_DURATION = 60 / BPM / 2;

const CHORDS = [
  [130.81, 164.81, 196.0, 246.94], // Cmaj7
  [110.0, 130.81, 164.81, 196.0], // Am7
  [87.31, 110.0, 130.81, 164.81], // Fmaj7
  [98.0, 123.47, 146.83, 196.0], // G
];

const BELL_NOTES = [
  523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0,
];

export class ChristmasAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.input = null;
    this.scheduler = null;
    this.nextStepTime = 0;
    this.step = 0;
    this.playing = false;
    this.voices = new Set();
    this.tick = this.tick.bind(this);
  }

  async toggle() {
    if (this.playing) {
      this.stop();
      return false;
    }

    await this.start();
    return true;
  }

  async start() {
    if (!this.ctx) this.build();

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
    this.master.gain.exponentialRampToValueAtTime(0.18, now + 1.2);

    this.step = 0;
    this.nextStepTime = now + 0.2;
    this.playing = true;

    if (this.scheduler) clearInterval(this.scheduler);
    this.scheduler = setInterval(this.tick, 25);
  }

  stop() {
    this.playing = false;

    if (this.scheduler) {
      clearInterval(this.scheduler);
      this.scheduler = null;
    }

    if (!this.ctx || !this.master) return;

    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
    this.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);

    for (const voice of this.voices) {
      try {
        voice.stop(now + 0.05);
      } catch {
        // Already stopped.
      }
    }

    setTimeout(() => {
      if (!this.playing && this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }, 900);
  }

  build() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error('Web Audio is not available');

    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.0001;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -20;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.3;

    this.master.connect(compressor);
    compressor.connect(ctx.destination);

    this.input = ctx.createGain();
    this.input.gain.value = 1;

    const dry = ctx.createGain();
    dry.gain.value = 0.78;

    const convolver = ctx.createConvolver();
    convolver.buffer = this.createImpulse(2.5, 2.8);

    const wet = ctx.createGain();
    wet.gain.value = 0.34;

    this.input.connect(dry);
    dry.connect(this.master);
    this.input.connect(convolver);
    convolver.connect(wet);
    wet.connect(this.master);
  }

  createImpulse(seconds, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const buffer = this.ctx.createBuffer(2, length, rate);

    for (let channel = 0; channel < 2; channel += 1) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        const t = i / length;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
      }
    }

    return buffer;
  }

  tick() {
    if (!this.ctx || !this.playing) return;
    const lookahead = 0.12;

    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      this.scheduleStep(this.step, this.nextStepTime);
      this.nextStepTime += STEP_DURATION;
      this.step += 1;
    }
  }

  scheduleStep(step, time) {
    const barStep = step % 8;
    const chord = CHORDS[Math.floor(step / 8) % CHORDS.length];

    if (barStep === 0) {
      this.schedulePad(chord, time);
    }

    if (Math.random() < 0.7) {
      const note = BELL_NOTES[Math.floor(Math.random() * BELL_NOTES.length)];
      const peak = 0.035 + Math.random() * 0.035;
      this.scheduleBell(note, time, peak, Math.random() * 1.2 - 0.6);
    }

    if (Math.random() < 0.1) {
      const note = BELL_NOTES[Math.floor(Math.random() * BELL_NOTES.length)] * 2;
      this.scheduleBell(note, time, 0.014, Math.random() * 1.4 - 0.7);
    }
  }

  scheduleBell(frequency, time, peak, pan) {
    const ctx = this.ctx;
    if (!ctx) return;

    const start = Math.max(time, ctx.currentTime);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 2.1);

    let destination = gain;
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      gain.connect(panner);
      panner.connect(this.input);
      destination = panner;
    } else {
      gain.connect(this.input);
    }

    const partials = [
      { ratio: 1, level: 1, type: 'sine' },
      { ratio: 2.01, level: 0.26, type: 'sine' },
      { ratio: 3.98, level: 0.08, type: 'sine' },
    ];

    let last = null;
    for (const partial of partials) {
      const osc = ctx.createOscillator();
      osc.type = partial.type;
      osc.frequency.value = frequency * partial.ratio;

      const level = ctx.createGain();
      level.gain.value = partial.level;
      osc.connect(level);
      level.connect(gain);

      osc.start(start);
      osc.stop(start + 2.2);
      this.voices.add(osc);

      osc.onended = () => {
        this.voices.delete(osc);
        level.disconnect();
        if (last === osc) {
          gain.disconnect();
          if (destination !== gain) destination.disconnect();
        }
      };
      last = osc;
    }
  }

  schedulePad(frequencies, time) {
    const ctx = this.ctx;
    if (!ctx) return;

    const duration = STEP_DURATION * 8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.017, time + 1.4);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration + 2.4);
    gain.connect(this.input);

    let last = null;
    for (const frequency of frequencies) {
      for (const detune of [-4, 4]) {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = frequency;
        osc.detune.value = detune;

        const level = ctx.createGain();
        level.gain.value = 0.42;
        osc.connect(level);
        level.connect(gain);

        osc.start(time);
        osc.stop(time + duration + 2.5);
        this.voices.add(osc);

        osc.onended = () => {
          this.voices.delete(osc);
          level.disconnect();
          if (last === osc) gain.disconnect();
        };
        last = osc;
      }
    }
  }
}
