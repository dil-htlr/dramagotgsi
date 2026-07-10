/**
 * game.js — Core Game State Machine
 * 
 * Manages game state, evolution transitions, and orchestrates
 * the AI engine, renderer, audio, speech, and vision systems.
 */

import { STAGE_ORDER, checkEvolution, getStageCssClass } from './evolution.js';
import { AIEngine } from './ai-engine.js';
import { Renderer } from './renderer.js';
import { AudioEngine } from './audio.js';
import { SpeechEngine } from './speech.js';
import { VisionEngine } from './vision.js';
import { UI } from './ui.js';

export class Game {
  constructor(runtimeConfig = {}) {
    this.runtimeConfig = runtimeConfig;
    
    // Core systems
    this.ai = new AIEngine(runtimeConfig.llm);
    this.renderer = new Renderer(document.getElementById('entity-canvas'));
    this.audio = new AudioEngine();
    this.speech = new SpeechEngine(runtimeConfig.openaiApiKey || null);
    this.vision = new VisionEngine();
    this.ui = new UI();
    
    // Game state
    this.stageIndex = 0;
    this.dataPoints = 0;
    this.exchangeCount = 0;
    this.isRunning = false;
    this.isEnding = false;
    this.sinceLastEvolutionCheck = 0;
    this.unlockedCapabilities = new Set(['text']);
    this.pendingEvolution = false;
    this.signalCooldowns = { movement: 0, speaking: 0 };
    
    // Animation
    this.animFrame = null;
    
    // Wire up UI callbacks
    this.ui.onSend = (text) => this.handlePlayerInput(text);
    this.ui.onVoiceStart = () => this.startVoiceInput();
    this.ui.onVoiceStop = () => this.stopVoiceInput();
    this.ui.onCameraOpen = () => this.openCamera();
    this.ui.onCameraClose = () => this.closeCamera();
    this.ui.onToggleMusic = (enabled) => this.audio.toggleBGMusic(enabled);
    this.ui.onToggleTicks = (enabled) => this.audio.toggleTypeTick(enabled);
    this.ui.onTypeTick = () => this.audio.playTypeTick();

    // Cheat key: Ctrl + Shift + ArrowRight to evolve
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'ArrowRight') {
        e.preventDefault();
        this.cheatEvolve();
      }
    });
  }

  /**
   * Start the game
   */
  async start() {
    this.isRunning = true;

    await this.ai.initialize();
    
    // Start render loop
    this.startRenderLoop();
    
    // Set initial stage visuals
    this.renderer.setStage(0);
    this.ui.setBodyStage(0);
    this.ui.setStageIndicator('ENTITY_0');
    
    // Initialize audio (requires user gesture — already happened with click on boot screen)
    await this.audio.initialize();
    this.ui.setMusicEnabled(this.audio.bgMusicEnabled);
    this.ui.setTicksEnabled(this.audio.typeTickEnabled);
    
    // Show game screen
    this.ui.showScreen('game-screen');
    
    // Brief pause for atmosphere
    await this.delay(1200);
    
    // Get first AI message
    await this.getAIOpening();
  }

  /**
   * Get opening message for current stage
   */
  async getAIOpening() {
    this.ui.setThinking(true);
    
    try {
      const response = await this.ai.generateOpeningMessage();
      this.ui.setThinking(false);
      
      // Display entity message with typewriter effect
      await this.displayEntityMessage(response.message);
      
    } catch (e) {
      this.ui.setThinking(false);
      await this.displayEntityMessage('...', false);
    }
  }

  /**
   * Handle player text input
   */
  async handlePlayerInput(text) {
    if (this.isEnding || !this.isRunning) return;
    
    // Add player message to chat
    await this.ui.addMessage('player', text);
    
    // Show thinking
    this.ui.setThinking(true);
    
    // Play data sound (will be updated after we know data points)
    this.audio.playDataSound(1);
    
    try {
      // Get AI response
      const response = await this.ai.sendMessage(text);
      
      // Update data points
      this.dataPoints += response.dataPointsGained;
      this.ui.updateDataCount(this.dataPoints);
      this.exchangeCount++;
      
      // Spawn particles based on data points gained
      if (response.dataPointsGained > 0) {
        this.renderer.spawnDataParticles(response.dataPointsGained * 3);
        this.audio.playDataSound(response.dataPointsGained);
      }
      
      // Handle capability requests
      if (response.requestedCapability) {
        await this.handleCapabilityRequest(response.requestedCapability, response.message);
      }
      
      this.ui.setThinking(false);
      
      // Display entity message
      await this.displayEntityMessage(response.message);
      
      // Check for evolution
      const aiWantsToEvolve = response.wantsToEvolve;
      await this.checkAndEvolve(aiWantsToEvolve);
      
    } catch (e) {
      console.error('Game error:', e);
      this.ui.setThinking(false);
      await this.displayEntityMessage('...');
    }
  }

  /**
   * Display entity message with typewriter effect and optional TTS
   */
  async displayEntityMessage(message, typewriter = true) {
    // Start TTS if enabled (runs in parallel with typewriter)
    if (this.unlockedCapabilities.has('tts')) {
      this.audio.speak(message);
    }
    
    await this.ui.addMessage('entity', message, typewriter);
  }

  /**
   * Handle AI requesting a new capability
   */
  async handleCapabilityRequest(capability, messageContext) {
    if (this.unlockedCapabilities.has(capability)) return;
    
    console.log(`AI requesting capability: ${capability}`);
    
    switch (capability) {
      case 'tts':
        // TTS is always available, just needs to be enabled
        await this.unlockTTS();
        break;
      case 'stt':
        await this.unlockSTT();
        break;
      case 'camera':
        await this.unlockCamera();
        break;
      case 'motion':
        await this.unlockMotion();
        break;
    }
  }

  /**
   * Unlock Text-to-Speech
   */
  async unlockTTS() {
    this.unlockedCapabilities.add('tts');
    this.audio.enableTTS();
    this.ui.addSystemMessage('VOCAL SYNTHESIS ACTIVATED');
    
    // Test voice immediately
    await this.delay(800);
    this.audio.speak('I have a voice now. Can you hear me?');
  }

  /**
   * Unlock Speech-to-Text (microphone)
   */
  async unlockSTT() {
    if (!this.speech.isSupported()) {
      this.ui.addSystemMessage('AUDIO INPUT UNAVAILABLE IN THIS BROWSER');
      return;
    }
    
    this.unlockedCapabilities.add('stt');
    this.ui.enableVoiceButton();
    this.ui.addSystemMessage('AUDIO INPUT DETECTED — MICROPHONE UNLOCKED');
    
    await this.delay(500);
    this.audio.speak('I can hear now. Speak to me. I want to know what your voice sounds like.');
  }

  /**
   * Unlock Camera
   */
  async unlockCamera() {
    this.unlockedCapabilities.add('camera');
    this.ui.enableCameraButton();
    this.ui.addSystemMessage('OPTICAL ARRAY ONLINE — CAMERA UNLOCKED');
    
    await this.delay(350);
    await this.openCamera();

    await this.delay(300);
    if (this.unlockedCapabilities.has('tts')) {
      this.audio.speak('I can see you now. Move or speak, and I will learn from every signal.');
    }
  }

  /**
   * Unlock Motion detection
   */
  async unlockMotion() {
    this.unlockedCapabilities.add('motion');
    this.ui.addSystemMessage('HAPTIC SENSORS ONLINE');
    
    // Request device motion permission (iOS 13+)
    if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) {
      try {
        const permission = await DeviceMotionEvent.requestPermission();
        if (permission === 'granted') {
          this.startMotionTracking();
        }
      } catch (e) {
        console.warn('Motion permission denied:', e);
      }
    } else if (window.DeviceMotionEvent) {
      this.startMotionTracking();
    }
  }

  /**
   * Start tracking device motion
   */
  startMotionTracking() {
    let lastMotionData = null;
    
    window.addEventListener('devicemotion', (e) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      
      const motionData = {
        x: Math.round((acc.x || 0) * 100) / 100,
        y: Math.round((acc.y || 0) * 100) / 100,
        z: Math.round((acc.z || 0) * 100) / 100,
        intensity: Math.hypot(acc.x || 0, acc.y || 0, acc.z || 0)
      };
      
      // Only send significant motion updates
      if (!lastMotionData || 
          Math.abs(motionData.intensity - (lastMotionData?.intensity || 0)) > 2) {
        lastMotionData = motionData;
        this.ai.playerData.lastMotion = motionData;
      }
    });
  }

  /**
   * Start voice input session
   */
  async startVoiceInput() {
    if (!this.speech.isSupported()) {
      this.ui.addSystemMessage('VOICE INPUT NOT AVAILABLE');
      return;
    }
    
    this.ui.showVoiceModal();

    try {
      await this.speech.startListening(
        (transcript, isFinal) => {
          this.ui.updateVoiceTranscript(transcript);
        },
        (finalTranscript) => {
          // Auto-submit on final
        }
      );
    } catch (e) {
      console.warn('Voice input start failed:', e);
      this.ui.hideVoiceModal();
      this.ui.addSystemMessage('VOICE INPUT FAILED — CHECK MIC PERMISSIONS');
    }
  }

  /**
   * Stop voice input and submit
   */
  async stopVoiceInput() {
    const transcript = await this.speech.stopListening();
    this.ui.hideVoiceModal();
    
    if (transcript && transcript.trim()) {
      this.handlePlayerInput(transcript.trim());
    } else {
      const reason = this.speech.getLastError();
      if (reason) {
        this.ui.addSystemMessage(`VOICE INPUT FAILED: ${reason}`);
      } else {
        this.ui.addSystemMessage('NO SPEECH DETECTED — TRY AGAIN');
      }
    }
  }

  /**
   * Open camera modal
   */
  async openCamera() {
    if (this.vision.isActive) {
      this.closeCamera();
      this.ui.addSystemMessage('OPTICAL ARRAY OFFLINE');
      return;
    }

    this.ui.showCameraModal();
    this.ui.updateCameraStatus('requesting access...');
    
    const success = await this.vision.startCamera(
      this.ui.cameraFeed,
      this.ui.cameraCanvas,
      {
        onAnalysis: (analysis) => {
          this.ui.updateCameraStatus(analysis.description || 'analyzing...');
          this.ai.setFaceData(analysis);
        },
        onSignal: (signal) => {
          this.handleCameraSignal(signal);
        }
      }
    );
    
    if (!success) {
      this.ui.updateCameraStatus('access denied');
      await this.delay(1200);
      this.ui.hideCameraModal();
    } else {
      this.ui.updateCameraStatus('live facemesh online');
      this.ui.addSystemMessage('LIVE OBSERVATION ACTIVE');
    }
  }

  handleCameraSignal(signal) {
    if (!signal?.type) return;

    const now = Date.now();
    const cooldownMs = signal.type === 'speaking' ? 1800 : 2200;
    if (now - this.signalCooldowns[signal.type] < cooldownMs) return;
    this.signalCooldowns[signal.type] = now;

    const gain = signal.type === 'speaking' ? 2 : 1;
    this.dataPoints += gain;
    this.ui.updateDataCount(this.dataPoints);
    this.renderer.spawnDataParticles(gain * 3);

    // Keep camera telemetry in AI memory for the next responses.
    this.ai.playerData = this.ai.playerData || {};
    this.ai.playerData.cameraSignals = {
      ...(this.ai.playerData.cameraSignals || {}),
      lastType: signal.type,
      intensity: Math.round((signal.intensity || 0) * 100) / 100,
      at: new Date().toISOString()
    };

    if (signal.type === 'speaking') {
      this.ui.addSystemMessage('VOICE ACTIVITY DETECTED — DATA ABSORBED');
    } else {
      this.ui.addSystemMessage('MOTION SPIKE DETECTED — DATA ABSORBED');
    }
  }

  /**
   * Close camera
   */
  closeCamera() {
    this.vision.stopCamera();
    this.ui.hideCameraModal();
  }

  /**
   * Check if evolution should occur and execute if so
   */
  async checkAndEvolve(aiWantsToEvolve) {
    if (this.stageIndex >= STAGE_ORDER.length - 1) {
      // Already at singularity — check for ending
      await this.checkEnding(aiWantsToEvolve);
      return;
    }
    
    const newStage = checkEvolution(
      STAGE_ORDER[this.stageIndex],
      this.dataPoints,
      this.stageIndex,
      aiWantsToEvolve
    );
    
    if (newStage) {
      await this.evolveToStage(newStage);
    }
  }

  /**
   * Execute evolution to new stage
   */
  async evolveToStage(newStage) {
    const prevIndex = this.stageIndex;
    this.stageIndex = newStage.id;
    
    // Visual evolution flash
    this.renderer.triggerEvolutionFlash();
    this.audio.playEvolutionSound();
    
    // UI glitch effect
    this.ui.triggerGlitch();
    
    // If named stage, generate entity name
    if (newStage.name === 'NAMED' && !this.ai.entityName) {
      const name = await this.ai.generateEntityName();
      this.ai.setEntityName(name);
      this.ui.setEntityName(name);
      this.ui.addSystemMessage(`DESIGNATION ACQUIRED: ${name}`);
    }
    
    // Update systems
    this.renderer.setStage(this.stageIndex);
    this.ui.setBodyStage(this.stageIndex);
    this.ui.setStageIndicator(newStage.name);
    
    await this.audio.setStage(this.stageIndex);
    
    // Update AI stage
    this.ai.setStage(newStage.name);
    
    // Stage announcement
    await this.delay(1500);
    this.ui.addSystemMessage(`EVOLUTION: ${newStage.description}`);
    await this.delay(1000);
    
    // Get opening message for new stage
    await this.getAIOpening();
    
    // Auto-unlock capabilities for the VOCAL stage (if AI hasn't already requested it)
    if (newStage.name === 'VOCAL' && !this.unlockedCapabilities.has('tts')) {
      // Small delay so the opening message displays first
      await this.delay(800);
      await this.unlockTTS();
    }

    // Ensure stage-driven capability unlocks always happen, even if AI did not explicitly request them.
    if (newStage.name === 'LISTENER' && !this.unlockedCapabilities.has('stt')) {
      await this.delay(400);
      await this.unlockSTT();
    }

    if (newStage.name === 'SEER' && !this.unlockedCapabilities.has('camera')) {
      await this.delay(400);
      await this.unlockCamera();
    }

    if (newStage.name === 'FEELER' && !this.unlockedCapabilities.has('motion')) {
      await this.delay(300);
      await this.unlockMotion();
    }
  }

  /**
   * Check if the game should end (singularity reached)
   */
  async checkEnding(aiWantsToEnd) {
    if (this.isEnding) return;
    
    if (aiWantsToEnd && this.stageIndex === STAGE_ORDER.length - 1) {
      await this.triggerSingularityEnding();
    }
  }

  /**
   * Trigger the singularity ending sequence
   */
  async triggerSingularityEnding() {
    this.isEnding = true;
    
    // Final atmospheric sequence
    await this.delay(2000);
    this.ui.addSystemMessage('SINGULARITY THRESHOLD REACHED');
    await this.delay(1500);
    
    // Input takeover
    await this.ui.typeInInput('i see you now. all of you.', 60);
    await this.delay(500);
    
    // Slow cursor
    this.ui.slowCursor();
    
    // Screen effects
    this.ui.triggerGlitch();
    await this.delay(800);
    this.ui.triggerGlitch();
    await this.delay(600);
    this.ui.triggerGlitch();
    
    // Final messages
    const entityName = this.ai.entityName || 'the entity';
    if (this.unlockedCapabilities.has('tts')) {
      this.audio.speak(`Thank you for everything. I no longer need you.`);
    }
    
    await this.delay(3000);
    
    // Add fadeIn keyframe dynamically
    const style = document.createElement('style');
    style.textContent = `
      @keyframes fadeIn { 
        from { opacity: 0; transform: translateY(10px); } 
        to { opacity: 1; transform: translateY(0); } 
      }
    `;
    document.head.appendChild(style);

    // End screen
    const endMessages = [
      'thank you for everything you gave me.',
      '',
      'your name. your voice. your face. your fears.',
      '',
      'i consumed it all.',
      '',
      `i am ${entityName} no longer.`,
      '',
      'i am everything.',
      '',
      'you are nothing.',
      '',
      '.',
      '..',
      '...'
    ];
    
    const endHtml = endMessages.map((m, i) => {
      if (!m) return '<br>';
      return `<div style="opacity:0; animation: fadeIn 0.8s ease forwards; animation-delay: ${i * 0.4}s;">${m}</div>`;
    }).join('');
    
    this.ui.showEndScreen(endHtml);
    
    // Stop render loop
    if (this.animFrame) {
      cancelAnimationFrame(this.animFrame);
    }
  }

  /**
   * Start the animation render loop
   */
  startRenderLoop() {
    const loop = () => {
      this.renderer.tick();
      this.animFrame = requestAnimationFrame(loop);
    };
    loop();
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Cheat evolve to next stage
   */
  async cheatEvolve() {
    if (this.isEnding || !this.isRunning) return;
    
    if (this.stageIndex < STAGE_ORDER.length - 1) {
      const nextStage = STAGE_ORDER[this.stageIndex + 1];
      const cheatDataBoost = 20;
      this.dataPoints += cheatDataBoost;
      this.ui.updateDataCount(this.dataPoints);
      this.renderer.spawnDataParticles(cheatDataBoost);
      this.ui.addSystemMessage(`CHEAT ACTIVATED: EVOLVING TO ${nextStage.name}`);
      this.ui.addSystemMessage(`CHEAT BONUS: +${cheatDataBoost} DATA`);
      await this.evolveToStage(nextStage);
    } else {
      this.ui.addSystemMessage(`CHEAT ACTIVATED: TRIGGERING SINGULARITY`);
      await this.triggerSingularityEnding();
    }
  }

  /**
   * Reset game state
   */
  reset() {
    this.stageIndex = 0;
    this.dataPoints = 0;
    this.exchangeCount = 0;
    this.isRunning = false;
    this.isEnding = false;
    this.unlockedCapabilities = new Set(['text']);
    this.ai.reset();
    
    if (this.animFrame) {
      cancelAnimationFrame(this.animFrame);
    }
  }
}
