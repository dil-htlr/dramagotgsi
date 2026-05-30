/**
 * ui.js — Chat Interface & User Interaction
 * 
 * Manages the chat log, typewriter effect, modals, and all UI interactions.
 */

export class UI {
  constructor() {
    // Elements
    this.chatLog = document.getElementById('chat-log');
    this.textInput = document.getElementById('text-input');
    this.sendBtn = document.getElementById('send-btn');
    this.voiceBtn = document.getElementById('voice-btn');
    this.cameraBtn = document.getElementById('camera-btn');
    this.musicBtn = document.getElementById('toggle-music-btn');
    this.ticksBtn = document.getElementById('toggle-ticks-btn');
    this.thinkingIndicator = document.getElementById('thinking-indicator');
    this.dataCount = document.getElementById('data-count');
    this.entityNameDisplay = document.getElementById('entity-name-display');
    this.stageIndicator = document.getElementById('stage-indicator');
    this.voiceModal = document.getElementById('voice-modal');
    this.cameraModal = document.getElementById('camera-modal');
    this.cameraInline = document.getElementById('camera-inline');
    this.voiceTranscript = document.getElementById('voice-transcript');
    this.voiceStopBtn = document.getElementById('voice-stop-btn');
    this.cameraFeed = document.getElementById('camera-inline-feed') || document.getElementById('camera-feed');
    this.cameraCanvas = document.getElementById('camera-inline-canvas') || document.getElementById('camera-canvas');
    this.cameraStatus = document.getElementById('camera-inline-status') || document.getElementById('camera-status');
    this.cameraCloseBtn = document.getElementById('camera-close-btn');
    
    // State
    this.isThinking = false;
    this.entityName = null;
    this.currentTypewriterAbort = null;
    this.musicEnabled = true;
    this.ticksEnabled = true;
    
    // Callbacks
    this.onSend = null;
    this.onVoiceStart = null;
    this.onVoiceStop = null;
    this.onCameraOpen = null;
    this.onCameraClose = null;
    this.onToggleMusic = null;
    this.onToggleTicks = null;
    this.onTypeTick = null;
    
    this.setupEventListeners();
  }

  setupEventListeners() {
    // Send on button click
    this.sendBtn.addEventListener('click', () => this.handleSend());
    
    // Send on Enter key
    this.textInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.handleSend();
      }
    });
    
    // Voice button
    this.voiceBtn.addEventListener('click', () => {
      if (this.onVoiceStart) this.onVoiceStart();
    });
    
    // Voice stop
    this.voiceStopBtn.addEventListener('click', () => {
      if (this.onVoiceStop) this.onVoiceStop();
    });
    
    // Camera button
    this.cameraBtn.addEventListener('click', () => {
      if (this.onCameraOpen) this.onCameraOpen();
    });

    // Audio controls
    if (this.musicBtn) {
      this.musicBtn.addEventListener('click', () => {
        this.musicEnabled = !this.musicEnabled;
        this.setMusicEnabled(this.musicEnabled);
        if (this.onToggleMusic) this.onToggleMusic(this.musicEnabled);
      });
    }

    if (this.ticksBtn) {
      this.ticksBtn.addEventListener('click', () => {
        this.ticksEnabled = !this.ticksEnabled;
        this.setTicksEnabled(this.ticksEnabled);
        if (this.onToggleTicks) this.onToggleTicks(this.ticksEnabled);
      });
    }
    
    // Camera close (legacy modal)
    if (this.cameraCloseBtn) {
      this.cameraCloseBtn.addEventListener('click', () => {
        this.hideCameraModal();
        if (this.onCameraClose) this.onCameraClose();
      });
    }
  }

  handleSend() {
    const text = this.textInput.value.trim();
    if (!text || this.isThinking) return;
    
    this.textInput.value = '';
    if (this.onSend) this.onSend(text);
  }

  /**
   * Add a message to the chat log
   * @param {string} sender - 'entity' or 'player'
   * @param {string} text - Message text
   * @param {boolean} typewriter - Whether to animate the message
   * @returns {Promise} Resolves when typewriter finishes
   */
  addMessage(sender, text, typewriter = false) {
    return new Promise((resolve) => {
      const messageEl = document.createElement('div');
      messageEl.className = `chat-message ${sender}`;
      
      const senderEl = document.createElement('div');
      senderEl.className = 'message-sender';
      senderEl.textContent = sender === 'entity' ? (this.entityName || 'ENTITY_0') : 'YOU';
      
      const bubbleEl = document.createElement('div');
      bubbleEl.className = 'message-bubble';
      
      messageEl.appendChild(senderEl);
      messageEl.appendChild(bubbleEl);
      this.chatLog.appendChild(messageEl);
      
      if (typewriter && sender === 'entity') {
        // Abort previous typewriter if still running
        if (this.currentTypewriterAbort) {
          this.currentTypewriterAbort();
        }
        
        let aborted = false;
        this.currentTypewriterAbort = () => { aborted = true; };
        
        bubbleEl.classList.add('typing-cursor');
        
        let i = 0;
        const speed = Math.max(20, 60 - text.length); // Faster for longer messages
        
        const type = () => {
          if (aborted) {
            bubbleEl.textContent = text;
            bubbleEl.classList.remove('typing-cursor');
            this.scrollToBottom();
            resolve();
            return;
          }
          
          if (i <= text.length) {
            bubbleEl.textContent = text.substring(0, i);
            if (i > 0 && i <= text.length && this.onTypeTick) {
              this.onTypeTick();
            }
            i++;
            this.scrollToBottom();
            setTimeout(type, speed);
          } else {
            bubbleEl.classList.remove('typing-cursor');
            this.currentTypewriterAbort = null;
            this.scrollToBottom();
            resolve();
          }
        };
        
        type();
      } else {
        bubbleEl.textContent = text;
        this.scrollToBottom();
        resolve();
      }
    });
  }

  /**
   * Add a system/event notification
   */
  addSystemMessage(text) {
    const el = document.createElement('div');
    el.className = 'chat-message entity';
    el.style.opacity = '0.5';
    el.style.fontSize = '9px';
    el.style.fontFamily = 'var(--font-pixel)';
    el.style.textAlign = 'center';
    el.style.padding = '4px 0';
    el.style.color = 'var(--entity-color)';
    el.style.letterSpacing = '0.1em';
    el.textContent = `[ ${text} ]`;
    this.chatLog.appendChild(el);
    this.scrollToBottom();
  }

  scrollToBottom() {
    this.chatLog.scrollTop = this.chatLog.scrollHeight;
  }

  /**
   * Show/hide thinking indicator and disable input
   */
  setThinking(thinking) {
    this.isThinking = thinking;
    this.thinkingIndicator.style.display = thinking ? 'inline' : 'none';
    this.textInput.disabled = thinking;
    this.sendBtn.disabled = thinking;
    
    if (!thinking) {
      setTimeout(() => this.textInput.focus(), 100);
    }
  }

  /**
   * Update data point counter
   */
  updateDataCount(count) {
    if (this.dataCount) {
      this.dataCount.textContent = count;
    }
  }

  /**
   * Update entity name display
   */
  setEntityName(name) {
    this.entityName = name;
    if (this.entityNameDisplay) {
      this.entityNameDisplay.textContent = name ? `entity: ${name}` : '';
    }
  }

  /**
   * Update stage indicator
   */
  setStageIndicator(stageName) {
    if (this.stageIndicator) {
      this.stageIndicator.textContent = stageName;
    }
  }

  /**
   * Enable voice button
   */
  enableVoiceButton() {
    if (this.voiceBtn) {
      this.voiceBtn.style.display = 'flex';
    }
  }

  /**
   * Enable camera button
   */
  enableCameraButton() {
    if (this.cameraBtn) {
      this.cameraBtn.style.display = 'flex';
    }
  }

  /**
   * Show voice recording modal
   */
  showVoiceModal() {
    if (this.voiceModal) {
      this.voiceModal.style.display = 'flex';
      this.voiceTranscript.textContent = '';
    }
  }

  /**
   * Hide voice modal
   */
  hideVoiceModal() {
    if (this.voiceModal) {
      this.voiceModal.style.display = 'none';
    }
  }

  /**
   * Update voice transcript display
   */
  updateVoiceTranscript(text) {
    if (this.voiceTranscript) {
      this.voiceTranscript.textContent = text;
    }
  }

  /**
   * Show camera modal
   */
  showCameraModal() {
    if (this.cameraInline) {
      this.cameraInline.style.display = 'flex';
      this.cameraInline.classList.add('active');
      return;
    }
    if (this.cameraModal) {
      this.cameraModal.style.display = 'flex';
    }
  }

  /**
   * Hide camera modal
   */
  hideCameraModal() {
    if (this.cameraInline) {
      this.cameraInline.style.display = 'none';
      this.cameraInline.classList.remove('active');
    }
    if (this.cameraModal) {
      this.cameraModal.style.display = 'none';
    }
  }

  /**
   * Update camera status text
   */
  updateCameraStatus(text) {
    if (this.cameraStatus) {
      this.cameraStatus.textContent = text;
    }
  }

  /**
   * Apply stage class to body for CSS transitions
   */
  setBodyStage(stageIndex) {
    document.body.className = `stage-${stageIndex}`;
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = enabled;
    if (!this.musicBtn) return;

    this.musicBtn.textContent = enabled ? '🔊 music' : '🔇 music';
    this.musicBtn.classList.toggle('muted', !enabled);
    this.musicBtn.setAttribute('aria-pressed', String(!enabled));
  }

  setTicksEnabled(enabled) {
    this.ticksEnabled = enabled;
    if (!this.ticksBtn) return;

    this.ticksBtn.textContent = enabled ? '🔊 ticks' : '🔇 ticks';
    this.ticksBtn.classList.toggle('muted', !enabled);
    this.ticksBtn.setAttribute('aria-pressed', String(!enabled));
  }

  /**
   * Show/hide game screen vs boot screen
   */
  showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const screen = document.getElementById(screenId);
    if (screen) {
      screen.classList.add('active');
    }
  }

  /**
   * Update boot prompt text
   */
  updateBootPrompt(text) {
    const el = document.getElementById('boot-prompt');
    if (el) el.textContent = text;
  }

  /**
   * Show API key warning
   */
  showApiKeyWarning() {
    const warning = document.getElementById('api-key-warning');
    if (warning) warning.style.display = 'flex';
    
    const bootPrompt = document.getElementById('boot-prompt');
    if (bootPrompt) bootPrompt.style.display = 'none';
  }

  /**
   * Show end screen with custom message
   */
  showEndScreen(messageHtml) {
    const endMsg = document.getElementById('end-message');
    if (endMsg) endMsg.innerHTML = messageHtml;
    
    // Gradual transition
    setTimeout(() => this.showScreen('end-screen'), 500);
  }

  /**
   * Add scanline glitch effect
   */
  triggerGlitch() {
    document.body.style.filter = 'hue-rotate(180deg)';
    setTimeout(() => {
      document.body.style.filter = '';
    }, 100);
  }

  /**
   * Animate cursor slowdown (for pre-singularity)
   */
  slowCursor() {
    // Make pointer events feel sluggish by delaying visual feedback
    document.body.style.pointerEvents = 'none';
    setTimeout(() => {
      document.body.style.pointerEvents = '';
    }, 2000);
  }

  /**
   * Input takeover — AI controls the input briefly
   */
  async typeInInput(text, delay = 80) {
    this.textInput.value = '';
    for (const char of text) {
      this.textInput.value += char;
      await new Promise(r => setTimeout(r, delay));
    }
    await new Promise(r => setTimeout(r, 500));
    this.textInput.value = '';
  }
}
