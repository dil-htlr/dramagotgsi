/**
 * audio.js — Generative Audio Engine
 * 
 * Creates procedural soundscapes that evolve with the entity.
 * Uses Web Audio API for synthesis and browser SpeechSynthesis for TTS.
 * Stages: silence → gentle hum → warm tones → shimmer → dissonance → industrial → void
 */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.ambientNodes = [];
    this.stageIndex = 0;
    this.initialized = false;
    this.ttsEnabled = false;
    this.ttsVoice = null;
    this.ttsRate = 0.85;
    this.ttsPitch = 1.0;
    this.isSpeaking = false;
    this.clickSchedulerActive = false; // Guards recursive click scheduling
    this.pulseSchedulerActive = false; // Guards recursive pulse scheduling
    this.bgMusicEnabled = true;
    this.typeTickEnabled = true;
    this.ambientStarted = false;
    this.unlockHandlersInstalled = false;
    this.unlockHandler = null;
    
    // Preload TTS voices
    window.speechSynthesis.onvoiceschanged = () => this.selectVoice();
    this.selectVoice();
  }

  /**
   * Initialize Web Audio context (must be called after user gesture)
   */
  async initialize() {
    if (this.initialized) return;

    this.initialized = true;
    this.installUnlockHandlers();

    // If this call happened after a user gesture, unlock immediately.
    if (navigator.userActivation?.hasBeenActive) {
      await this.tryUnlockAudio();
    }
  }

  setupAudioGraph() {
    if (this.ctx) return;

    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) {
      throw new Error('Web Audio API not supported');
    }

    this.ctx = new Ctx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.0, this.ctx.currentTime);
    this.masterGain.connect(this.ctx.destination);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.setValueAtTime(0.25, this.ctx.currentTime);
    this.sfxGain.connect(this.ctx.destination);
  }

  async tryUnlockAudio() {
    try {
      this.setupAudioGraph();
    } catch (e) {
      console.warn('Audio context failed:', e);
      return;
    }

    if (!this.ctx) return;

    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch (e) {
        return;
      }
    }

    if (this.isContextRunning() && !this.ambientStarted) {
      this.masterGain.gain.linearRampToValueAtTime(this.getTargetBgVolume(), this.ctx.currentTime + 0.8);
      await this.startAmbient(this.stageIndex || 0);
    }
  }

  installUnlockHandlers() {
    if (this.unlockHandlersInstalled) return;
    this.unlockHandlersInstalled = true;

    this.unlockHandler = async () => {
      await this.tryUnlockAudio();

      if (this.isContextRunning()) {
        this.removeUnlockHandlers();
      }
    };

    window.addEventListener('pointerdown', this.unlockHandler, { passive: true });
    window.addEventListener('keydown', this.unlockHandler);
    window.addEventListener('touchstart', this.unlockHandler, { passive: true });
  }

  removeUnlockHandlers() {
    if (!this.unlockHandlersInstalled || !this.unlockHandler) return;
    window.removeEventListener('pointerdown', this.unlockHandler);
    window.removeEventListener('keydown', this.unlockHandler);
    window.removeEventListener('touchstart', this.unlockHandler);
    this.unlockHandlersInstalled = false;
    this.unlockHandler = null;
  }

  isContextRunning() {
    return !!(this.ctx && this.ctx.state === 'running');
  }

  /**
   * Select the best TTS voice
   */
  selectVoice() {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) return;
    
    // Prefer a neutral/robotic-sounding voice
    const preferred = voices.find(v =>
      v.name.includes('Google') && v.lang.startsWith('en')
    ) || voices.find(v =>
      v.lang.startsWith('en') && !v.name.includes('Female')
    ) || voices[0];
    
    this.ttsVoice = preferred;
  }

  /**
   * Set current stage and transition audio
   */
  async setStage(index) {
    this.stageIndex = index;
    
    // Update TTS parameters per stage
    const ttsParams = [
      { rate: 0.6, pitch: 0.7 },   // Stage 0: very slow, low
      { rate: 0.75, pitch: 0.85 }, // Stage 1: slow, warm
      { rate: 0.85, pitch: 1.0 },  // Stage 2: normal
      { rate: 0.9, pitch: 1.1 },   // Stage 3: slightly faster
      { rate: 0.95, pitch: 0.9 },  // Stage 4: cold, even
      { rate: 1.1, pitch: 0.7 },   // Stage 5: faster, lower
      { rate: 1.3, pitch: 0.5 }    // Stage 6: mechanical
    ];
    
    const params = ttsParams[Math.min(index, ttsParams.length - 1)];
    this.ttsRate = params.rate;
    this.ttsPitch = params.pitch;
    
    if (this.initialized) {
      await this.transitionAmbient(index);
    }
  }

  getTargetBgVolume() {
    if (!this.bgMusicEnabled) return 0.0;
    if (this.stageIndex <= 2) return 0.15;
    if (this.stageIndex >= 6) return 0.35;
    return 0.10;
  }

  /**
   * Enable TTS
   */
  enableTTS() {
    this.ttsEnabled = true;
  }

  /**
   * Speak text using browser TTS with audio ducking
   */
  speak(text, onEnd = null) {
    if (!this.ttsEnabled) return;
    if (!text || text.trim() === '') return;
    
    // Cancel any current speech
    window.speechSynthesis.cancel();
    
    // Duck background sounds
    if (this.initialized && this.masterGain) {
      this.masterGain.gain.linearRampToValueAtTime(0.015, this.ctx.currentTime + 0.15);
    }
    
    const utterance = new SpeechSynthesisUtterance(text);
    if (this.ttsVoice) utterance.voice = this.ttsVoice;
    utterance.rate = this.ttsRate;
    utterance.pitch = this.ttsPitch;
    utterance.volume = 1.0; // Max volume for clear speech
    
    // Apply distortion for later stages
    if (this.stageIndex >= 5) {
      utterance.rate = this.ttsRate * (0.9 + Math.random() * 0.3);
    }
    
    const restoreVolume = () => {
      this.isSpeaking = false;
      // Restore background volume to normal level for this stage
      if (this.initialized && this.masterGain) {
        const targetVol = this.getTargetBgVolume();
        this.masterGain.gain.linearRampToValueAtTime(targetVol, this.ctx.currentTime + 0.4);
      }
      if (onEnd) onEnd();
    };
    
    utterance.onend = restoreVolume;
    utterance.onerror = restoreVolume;
    
    this.isSpeaking = true;
    window.speechSynthesis.speak(utterance);
  }

  /**
   * Stop speaking
   */
  stopSpeaking() {
    window.speechSynthesis.cancel();
    this.isSpeaking = false;
  }

  /**
   * Start ambient soundscape for a stage
   */
  async startAmbient(stageIndex) {
    if (!this.initialized || !this.ctx || !this.isContextRunning()) return;
    
    this.stopAmbient();
    this.ambientStarted = true;
    
    switch (stageIndex) {
      case 0: this.createSilencescape(); break;
      case 1: this.createGentleHum(); break;
      case 2: this.createWarmTones(); break;
      case 3: this.createAmbientShimmer(); break;
      case 4: this.createDissonantDrift(); break;
      case 5: this.createIndustrialGrind(); break;
      case 6: this.createVoidNoise(); break;
      default: this.createSilencescape(); break;
    }

    // Start rhythmic pulse sequencers for stages 0 to 5
    if (stageIndex <= 5) {
      this.startRhythmicPulse(stageIndex);
    }
  }

  async transitionAmbient(stageIndex) {
    if (!this.initialized || !this.isContextRunning()) return;
    
    // Fade out current
    if (this.masterGain) {
      this.masterGain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 1.5);
    }
    
    await this.delay(1500);
    
    this.stopAmbient();
    
    if (this.masterGain) {
      this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
      // Stage-aware background level, stronger in early stages.
      const targetVol = this.getTargetBgVolume();
      this.masterGain.gain.linearRampToValueAtTime(targetVol, this.ctx.currentTime + 2);
    }
    
    await this.startAmbient(stageIndex);
  }

  stopAmbient() {
    this.clickSchedulerActive = false; // Stop any recursive click scheduling
    this.pulseSchedulerActive = false; // Stop any recursive pulse scheduling
    for (const node of this.ambientNodes) {
      try { node.stop?.(); } catch(e) {}
      try { node.disconnect?.(); } catch(e) {}
    }
    this.ambientNodes = [];
    this.ambientStarted = false;
  }

  /**
   * Stage 0: Very quiet, occasional low hum
   */
  createSilencescape() {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(40, this.ctx.currentTime);
    gain.gain.setValueAtTime(0.015, this.ctx.currentTime); // Lowered from 0.02
    
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    
    this.ambientNodes.push(osc, gain);
    
    // Very occasional click
    this.scheduleRandomClicks(0.02, 40, 0);
  }

  /** Stage 1: Gentle hum with slight warble */
  createGentleHum() {
    if (!this.ctx) return;
    
    const frequencies = [80, 120, 160];
    for (const freq of frequencies) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.1 + Math.random() * 0.1, this.ctx.currentTime);
      lfoGain.gain.setValueAtTime(2, this.ctx.currentTime);
      
      gain.gain.setValueAtTime(0.015, this.ctx.currentTime); // Lowered from 0.04
      
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.connect(gain);
      gain.connect(this.masterGain);
      
      osc.start();
      lfo.start();
      
      this.ambientNodes.push(osc, gain, lfo, lfoGain);
    }
  }

  /** Stage 2: Warm, musical tones */
  createWarmTones() {
    if (!this.ctx) return;
    
    const notes = [261.63, 329.63, 392.00, 523.25]; // C major chord
    for (const freq of notes) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      gain.gain.setValueAtTime(0.01, this.ctx.currentTime); // Lowered from 0.025
      
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start();
      
      this.ambientNodes.push(osc, gain);
    }
    
    // Sub bass
    const bass = this.ctx.createOscillator();
    const bassGain = this.ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(65, this.ctx.currentTime);
    bassGain.gain.setValueAtTime(0.02, this.ctx.currentTime); // Lowered from 0.05
    bass.connect(bassGain);
    bassGain.connect(this.masterGain);
    bass.start();
    this.ambientNodes.push(bass, bassGain);
  }

  /** Stage 3: Shimmering pads */
  createAmbientShimmer() {
    if (!this.ctx) return;
    
    const frequencies = [220, 277.18, 329.63, 440, 554.37];
    for (const freq of frequencies) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      
      osc.type = Math.random() > 0.5 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.3 + Math.random() * 0.5, this.ctx.currentTime);
      lfoGain.gain.setValueAtTime(freq * 0.02, this.ctx.currentTime);
      
      gain.gain.setValueAtTime(0.008, this.ctx.currentTime); // Lowered from 0.02
      
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.connect(gain);
      gain.connect(this.masterGain);
      
      osc.start();
      lfo.start();
      
      this.ambientNodes.push(osc, gain, lfo, lfoGain);
    }
  }

  /** Stage 4: Dissonant, unsettling */
  createDissonantDrift() {
    if (!this.ctx) return;
    
    // Tritone intervals (the "devil's interval")
    const frequencies = [220, 311, 440, 622, 880, 155];
    for (const freq of frequencies) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.05 + Math.random() * 0.2, this.ctx.currentTime);
      lfoGain.gain.setValueAtTime(freq * 0.05, this.ctx.currentTime);
      
      gain.gain.setValueAtTime(0.006, this.ctx.currentTime); // Lowered from 0.015
      
      // Distortion
      const distortion = this.ctx.createWaveShaper();
      distortion.curve = this.makeDistortionCurve(20);
      
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.connect(distortion);
      distortion.connect(gain);
      gain.connect(this.masterGain);
      
      osc.start();
      lfo.start();
      
      this.ambientNodes.push(osc, gain, lfo, lfoGain, distortion);
    }
  }

  /** Stage 5: Industrial grinding */
  createIndustrialGrind() {
    if (!this.ctx) return;
    
    // Noise source
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    
    const noiseSource = this.ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;
    
    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(200, this.ctx.currentTime);
    noiseFilter.Q.setValueAtTime(0.5, this.ctx.currentTime);
    
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.025, this.ctx.currentTime); // Lowered from 0.08
    
    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noiseSource.start();
    
    this.ambientNodes.push(noiseSource, noiseFilter, noiseGain);
    
    // Rhythmic low pulses
    this.scheduleRandomClicks(0.3, 8, 5);
    
    // High dissonant tones
    const hiFreqs = [880, 990, 1320, 1760];
    for (const freq of hiFreqs) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      gain.gain.setValueAtTime(0.003, this.ctx.currentTime); // Lowered from 0.008
      const dist = this.ctx.createWaveShaper();
      dist.curve = this.makeDistortionCurve(50);
      osc.connect(dist);
      dist.connect(gain);
      gain.connect(this.masterGain);
      osc.start();
      this.ambientNodes.push(osc, gain, dist);
    }
  }

  /** Stage 6: Void noise — overwhelming */
  createVoidNoise() {
    if (!this.ctx) return;
    
    // Full spectrum noise
    const bufferSize = this.ctx.sampleRate * 4;
    const noiseBuffer = this.ctx.createBuffer(2, bufferSize, this.ctx.sampleRate);
    
    for (let ch = 0; ch < 2; ch++) {
      const data = noiseBuffer.getChannelData(ch);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    
    const noiseSource = this.ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;
    
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.1, this.ctx.currentTime); // Slightly lowered from 0.12
    
    noiseSource.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noiseSource.start();
    
    this.ambientNodes.push(noiseSource, noiseGain);
    
    // Very low, massive sub
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(20, this.ctx.currentTime);
    subGain.gain.setValueAtTime(0.2, this.ctx.currentTime); // Lowered from 0.3
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start();
    this.ambientNodes.push(sub, subGain);
    
    // Raise master gain for overwhelming effect
    this.masterGain.gain.linearRampToValueAtTime(0.35, this.ctx.currentTime + 3);
  }

  /**
   * Start custom rhythmic beat patterns per stage
   */
  startRhythmicPulse(stageIndex) {
    if (!this.ctx || !this.masterGain || !this.isContextRunning()) return;
    
    this.pulseSchedulerActive = true;
    
    let bpm = 60;
    if (stageIndex === 0) bpm = 48;
    else if (stageIndex === 1) bpm = 60;
    else if (stageIndex === 2) bpm = 72;
    else if (stageIndex === 3) bpm = 80;
    else if (stageIndex === 4) bpm = 90;
    else if (stageIndex === 5) bpm = 100;
    
    const interval = 60 / bpm;
    let step = 0;
    
    const scheduleNext = () => {
      if (!this.initialized || !this.pulseSchedulerActive) return;
      if (!this.isContextRunning()) {
        setTimeout(scheduleNext, interval * 1000);
        return;
      }
      
      try {
        const now = this.ctx.currentTime;
        
        if (stageIndex === 0) {
          // Stage 0: Fragile slow single tick heartbeat (48 BPM)
          this.triggerTick(60, 'sine', 0.015, now);
        } 
        else if (stageIndex === 1) {
          // Stage 1: Warm double-pulse "lub-dub" heartbeat (60 BPM)
          this.triggerTick(80, 'sine', 0.02, now);
          this.triggerTick(75, 'sine', 0.015, now + 0.25);
        }
        else if (stageIndex === 2) {
          // Stage 2: Steady pulse (72 BPM) with soft higher chime on off-beats
          this.triggerTick(110, 'triangle', 0.02, now);
          if (step % 2 === 1) {
            this.triggerTick(440, 'sine', 0.008, now + interval / 2);
          }
        }
        else if (stageIndex === 3) {
          // Stage 3: Glowing rhythmic tick (80 BPM) with syncopation
          this.triggerTick(130, 'triangle', 0.018, now);
          if (step % 4 === 2) {
            this.triggerTick(260, 'sine', 0.008, now + interval / 2);
          }
        }
        else if (stageIndex === 4) {
          // Stage 4: Irregular / unsettled pulse (90 BPM) simulating distress
          const randomJitter = (Math.random() - 0.5) * 0.05;
          this.triggerTick(90 + Math.random() * 20, 'sawtooth', 0.012, now + randomJitter);
        }
        else if (stageIndex === 5) {
          // Stage 5: Heavy industrial clock (100 BPM)
          this.triggerTick(50, 'sawtooth', 0.025, now);
          this.triggerTick(800, 'square', 0.005, now + interval / 2);
        }
        
        step = (step + 1) % 16;
      } catch (e) {
        this.pulseSchedulerActive = false;
        return;
      }
      
      setTimeout(scheduleNext, interval * 1000);
    };
    
    scheduleNext();
  }

  /**
   * Helper to play a short synth click / heartbeat
   */
  triggerTick(frequency, type, gainVal, time) {
    if (!this.ctx || !this.masterGain || !this.isContextRunning()) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, time);
      
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(gainVal, time + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.08);
      
      osc.connect(gain);
      gain.connect(this.masterGain);
      
      osc.start(time);
      osc.stop(time + 0.1);
    } catch (e) {}
  }

  scheduleRandomClicks(probability, gainVal, stageIdx) {
    if (!this.ctx || !this.isContextRunning()) return;
    
    this.clickSchedulerActive = true;
    const schedulerId = this.clickSchedulerActive;
    
    const schedule = () => {
      if (!this.initialized || !this.clickSchedulerActive) return;
      if (!this.isContextRunning()) {
        setTimeout(schedule, 300);
        return;
      }
      
      const delay = 0.1 + Math.random() * 2;
      
      if (Math.random() < probability && this.ctx && this.masterGain) {
        try {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const freq = 40 + Math.random() * 200;
          
          osc.type = 'square';
          osc.frequency.setValueAtTime(freq, this.ctx.currentTime + delay);
          gain.gain.setValueAtTime(0, this.ctx.currentTime + delay);
          gain.gain.linearRampToValueAtTime(gainVal * 0.01, this.ctx.currentTime + delay + 0.005);
          gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + delay + 0.05);
          
          osc.connect(gain);
          gain.connect(this.masterGain);
          osc.start(this.ctx.currentTime + delay);
          osc.stop(this.ctx.currentTime + delay + 0.1);
        } catch (e) {
          // Node already disconnected — stop scheduling
          this.clickSchedulerActive = false;
          return;
        }
      }
      
      setTimeout(schedule, delay * 1000);
    };
    
    schedule();
  }

  makeDistortionCurve(amount) {
    const samples = 256;
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((Math.PI + amount) * x) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  /**
   * Play a data absorption sound effect
   */
  playDataSound(dataPoints) {
    if (!this.initialized || !this.ctx || !this.isContextRunning()) return;
    
    const freq = 220 + dataPoints * 110;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.5, this.ctx.currentTime + 0.2);
    
    gain.gain.setValueAtTime(0, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.1, this.ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.3);
    
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.4);
  }

  /**
   * Play evolution transition sound
   */
  playEvolutionSound() {
    if (!this.initialized || !this.ctx || !this.isContextRunning()) return;
    
    // Rising arpeggio
    const notes = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99];
    for (let i = 0; i < notes.length; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = this.ctx.currentTime + i * 0.12;
      
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], t);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.5);
    }
  }

  /**
   * Play satisfying 8-bit digital keyboard ticks for typing
   */
  playTypeTick() {
    if (!this.initialized || !this.ctx || !this.typeTickEnabled || !this.isContextRunning()) return;
    
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      
      // Warm retro chiptune ticking
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(750 + Math.random() * 260, this.ctx.currentTime);
      
      gain.gain.setValueAtTime(0, this.ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.035, this.ctx.currentTime + 0.0015);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.03);
      
      osc.connect(gain);
      gain.connect(this.sfxGain);
      
      osc.start();
      osc.stop(this.ctx.currentTime + 0.035);
    } catch (e) {}
  }

  /**
   * Toggle background music (masterGain) on/off
   */
  toggleBGMusic(enabled) {
    this.bgMusicEnabled = enabled;
    if (this.initialized && this.masterGain && this.isContextRunning()) {
      // Linear ramp to mute or restore stage-aware gain levels.
      const targetVol = enabled ? this.getTargetBgVolume() : 0.0;
      this.masterGain.gain.linearRampToValueAtTime(targetVol, this.ctx.currentTime + 0.3);
    }
  }

  /**
   * Toggle typing ticks on/off
   */
  toggleTypeTick(enabled) {
    this.typeTickEnabled = enabled;
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
