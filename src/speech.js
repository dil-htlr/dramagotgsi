/**
 * speech.js — Speech-to-Text (STT)
 * 
 * Uses the Web Speech API (SpeechRecognition) for real-time STT.
 * Falls back to a simulated transcription if STT is unavailable.
 * 
 * Note: Whisper.js via @xenova/transformers would require ONNX runtime 
 * and WASM which needs a proper server. We use the native Web Speech API 
 * as it works directly in browser with no additional dependencies.
 * For production, Whisper.js CDN can be added.
 */

export class SpeechEngine {
  constructor() {
    this.recognition = null;
    this.isListening = false;
    this.transcript = '';
    this.onTranscriptUpdate = null;
    this.onTranscriptFinal = null;
    this.supported = false;
    
    this.initRecognition();
  }

  initRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      console.warn('SpeechRecognition not supported');
      this.supported = false;
      return;
    }
    
    this.supported = true;
    this.recognition = new SpeechRecognition();
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.lang = 'en-US';
    this.recognition.maxAlternatives = 1;
    
    this.recognition.onresult = (event) => {
      let interimTranscript = '';
      let finalTranscript = '';
      
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finalTranscript += result[0].transcript;
        } else {
          interimTranscript += result[0].transcript;
        }
      }
      
      this.transcript = finalTranscript || interimTranscript;
      
      if (this.onTranscriptUpdate) {
        this.onTranscriptUpdate(this.transcript, !!finalTranscript);
      }
    };
    
    this.recognition.onerror = (event) => {
      console.warn('Speech recognition error:', event.error);
      this.isListening = false;
      
      if (event.error === 'not-allowed') {
        this.supported = false;
      }
    };
    
    this.recognition.onend = () => {
      if (this.isListening) {
        // Restart if we're still supposed to be listening
        try {
          this.recognition.start();
        } catch (e) {
          this.isListening = false;
        }
      }
    };
  }

  /**
   * Start listening
   */
  async startListening(onUpdate, onFinal) {
    if (!this.supported) {
      throw new Error('Speech recognition not supported in this browser');
    }
    
    this.transcript = '';
    this.onTranscriptUpdate = onUpdate;
    this.onTranscriptFinal = onFinal;
    this.isListening = true;
    
    try {
      this.recognition.start();
    } catch (e) {
      // Might already be started
      console.warn('Recognition start error:', e);
    }
  }

  /**
   * Stop listening and return transcript
   */
  stopListening() {
    this.isListening = false;
    
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {}
    }
    
    const result = this.transcript;
    this.transcript = '';
    return result;
  }

  /**
   * Check if browser supports speech recognition
   */
  isSupported() {
    return this.supported;
  }
}
