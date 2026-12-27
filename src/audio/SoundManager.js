/**
 * Zero-dependency Web Audio API engine (Phase 5 Audio Overhaul):
 * - Clean master DynamicsCompressorNode -> GainNode (zero clipping!)
 * - Fast-chill Tetris × Megabonk 16-bar pixel chiptune BGM (A minor, 142/154 BPM)
 * - Juicy 3-layer tomato splash SFX (wet pulp burst, squish bloop, drip micro-pops)
 * - Distance-attenuated ambient sidewalk NPC splashes
 * - Iconic DIO / "Za Warudo" time-stop Slow-Mo SFX (bass drop, WaveShaper grit,
 *   clockwork wind-down ticks, 48 Hz freeze hum, TICK-TOCK, reverse time-resume snap!)
 * - Spam-safe, pause-safe, zero overlapping timers or leaked oscillators!
 */

// 16-bar (128 eighth-note steps) catchy, chill Tetris × Megabonk A-minor melody!
// 0 = crisp breathing rest so the groove feels bouncy and never fatiguing.
const HZ = {
  0: 0,
  E4: 329.63, F4: 349.23, G4: 392.0, Gs4: 415.3, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0,
  A2: 110.0, B2: 123.47, C3: 130.81, D3: 146.83, E2: 82.41, E3: 164.81,
  F2: 87.31, F3: 174.61, G2: 98.0, G3: 196.0, A3: 220.0, Gs2: 103.83,
  D2: 73.42, C2: 65.41,
};

// 16 bars × 8 eighth-notes = 128 steps
const LEAD_MELODY = [
  // Bars 1–2 (Tetris bounce motif)
  HZ.E5, 0, HZ.B4, HZ.C5, HZ.D5, 0, HZ.C5, HZ.B4,
  HZ.A4, 0, HZ.A4, HZ.C5, HZ.E5, 0, HZ.D5, HZ.C5,
  // Bars 3–4 (Chill descent + breathe)
  HZ.B4, 0, HZ.C5, HZ.D5, HZ.E5, 0, 0, HZ.C5,
  HZ.A4, 0, HZ.A4, 0, 0, HZ.G4, HZ.A4, 0,
  // Bars 5–6 (Megabonk groovy lift)
  HZ.D5, 0, HZ.F5, HZ.A5, 0, HZ.G5, HZ.F5, HZ.E5,
  HZ.C5, 0, HZ.E5, 0, HZ.D5, 0, HZ.C5, HZ.B4,
  // Bars 7–8 (Turnaround cadence)
  HZ.B4, 0, HZ.C5, HZ.D5, HZ.E5, 0, HZ.C5, 0,
  HZ.A4, 0, HZ.A4, 0, HZ.E4, 0, 0, 0,
  // Bars 9–10 (Chill airy variation)
  HZ.E5, 0, HZ.C5, 0, HZ.D5, 0, HZ.B4, 0,
  HZ.C5, 0, HZ.A4, 0, HZ.Gs4, 0, HZ.B4, 0,
  // Bars 11–12 (Playful staccato hop)
  HZ.E5, 0, HZ.C5, 0, HZ.D5, 0, HZ.B4, 0,
  HZ.C5, HZ.E5, HZ.A5, 0, HZ.Gs4, 0, 0, 0,
  // Bars 13–14 (Upbeat arpeggio bounce)
  HZ.A4, HZ.C5, HZ.E5, 0, HZ.D5, HZ.F5, HZ.A5, 0,
  HZ.G5, 0, HZ.E5, HZ.C5, HZ.D5, 0, HZ.B4, 0,
  // Bars 15–16 (Smooth loop resolve)
  HZ.C5, 0, HZ.D5, 0, HZ.E5, 0, HZ.B4, HZ.C5,
  HZ.A4, 0, HZ.E4, 0, HZ.A4, 0, 0, 0,
];

// Punchy root-fifth / octave walking triangle bassline (128 eighth notes)
const BASS_CHORDS = [
  // Am, Am, Dm, Dm, G, G, C, E7 (repeated across 16 bars with subtle bounce)
  [HZ.A2, HZ.E3], [HZ.A2, HZ.E3], [HZ.E2, HZ.B2], [HZ.A2, HZ.E3],
  [HZ.D2, HZ.A2], [HZ.C2, HZ.G2], [HZ.E2, HZ.B2], [HZ.A2, HZ.E3],
  [HZ.A2, HZ.E3], [HZ.Gs2, HZ.E3], [HZ.A2, HZ.E3], [HZ.E2, HZ.B2],
  [HZ.F2, HZ.C3], [HZ.G2, HZ.D3], [HZ.E2, HZ.B2], [HZ.A2, HZ.E3],
];

function makeDistortionCurve(amount = 18) {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((Math.PI + amount) * x) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

export class SoundManager {
  constructor() {
    this.ctx = null;
    this.compressor = null;
    this.masterGain = null;
    this.musicGain = null;
    this.musicFilter = null;
    this.sfxGain = null;
    this.timeStopGain = null;
    this._noiseBuffer = null;
    this._shaperCurve = makeDistortionCurve(22);

    this.unlocked = false;
    this.muted = false;
    this.paused = false;
    this._slowMoActive = false;
    this._highEnergy = false;

    this._musicRunning = false;
    this._schedulerId = null;
    this._stepIndex = 0;
    this._nextNoteTime = 0;
    this._cutsceneMusicRunning = false;
    this._cutsceneTimerId = null;
    this._cutsceneStep = 0;
    this._lastBlipAt = 0;
    this._lastSlideSoundAt = 0;
    this._lastAmbientSplatAt = 0;

    // Active DIO Time-Stop nodes/timers for airtight spam cancellation
    this._dioActive = false;
    this._dioNodes = [];
    this._dioHumOsc = null;
    this._dioHumGain = null;
    this._clockTimerId = null;
    this._windDownTimerIds = [];
    this._clockToggle = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Master DynamicsCompressorNode -> master GainNode -> destination (zero clipping!)
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 12;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;

      // BGM chain has its own warm low-pass filter (2600 Hz -> 220 Hz in DIO Slow-Mo!)
      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 2600;
      this.musicFilter.Q.value = 0.9;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.18; // Comfortable chill background level

      // SFX & Time-Stop bypass BGM low-pass so splats & DIO bass-drop stay razor-sharp!
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.95;

      this.timeStopGain = this.ctx.createGain();
      this.timeStopGain.gain.value = 1.0;

      this.musicGain.connect(this.musicFilter);
      this.musicFilter.connect(this.compressor);
      this.sfxGain.connect(this.compressor);
      this.timeStopGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this._buildNoiseBuffer();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
  }

  _buildNoiseBuffer() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.0;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noiseBuffer = buf;
  }

  isMuted() { return this.muted; }

  setMuted(mute) {
    this.muted = Boolean(mute);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.02);
    }
    if (this.muted) this._cancelDioAmbience();
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.paused) this._cancelDioAmbience();
    if (this.musicGain && this.ctx) {
      const target = this.paused ? 0.0 : (this._highEnergy ? 0.21 : 0.18);
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    }
  }

  /** Reactive dynamics for BGM tempo/filter AND safe DIO time-stop transitions. */
  setDynamics({ inSlowMo = false, highEnergy = false } = {}) {
    this._highEnergy = Boolean(highEnergy);
    this.updateSlowMo(inSlowMo);
    if (!this.ctx || !this.musicGain || this.paused) return;
    this.musicGain.gain.setTargetAtTime(this._highEnergy ? 0.21 : 0.18, this.ctx.currentTime, 0.08);
  }

  // ---- DIO ("ZA WARUDO") TIME-STOP SLOW-MO ENGINE ----

  _cancelDioNodes() {
    for (const id of this._windDownTimerIds) clearTimeout(id);
    this._windDownTimerIds.length = 0;
    for (const node of this._dioNodes) {
      try { node.stop(); } catch {}
      try { node.disconnect(); } catch {}
    }
    this._dioNodes.length = 0;
  }

  _cancelDioAmbience() {
    if (this._clockTimerId !== null) {
      clearInterval(this._clockTimerId);
      this._clockTimerId = null;
    }
    if (this._dioHumOsc) {
      try { this._dioHumOsc.stop(); } catch {}
      try { this._dioHumOsc.disconnect(); } catch {}
      this._dioHumOsc = null;
    }
    if (this._dioHumGain) {
      try { this._dioHumGain.disconnect(); } catch {}
      this._dioHumGain = null;
    }
  }

  _playClockTick(accent = true, volume = 0.26) {
    if (!this.ctx || !this.timeStopGain || this.muted || this.paused) return;
    const t = this.ctx.currentTime;
    this._noiseAt(t, 0.022, accent ? 3600 : 2800, 'highpass', volume, this.timeStopGain);
    this._toneAt(accent ? 1950 : 1420, 'triangle', t, 0.026, volume * 0.45, this.timeStopGain);
  }

  startSlowMo() {
    this.unlock();
    if (!this.ctx || !this.timeStopGain) return;
    // Spam safety: cancel any previous in-progress time-stop nodes cleanly
    this._cancelDioNodes();
    this._cancelDioAmbience();
    this._dioActive = true;
    this._slowMoActive = true;

    const now = this.ctx.currentTime;

    // Muffle BGM deep underwater (~220 Hz)
    if (this.musicFilter) {
      this.musicFilter.frequency.cancelScheduledValues(now);
      this.musicFilter.frequency.setTargetAtTime(220, now, 0.05);
    }

    if (!this.muted && !this.paused) {
      // Heavy iconic 0.42s time-warp bass drop: sub sine + detuned sawtooth ±18 cents
      // through resonant lowpass (Q=7, 2400 -> 140 Hz) + soft WaveShaper grit!
      const dropFilter = this.ctx.createBiquadFilter();
      dropFilter.type = 'lowpass';
      dropFilter.Q.value = 7.0;
      dropFilter.frequency.setValueAtTime(2400, now);
      dropFilter.frequency.exponentialRampToValueAtTime(140, now + 0.4);

      const shaper = this.ctx.createWaveShaper();
      shaper.curve = this._shaperCurve;
      shaper.oversample = '2x';

      const dropGain = this.ctx.createGain();
      dropGain.gain.setValueAtTime(0.001, now);
      dropGain.gain.linearRampToValueAtTime(0.46, now + 0.015);
      dropGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

      dropFilter.connect(shaper);
      shaper.connect(dropGain);
      dropGain.connect(this.timeStopGain);

      const sub = this.ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(240, now);
      sub.frequency.exponentialRampToValueAtTime(30, now + 0.42);
      const subGain = this.ctx.createGain();
      subGain.gain.setValueAtTime(0.55, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      sub.connect(subGain);
      subGain.connect(this.timeStopGain);
      sub.start(now);
      sub.stop(now + 0.46);
      this._dioNodes.push(sub);

      for (const det of [-18, 18]) {
        const saw = this.ctx.createOscillator();
        saw.type = 'sawtooth';
        saw.detune.value = det;
        saw.frequency.setValueAtTime(240, now);
        saw.frequency.exponentialRampToValueAtTime(30, now + 0.42);
        saw.connect(dropFilter);
        saw.start(now);
        saw.stop(now + 0.46);
        this._dioNodes.push(saw);
      }

      // Rapid clockwork wind-down tick burst (0ms, 45ms, 110ms, 210ms)
      [0, 45, 110, 210].forEach((ms, idx) => {
        const id = setTimeout(() => {
          if (this._dioActive) this._playClockTick(idx % 2 === 0, 0.24 - idx * 0.03);
        }, ms);
        this._windDownTimerIds.push(id);
      });

      // Eerie deep sub-bass freeze hum (~48 Hz) fading in smoothly
      const hum = this.ctx.createOscillator();
      hum.type = 'sine';
      hum.frequency.setValueAtTime(48, now);
      const humGain = this.ctx.createGain();
      humGain.gain.setValueAtTime(0.0001, now);
      humGain.gain.linearRampToValueAtTime(0.16, now + 0.22);
      hum.connect(humGain);
      humGain.connect(this.timeStopGain);
      hum.start(now);
      this._dioHumOsc = hum;
      this._dioHumGain = humGain;

      // Crisp heavy rhythmic TICK... TOCK... every 0.55s while frozen!
      this._clockToggle = false;
      this._clockTimerId = setInterval(() => {
        if (!this._dioActive || this.paused) return;
        this._clockToggle = !this._clockToggle;
        this._playClockTick(this._clockToggle, 0.22);
      }, 550);
    }
  }

  updateSlowMo(inSlowMo) {
    if (inSlowMo && !this._dioActive) this.startSlowMo();
    else if (!inSlowMo && this._dioActive) this.endSlowMo();
  }

  endSlowMo() {
    this._dioActive = false;
    this._slowMoActive = false;
    this._cancelDioNodes();
    this._cancelDioAmbience();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    // Snap Tetris × Megabonk BGM right back to full brightness!
    if (this.musicFilter) {
      this.musicFilter.frequency.cancelScheduledValues(now);
      this.musicFilter.frequency.setTargetAtTime(2600, now, 0.045);
    }

    if (!this.muted && !this.paused && this.timeStopGain) {
      // Punchy 0.18s reverse-style upward time-snap swoosh + sharp metallic tick!
      const snapFilter = this.ctx.createBiquadFilter();
      snapFilter.type = 'bandpass';
      snapFilter.Q.value = 3.2;
      snapFilter.frequency.setValueAtTime(160, now);
      snapFilter.frequency.exponentialRampToValueAtTime(2200, now + 0.17);

      const saw = this.ctx.createOscillator();
      saw.type = 'sawtooth';
      saw.frequency.setValueAtTime(55, now);
      saw.frequency.exponentialRampToValueAtTime(620, now + 0.17);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.02, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.13);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

      saw.connect(snapFilter);
      snapFilter.connect(g);
      g.connect(this.timeStopGain);
      saw.start(now);
      saw.stop(now + 0.2);
      this._dioNodes.push(saw);

      this._noiseAt(now, 0.16, 1400, 'bandpass', 0.2, this.timeStopGain);
      const id = setTimeout(() => this._playClockTick(true, 0.3), 165);
      this._windDownTimerIds.push(id);
    }
  }

  // ---- TETRIS × MEGABONK FAST-CHILL PIXEL BGM ----

  startMusic() {
    this.unlock();
    this.stopCutsceneMusic(); // Strictly prevent overlapping music-box + chiptune BGM!
    if (!this.ctx || this._musicRunning) return;
    this._musicRunning = true;
    this._stepIndex = 0;
    this._nextNoteTime = this.ctx.currentTime + 0.05;
    this._tickScheduler();
  }

  stopMusic() {
    this._musicRunning = false;
    this.stopCutsceneMusic();
    this._cancelDioNodes();
    this._cancelDioAmbience();
    if (this._schedulerId !== null) {
      clearTimeout(this._schedulerId);
      this._schedulerId = null;
    }
  }

  // ---- STARDEW-STYLE CUTSCENE MUSIC-BOX & DIALOGUE SFX ----

  startCutsceneMusic() {
    this.unlock();
    this.stopMusic();
    if (!this.ctx || this._cutsceneMusicRunning) return;
    this._cutsceneMusicRunning = true;
    this._cutsceneStep = 0;

    // Tender A-minor plucked harp / music-box notes (~74 BPM)
    const notes = [
      HZ.A4, HZ.E5, HZ.C5, HZ.E5, HZ.B4, HZ.E5, HZ.C5, HZ.B4,
      HZ.A4, HZ.E4, HZ.C5, HZ.A4, HZ.G4, HZ.D5, HZ.B4, HZ.G4,
      HZ.F4, HZ.C5, HZ.A4, HZ.C5, HZ.E4, HZ.B4, HZ.Gs4, HZ.E4,
      HZ.A4, HZ.C5, HZ.E5, 0, HZ.A4, 0, 0, 0,
    ];
    const stepMs = 405; // ~74 BPM gentle 8th-note lullaby

    const tick = () => {
      if (!this._cutsceneMusicRunning || !this.ctx) return;
      if (!this.muted && !this.paused) {
        const freq = notes[this._cutsceneStep % notes.length];
        if (freq > 0) {
          const t = this.ctx.currentTime + 0.01;
          // Warm music-box bell: pure sine + gentle octave triangle ping
          this._toneAt(freq, 'sine', t, 0.95, 0.14, this.sfxGain);
          this._toneAt(freq * 2, 'triangle', t, 0.42, 0.045, this.sfxGain);
        }
        // Soft low harp root every 4 notes
        if (this._cutsceneStep % 4 === 0 && freq > 0) {
          const t = this.ctx.currentTime + 0.01;
          this._toneAt(freq * 0.25, 'triangle', t, 1.35, 0.09, this.sfxGain);
        }
      }
      this._cutsceneStep++;
      this._cutsceneTimerId = setTimeout(tick, stepMs);
    };
    tick();
  }

  stopCutsceneMusic() {
    this._cutsceneMusicRunning = false;
    if (this._cutsceneTimerId !== null) {
      clearTimeout(this._cutsceneTimerId);
      this._cutsceneTimerId = null;
    }
  }

  playDialogueBlip(speaker = 'YOU') {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this._lastBlipAt < 0.045) return;
    this._lastBlipAt = now;
    const isAbuelo = speaker === 'ABUELO';
    const base = isAbuelo ? 210 : 330;
    const jitter = (Math.random() - 0.5) * (isAbuelo ? 28 : 40);
    this._toneAt(base + jitter, 'triangle', now, 0.045, isAbuelo ? 0.1 : 0.085, this.sfxGain);
  }

  playWindowRumble() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // Muffled low shutter rumble
    this._noiseAt(t, 0.72, 220, 'lowpass', 0.28, this.sfxGain, 2.0);
    this._sweepTone(76, 48, 'sine', 0.65, 0.22);
    // Soft distant siren hum
    this._sweepTone(420, 560, 'sine', 0.55, 0.055, 0.12);
    this._sweepTone(560, 410, 'sine', 0.55, 0.045, 0.68);
  }

  playBandanaChime() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // Warm ascending 3-note cozy RPG heirloom chime
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const start = t + i * 0.11;
      this._toneAt(f, 'triangle', start, 0.68, 0.16, this.sfxGain);
      this._toneAt(f * 2, 'sine', start, 0.35, 0.055, this.sfxGain);
    });
  }

  playDistantBusHorn() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // Punchy muffled brass-synth bus horn blast (minor-third double honk!)
    for (const startOff of [0, 0.28]) {
      const s = t + startOff;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 680;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, s);
      g.gain.linearRampToValueAtTime(0.24, s + 0.03);
      g.gain.setValueAtTime(0.22, s + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.26);
      filt.connect(g);
      g.connect(this.sfxGain);
      for (const f of [196.0, 233.08]) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, s);
        osc.connect(filt);
        osc.start(s);
        osc.stop(s + 0.28);
      }
    }
  }

  _tickScheduler() {
    if (!this._musicRunning || !this.ctx) return;

    const lookahead = 0.14;
    if (!this.paused) {
      const bpm = this._highEnergy ? 154 : 142;
      const baseStepDur = (60 / bpm) / 2; // 8th-note groove
      const stepDur = this._slowMoActive ? baseStepDur * 2.0 : baseStepDur; // Half-time slowed!

      if (this._nextNoteTime < this.ctx.currentTime - 0.15) {
        this._nextNoteTime = this.ctx.currentTime + 0.02;
      }

      while (this._nextNoteTime < this.ctx.currentTime + lookahead) {
        this._scheduleBeatStep(this._stepIndex, this._nextNoteTime, stepDur);
        this._nextNoteTime += stepDur;
        this._stepIndex = (this._stepIndex + 1) % LEAD_MELODY.length;
      }
    } else {
      this._nextNoteTime = this.ctx.currentTime + 0.05;
    }

    this._schedulerId = setTimeout(() => this._tickScheduler(), 32);
  }

  _scheduleBeatStep(step, t, dur) {
    const pitchScale = this._slowMoActive ? 0.75 : 1.0; // Deeper pitch drop during frozen time!
    const localStep = step % 8;
    const bar = Math.floor(step / 8);

    // Channel 1 — Warm Pixel Lead (blended square + soft triangle)
    const leadFreq = LEAD_MELODY[step];
    if (leadFreq > 0) {
      const f = leadFreq * pitchScale;
      this._toneAt(f, 'square', t, dur * 0.52, 0.12, this.musicGain);
      this._toneAt(f, 'triangle', t, dur * 0.62, 0.14, this.musicGain);
    }

    // Channel 2 — Bouncy Arcade Bass (root-fifth / octave walking eighth notes)
    const pair = BASS_CHORDS[bar % BASS_CHORDS.length];
    const bassFreq = (localStep % 2 === 0 ? pair[0] : pair[1]) * pitchScale;
    this._toneAt(bassFreq, 'triangle', t, dur * 0.8, 0.36, this.musicGain);

    // Channel 3 — Light Chill Retro Drums
    // Warm short sine pitch-drop kick on 0 & 4
    if (localStep === 0 || localStep === 4) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(this._slowMoActive ? 95 : 132, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.09);
      g.gain.setValueAtTime(0.42, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.11);
    }

    // Light snappy retro snare on 2 & 6
    if (localStep === 2 || localStep === 6) {
      this._noiseAt(t, 0.055, this._slowMoActive ? 900 : 2100, 'bandpass', 0.15, this.musicGain);
    }

    // Crisp soft high-pass noise hi-hats on off-beats
    if (localStep % 2 === 1) {
      this._noiseAt(t, 0.025, 6800, 'highpass', 0.065, this.musicGain);
    }
  }

  // ---- CORE PRIMITIVES ----

  _toneAt(freq, type, startTime, duration, volume, dest = this.sfxGain) {
    if (!this.ctx || !dest) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), startTime);
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(volume, startTime + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(g);
    g.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  _sweepTone(fStart, fEnd, type, duration, volume, delay = 0, dest = this.sfxGain) {
    if (!this.ctx || !dest) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, fStart), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t + duration);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  _noiseAt(startTime, duration, filterFreq, filterType, volume, dest = this.sfxGain, Q = 1.0) {
    if (!this.ctx || !this._noiseBuffer || !dest) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = Q;
    filter.frequency.setValueAtTime(filterFreq, startTime);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, startTime);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(startTime, Math.random() * 0.4, duration + 0.02);
  }

  // ---- JUICY 3-LAYER TOMATO SPLASH & ARCADE SFX ----

  /**
   * Juicy layered tomato splash:
   * 1) Wet Pulp Burst (resonant bandpass Q=3.5 sweeping 1900 -> 280 Hz)
   * 2) Squish Pop (fast pitch-dropping sine/triangle bloop 440 -> 85 Hz)
   * 3) 2–3 tiny randomized high-Q drip/splatter micro-pops (700–1400 Hz, 20–55ms offset)
   */
  playSplat(intensity = 1.0, isAmbient = false, distAtten = 1.0) {
    if (!this.ctx || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    // Light throttle for ambient civilian splashes so the street sounds lively, never muddy
    if (isAmbient) {
      if (now - this._lastAmbientSplatAt < 0.085) return;
      this._lastAmbientSplatAt = now;
    }

    const power = intensity > 2.2 ? Math.min(2.2, intensity / 3.0) : Math.max(0.35, Math.min(2.2, intensity));
    const vol = (isAmbient ? 0.25 : 1.0) * Math.max(0.08, Math.min(1.0, distAtten));
    if (vol < 0.05) return;

    // Layer 1: Wet Pulp Burst (bandpass Q=3.5 sweeping downward 1900 -> 280 Hz)
    const burstDur = isAmbient ? 0.095 : Math.min(0.18, 0.09 + power * 0.045);
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3.5;
    bp.frequency.setValueAtTime(1900, now);
    bp.frequency.exponentialRampToValueAtTime(280, now + burstDur);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.34 * vol * Math.min(1.3, power), now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + burstDur);
    src.connect(bp);
    bp.connect(bg);
    bg.connect(this.sfxGain);
    src.start(now, Math.random() * 0.4, burstDur + 0.02);

    // Layer 2: Juicy Squish Pop (440 -> 85 Hz bloop)
    this._sweepTone(440, 85, isAmbient ? 'sine' : 'triangle', 0.075, 0.26 * vol);

    // Layer 3: 2–3 tiny randomized high-Q droplet micro-pops (700–1400 Hz, 20–55ms offset)
    const pips = isAmbient ? 2 : 3;
    for (let i = 0; i < pips; i++) {
      const delay = 0.02 + Math.random() * 0.035 + i * 0.014;
      const f = 700 + Math.random() * 700;
      this._noiseAt(now + delay, 0.032, f, 'bandpass', 0.14 * vol, this.sfxGain, 8.0);
      this._sweepTone(f * 1.1, f * 0.55, 'sine', 0.032, 0.09 * vol, delay);
    }

    // Mega-splat sub-thump for TOMATO DUNK!!, Domino Carts, & Chili Blasts
    if (!isAmbient && power >= 1.6) {
      this._sweepTone(125, 28, 'sawtooth', 0.32, 0.34);
      this._sweepTone(95, 24, 'sine', 0.36, 0.4);
    }
  }

  playThrow(isHard = false, isChili = false) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._noiseAt(t, 0.14, isChili ? 1400 : isHard ? 1100 : 1800, 'bandpass', 0.24);
    this._sweepTone(isHard || isChili ? 280 : 420, isChili ? 90 : 140, 'triangle', 0.12, isHard || isChili ? 0.26 : 0.16);
  }

  playCatch(isCrit = false) {
    if (!this.ctx || this.muted) return;
    this._sweepTone(520, 920, 'square', 0.08, 0.16);
    if (isCrit) {
      const t = this.ctx.currentTime;
      this._toneAt(880, 'triangle', t + 0.03, 0.12, 0.2);
      this._toneAt(1174.66, 'triangle', t + 0.08, 0.16, 0.22);
      this._toneAt(1760, 'sine', t + 0.14, 0.2, 0.2);
    }
  }

  playChomp(isChili = false) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      this._noiseAt(t + i * 0.065, 0.048, 1600 + i * 350, 'bandpass', 0.26);
      this._sweepTone(260 - i * 30, 120, 'square', 0.04, 0.1, i * 0.065);
    }
    this._sweepTone(isChili ? 240 : 180, isChili ? 1280 : 920, 'sawtooth', 0.42, 0.24, 0.2);
    if (isChili) {
      this._sweepTone(360, 1760, 'square', 0.45, 0.16, 0.22);
    }
  }

  playSlide(onRed = false) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this._lastSlideSoundAt < 0.25) return;
    this._lastSlideSoundAt = now;
    this._noiseAt(now, 0.28, onRed ? 2400 : 1100, 'bandpass', onRed ? 0.18 : 0.14);
    if (onRed) this._sweepTone(460, 880, 'sine', 0.18, 0.09);
  }

  playJump(isDouble = false, isAwning = false) {
    if (!this.ctx || this.muted) return;
    if (isAwning) {
      this._sweepTone(190, 680, 'sine', 0.22, 0.26);
      this._sweepTone(300, 920, 'triangle', 0.16, 0.14, 0.04);
    } else if (isDouble) {
      this._sweepTone(360, 760, 'triangle', 0.12, 0.18);
    } else {
      this._sweepTone(220, 460, 'triangle', 0.09, 0.15);
    }
  }

  playThugEliminate(rankIndex = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._sweepTone(170, 55, 'sawtooth', 0.14, 0.24);
    const base = 523.25 * Math.pow(1.09, Math.min(8, rankIndex));
    this._toneAt(base, 'square', t + 0.03, 0.09, 0.12);
    this._toneAt(base * 1.25, 'triangle', t + 0.09, 0.14, 0.14);
  }

  playMayorHit() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._sweepTone(210, 68, 'sawtooth', 0.14, 0.26);
    this._toneAt(660, 'triangle', t + 0.02, 0.11, 0.16);
  }

  playSoapBomb() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._noiseAt(t, 0.24, 3400, 'bandpass', 0.28);
    this._sweepTone(880, 120, 'sine', 0.2, 0.24);
  }

  playDamage() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this._noiseAt(t, 0.12, 650, 'lowpass', 0.28);
    this._sweepTone(140, 46, 'sawtooth', 0.16, 0.26);
  }

  playStageTransition() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [329.63, 440, 554.37, 659.25].forEach((f, i) => {
      this._toneAt(f, 'sawtooth', t + i * 0.09, 0.28, 0.14);
    });
  }

  playVictory() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.1, 0.2, 0.3, 0.45, 0.56];
    notes.forEach((f, i) => {
      this._toneAt(f, 'square', t + times[i], i === notes.length - 1 ? 0.45 : 0.14, 0.14);
    });
  }

  playDefeat() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [392.0, 349.23, 311.13, 261.63].forEach((f, i) => {
      this._toneAt(f, 'sawtooth', t + i * 0.14, 0.24, 0.14);
    });
  }

  dispose() {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
