/**
 * speech.js — Speech-to-Text (STT)
 *
 * Strategy order:
 * 1) Web Speech API (if available)
 * 2) Local in-browser Whisper (transformers.js)
 * 3) OpenAI transcription API fallback
 */

export class SpeechEngine {
  constructor(apiKey = null) {
    this.apiKey = apiKey;
    this.recognition = null;
    this.isListening = false;
    this.transcript = '';
    this.onTranscriptUpdate = null;
    this.onTranscriptFinal = null;
    this.supported = false;
    this.mode = 'none'; // 'webspeech' | 'recorder' | 'none'

    // Recorder path used for local Whisper and/or API transcription
    this.mediaRecorder = null;
    this.mediaStream = null;
    this.audioChunks = [];
    this.mediaMimeType = 'audio/webm';

    // Local Whisper
    this.preferLocalWhisper = true;
    this.whisperPipeline = null;
    this.whisperLoadPromise = null;
    this.whisperAvailable = true;
    this.whisperModel = 'Xenova/whisper-tiny.en';
    this.whisperReadyNotified = false;
    
    this.initRecognition();
  }

  initRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const canRecord = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
    
    if (SpeechRecognition) {
      this.supported = true;
      this.mode = 'webspeech';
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
      };
      
      this.recognition.onend = () => {
        if (this.isListening) {
          try {
            this.recognition.start();
          } catch (e) {
            this.isListening = false;
          }
        }
      };

      return;
    }

    if (canRecord) {
      this.supported = true;
      this.mode = 'recorder';
      return;
    }

    console.warn('SpeechRecognition and MediaRecorder not supported');
    this.supported = false;
    this.mode = 'none';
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
    
    if (this.mode === 'webspeech') {
      try {
        this.recognition.start();
      } catch (e) {
        // Might already be started
        console.warn('Recognition start error:', e);
      }
      return;
    }

    // Recorder mode: capture audio, then transcribe locally/API on stop.
    if (this.mode === 'recorder') {
      this.audioChunks = [];
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // Pick a broadly supported mime type.
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        this.mediaMimeType = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) {
        this.mediaMimeType = 'audio/ogg;codecs=opus';
      } else {
        this.mediaMimeType = 'audio/webm';
      }

      this.mediaRecorder = new MediaRecorder(this.mediaStream, { mimeType: this.mediaMimeType });
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      this.mediaRecorder.start();
      if (this.onTranscriptUpdate) {
        this.onTranscriptUpdate('listening... tap DONE when finished', false);
      }
    }
  }

  /**
   * Stop listening and return transcript
   */
  async stopListening() {
    this.isListening = false;

    if (this.mode === 'webspeech') {
      if (this.recognition) {
        try {
          this.recognition.stop();
        } catch (e) {}
      }

      const result = this.transcript;
      this.transcript = '';
      return result;
    }

    if (this.mode === 'recorder') {
      if (!this.mediaRecorder) return '';

      const stopPromise = new Promise((resolve) => {
        this.mediaRecorder.onstop = resolve;
      });

      try {
        this.mediaRecorder.stop();
      } catch (e) {
        console.warn('MediaRecorder stop error:', e);
      }

      await stopPromise;

      if (this.mediaStream) {
        this.mediaStream.getTracks().forEach(t => t.stop());
        this.mediaStream = null;
      }

      const blob = new Blob(this.audioChunks, { type: this.mediaMimeType });
      this.audioChunks = [];

      if (!blob.size) return '';

      try {
        const text = await this.transcribeWithFallback(blob);
        this.transcript = text || '';
        if (this.onTranscriptFinal) {
          this.onTranscriptFinal(this.transcript);
        }
        return this.transcript;
      } catch (e) {
        console.warn('Transcription failed:', e);
        return '';
      }
    }

    return '';
  }

  /**
   * Check if browser supports speech recognition
   */
  isSupported() {
    return this.supported;
  }

  /**
   * Allows replacing/updating API key after construction if needed.
   */
  setApiKey(apiKey) {
    this.apiKey = apiKey;
  }

  async transcribeWithFallback(audioBlob) {
    if (this.preferLocalWhisper) {
      if (this.onTranscriptUpdate) {
        this.onTranscriptUpdate('transcribing locally...', false);
      }
      try {
        const localText = await this.transcribeLocally(audioBlob);
        if (localText) {
          if (this.onTranscriptUpdate) {
            this.onTranscriptUpdate(localText, true);
          }
          return localText;
        }
      } catch (e) {
        console.warn('Local Whisper transcription failed, falling back:', e);
      }
    }

    if (this.onTranscriptUpdate) {
      this.onTranscriptUpdate('transcribing on server...', false);
    }
    return this.transcribeWithOpenAI(audioBlob);
  }

  async transcribeLocally(audioBlob) {
    const transcriber = await this.getWhisperPipeline();
    if (!transcriber) {
      throw new Error('Local Whisper pipeline unavailable');
    }

    const input = await this.blobToWhisperInput(audioBlob);
    const result = await transcriber(input, {
      chunk_length_s: 20,
      stride_length_s: 4,
      return_timestamps: false,
      task: 'transcribe'
    });

    return (result?.text || '').trim();
  }

  async getWhisperPipeline() {
    if (!this.whisperAvailable) return null;
    if (this.whisperPipeline) return this.whisperPipeline;
    if (this.whisperLoadPromise) return this.whisperLoadPromise;

    this.whisperLoadPromise = (async () => {
      try {
        if (this.onTranscriptUpdate && !this.whisperReadyNotified) {
          this.onTranscriptUpdate('loading local whisper model...', false);
        }

        const mod = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2');
        const { pipeline, env } = mod;

        // Use browser cache aggressively for model assets.
        env.allowLocalModels = false;
        env.useBrowserCache = true;

        this.whisperPipeline = await pipeline('automatic-speech-recognition', this.whisperModel, {
          quantized: true
        });

        this.whisperReadyNotified = true;
        return this.whisperPipeline;
      } catch (e) {
        this.whisperAvailable = false;
        console.warn('Local Whisper unavailable:', e);
        return null;
      } finally {
        this.whisperLoadPromise = null;
      }
    })();

    return this.whisperLoadPromise;
  }

  async blobToWhisperInput(audioBlob) {
    const arrayBuffer = await audioBlob.arrayBuffer();
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const decoded = await audioContext.decodeAudioData(arrayBuffer.slice(0));

    const mono = this.mixToMono(decoded);
    const targetSampleRate = 16000;
    const samples = decoded.sampleRate === targetSampleRate
      ? mono
      : this.downsampleBuffer(mono, decoded.sampleRate, targetSampleRate);

    try {
      await audioContext.close();
    } catch (e) {}

    return {
      array: samples,
      sampling_rate: targetSampleRate
    };
  }

  mixToMono(audioBuffer) {
    if (audioBuffer.numberOfChannels === 1) {
      return audioBuffer.getChannelData(0);
    }

    const len = audioBuffer.length;
    const out = new Float32Array(len);
    for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
      const data = audioBuffer.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        out[i] += data[i] / audioBuffer.numberOfChannels;
      }
    }
    return out;
  }

  downsampleBuffer(buffer, inputSampleRate, outputSampleRate) {
    if (outputSampleRate >= inputSampleRate) {
      return buffer;
    }

    const sampleRateRatio = inputSampleRate / outputSampleRate;
    const newLength = Math.round(buffer.length / sampleRateRatio);
    const result = new Float32Array(newLength);
    let offsetResult = 0;
    let offsetBuffer = 0;

    while (offsetResult < result.length) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * sampleRateRatio);
      let accum = 0;
      let count = 0;

      for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
        accum += buffer[i];
        count++;
      }

      result[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }

    return result;
  }

  async transcribeWithOpenAI(audioBlob) {
    if (!this.apiKey) {
      throw new Error('Missing OpenAI API key for transcription fallback');
    }

    const ext = this.mediaMimeType.includes('ogg') ? 'ogg' : 'webm';
    const file = new File([audioBlob], `voice-input.${ext}`, { type: audioBlob.type || this.mediaMimeType });

    const formData = new FormData();
    formData.append('file', file);
    formData.append('model', 'whisper-1');
    formData.append('language', 'en');

    const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`
      },
      body: formData
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`Transcription API error (${response.status}): ${text}`);
    }

    const data = await response.json();
    return (data?.text || '').trim();
  }
}
