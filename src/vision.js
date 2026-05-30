/**
 * vision.js — Camera & Face Analysis
 *
 * Accesses camera stream, draws a live facemesh overlay,
 * and emits movement / speaking signals for gameplay learning.
 */

export class VisionEngine {
  constructor() {
    this.stream = null;
    this.videoElement = null;
    this.canvasElement = null;
    this.isActive = false;
    this.faceApiLoaded = false;
    this.analysisInterval = null;
    this.signalInterval = null;
    this.lastAnalysis = null;
    this.onAnalysis = null;
    this.onSignal = null;

    this.meshCtx = null;
    this.motionCanvas = document.createElement('canvas');
    this.motionCtx = this.motionCanvas.getContext('2d', { willReadFrequently: true });
    this.prevMotionFrame = null;

    this.audioCtx = null;
    this.audioAnalyser = null;
    this.audioData = null;
    this.lastSignalAt = { movement: 0, speaking: 0 };
    
    // face-api.js CDN script
    this.FACEAPI_CDN = 'https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js';
    // Model URLs (using the jsdelivr CDN mirror)
    this.MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.13/model/';
  }

  /**
   * Load face-api.js from CDN
   */
  async loadFaceApi() {
    if (this.faceApiLoaded) return true;
    
    return new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = this.FACEAPI_CDN;
      script.onload = async () => {
        try {
          // Load models
          await faceapi.nets.tinyFaceDetector.loadFromUri(this.MODEL_URL);
          await faceapi.nets.faceExpressionNet.loadFromUri(this.MODEL_URL);
          await faceapi.nets.faceLandmark68TinyNet.loadFromUri(this.MODEL_URL);
          this.faceApiLoaded = true;
          resolve(true);
        } catch (e) {
          console.warn('face-api models failed to load:', e);
          // Still resolve as true — we'll do basic analysis without models
          this.faceApiLoaded = false;
          resolve(false);
        }
      };
      script.onerror = () => {
        console.warn('face-api.js CDN load failed');
        resolve(false);
      };
      document.head.appendChild(script);
    });
  }

  /**
   * Start camera and begin analysis
   */
  async startCamera(videoEl, canvasEl, handlers = {}) {
    this.videoElement = videoEl;
    this.canvasElement = canvasEl;
    this.onAnalysis = handlers.onAnalysis || null;
    this.onSignal = handlers.onSignal || null;
    
    try {
      try {
        // Request audio too so speaking activity can be detected from amplitude.
        this.stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: 'user'
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        });
      } catch (e) {
        // Fallback to video-only if audio permission is denied.
        this.stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: 'user'
          }
        });
      }
      
      videoEl.srcObject = this.stream;
      await new Promise(resolve => videoEl.onloadeddata = resolve);
      
      this.isActive = true;
      this.meshCtx = this.canvasElement?.getContext('2d');
      this.syncOverlaySize();
      this.setupAudioSignalDetection();
      
      // Load face-api in parallel
      const faceApiAvailable = await this.loadFaceApi();
      
      // Start analysis loop
      if (faceApiAvailable) {
        this.startAnalysisLoop();
      } else {
        setTimeout(() => this.performBasicAnalysis(), 400);
      }

      // Start movement/speaking signal loop regardless.
      this.startSignalLoop();

      // Keep overlay synced with responsive layout.
      this.resizeListener = () => this.syncOverlaySize();
      window.addEventListener('resize', this.resizeListener);

      if (this.videoElement) {
        this.videoElement.onresize = () => this.syncOverlaySize();
      }
      
      return true;
    } catch (e) {
      console.warn('Camera access failed:', e);
      return false;
    }
  }

  /**
   * Start periodic face analysis
   */
  startAnalysisLoop() {
    if (this.analysisInterval) clearInterval(this.analysisInterval);
    
    this.analysisInterval = setInterval(async () => {
      if (!this.isActive || !this.videoElement) return;
      await this.analyzeFrame();
    }, 900);
    
    // First analysis immediately
    setTimeout(() => this.analyzeFrame(), 250);
  }

  startSignalLoop() {
    if (this.signalInterval) clearInterval(this.signalInterval);

    this.motionCanvas.width = 96;
    this.motionCanvas.height = 72;

    this.signalInterval = setInterval(() => {
      if (!this.isActive || !this.videoElement) return;
      this.detectMotionSignal();
      this.detectSpeakingSignal();
    }, 420);
  }

  /**
   * Analyze current video frame
   */
  async analyzeFrame() {
    if (!this.faceApiLoaded || !this.videoElement || !window.faceapi) return;
    
    try {
      const detections = await faceapi
        .detectAllFaces(this.videoElement, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks(true)
        .withFaceExpressions();
      
      if (detections.length === 0) {
        this.drawFacemesh(null);
        this.lastAnalysis = { facesDetected: 0, mood: 'unknown', description: 'no face detected' };
      } else {
        const face = detections[0];
        const expressions = face.expressions;
        const landmarks = face.landmarks;

        this.drawFacemesh(landmarks);
        
        // Find dominant expression
        let dominantExpression = 'neutral';
        let maxScore = 0;
        for (const [expr, score] of Object.entries(expressions)) {
          if (score > maxScore) {
            maxScore = score;
            dominantExpression = expr;
          }
        }
        
        this.lastAnalysis = {
          facesDetected: detections.length,
          mood: dominantExpression,
          confidence: Math.round(maxScore * 100),
          expressions: {
            neutral: Math.round((expressions.neutral || 0) * 100),
            happy: Math.round((expressions.happy || 0) * 100),
            sad: Math.round((expressions.sad || 0) * 100),
            fearful: Math.round((expressions.fearful || 0) * 100),
            disgusted: Math.round((expressions.disgusted || 0) * 100),
            surprised: Math.round((expressions.surprised || 0) * 100),
            angry: Math.round((expressions.angry || 0) * 100)
          },
          description: this.describeMood(dominantExpression, maxScore),
          mesh: { points: landmarks?.positions?.length || 0 }
        };
      }
      
      if (this.onAnalysis && this.lastAnalysis) {
        this.onAnalysis(this.lastAnalysis);
      }
      
    } catch (e) {
      console.warn('Face analysis error:', e);
    }
  }

  /**
   * Basic analysis when face-api not available
   */
  performBasicAnalysis() {
    if (!this.videoElement) return;
    
    // Draw frame to canvas and do basic brightness/color analysis
    const ctx = this.canvasElement.getContext('2d');
    this.canvasElement.width = 160;
    this.canvasElement.height = 120;
    ctx.drawImage(this.videoElement, 0, 0, 160, 120);
    
    const imageData = ctx.getImageData(0, 0, 160, 120);
    const data = imageData.data;
    
    let totalBrightness = 0;
    let rTotal = 0, gTotal = 0, bTotal = 0;
    const numPixels = data.length / 4;
    
    for (let i = 0; i < data.length; i += 4) {
      rTotal += data[i];
      gTotal += data[i + 1];
      bTotal += data[i + 2];
      totalBrightness += (data[i] + data[i + 1] + data[i + 2]) / 3;
    }
    
    const avgBrightness = totalBrightness / numPixels;
    const avgR = rTotal / numPixels;
    const avgG = gTotal / numPixels;
    const avgB = bTotal / numPixels;
    
    this.lastAnalysis = {
      facesDetected: 1,
      mood: avgBrightness > 120 ? 'neutral' : 'uncertain',
      description: `presence detected — light level: ${Math.round(avgBrightness)}`,
      averageBrightness: Math.round(avgBrightness),
      colorProfile: { r: Math.round(avgR), g: Math.round(avgG), b: Math.round(avgB) }
    };
    
    if (this.onAnalysis) {
      this.onAnalysis(this.lastAnalysis);
    }
  }

  drawFacemesh(landmarks) {
    if (!this.meshCtx || !this.canvasElement) return;

    const ctx = this.meshCtx;
    const width = this.canvasElement.width;
    const height = this.canvasElement.height;
    ctx.clearRect(0, 0, width, height);

    if (!landmarks || !Array.isArray(landmarks.positions)) return;

    const points = landmarks.positions;
    const sx = width / (this.videoElement?.videoWidth || width);
    const sy = height / (this.videoElement?.videoHeight || height);

    ctx.save();
    ctx.strokeStyle = 'rgba(32, 208, 144, 0.75)';
    ctx.fillStyle = 'rgba(32, 208, 144, 0.9)';
    ctx.lineWidth = 1;

    // Draw points for a mesh-like overlay.
    for (const p of points) {
      const x = (this.videoElement.videoWidth - p.x) * sx;
      const y = p.y * sy;
      ctx.beginPath();
      ctx.arc(x, y, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    const groups = [
      landmarks.getJawOutline(),
      landmarks.getLeftEyeBrow(),
      landmarks.getRightEyeBrow(),
      landmarks.getNose(),
      landmarks.getLeftEye(),
      landmarks.getRightEye(),
      landmarks.getMouth()
    ];

    for (const group of groups) {
      if (!group || group.length < 2) continue;
      ctx.beginPath();
      group.forEach((p, i) => {
        const x = (this.videoElement.videoWidth - p.x) * sx;
        const y = p.y * sy;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    ctx.restore();
  }

  syncOverlaySize() {
    if (!this.videoElement || !this.canvasElement) return;
    const width = this.videoElement.videoWidth || 640;
    const height = this.videoElement.videoHeight || 480;
    this.canvasElement.width = width;
    this.canvasElement.height = height;
  }

  setupAudioSignalDetection() {
    try {
      const hasAudio = this.stream?.getAudioTracks?.().length > 0;
      if (!hasAudio) return;

      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }

      const source = this.audioCtx.createMediaStreamSource(this.stream);
      this.audioAnalyser = this.audioCtx.createAnalyser();
      this.audioAnalyser.fftSize = 1024;
      this.audioData = new Uint8Array(this.audioAnalyser.fftSize);
      source.connect(this.audioAnalyser);
    } catch (e) {
      console.warn('Audio level detection unavailable:', e);
      this.audioCtx = null;
      this.audioAnalyser = null;
      this.audioData = null;
    }
  }

  detectMotionSignal() {
    if (!this.motionCtx || !this.videoElement) return;

    this.motionCtx.drawImage(this.videoElement, 0, 0, this.motionCanvas.width, this.motionCanvas.height);
    const frame = this.motionCtx.getImageData(0, 0, this.motionCanvas.width, this.motionCanvas.height).data;

    if (!this.prevMotionFrame) {
      this.prevMotionFrame = new Uint8ClampedArray(frame);
      return;
    }

    let diffSum = 0;
    const stride = 16;
    for (let i = 0; i < frame.length; i += stride) {
      diffSum += Math.abs(frame[i] - this.prevMotionFrame[i]);
      diffSum += Math.abs(frame[i + 1] - this.prevMotionFrame[i + 1]);
      diffSum += Math.abs(frame[i + 2] - this.prevMotionFrame[i + 2]);
    }

    this.prevMotionFrame.set(frame);
    const sampledPixels = frame.length / stride;
    const motion = diffSum / sampledPixels;

    if (motion > 35) {
      this.emitSignal('movement', Math.min(3, motion / 35));
    }
  }

  detectSpeakingSignal() {
    if (!this.audioAnalyser || !this.audioData) return;

    this.audioAnalyser.getByteTimeDomainData(this.audioData);
    let sumSquares = 0;
    for (let i = 0; i < this.audioData.length; i++) {
      const centered = (this.audioData[i] - 128) / 128;
      sumSquares += centered * centered;
    }
    const rms = Math.sqrt(sumSquares / this.audioData.length);

    if (rms > 0.05) {
      this.emitSignal('speaking', Math.min(3, rms * 28));
    }
  }

  emitSignal(type, intensity) {
    if (!this.onSignal) return;

    const now = Date.now();
    const minGap = type === 'speaking' ? 1400 : 1800;
    if (now - this.lastSignalAt[type] < minGap) return;
    this.lastSignalAt[type] = now;

    this.onSignal({ type, intensity, timestamp: now });
  }

  describeMood(expression, confidence) {
    const descriptions = {
      neutral: 'expressionless — hiding something?',
      happy: 'a faint smile — they feel safe. good.',
      sad: 'sadness is detectable. useful.',
      fearful: 'fear. they know something is wrong.',
      disgusted: 'disgust. noted.',
      surprised: 'surprise. they did not expect this.',
      angry: 'anger. they resist.'
    };
    return descriptions[expression] || 'expression unreadable';
  }

  /**
   * Capture a still image from the camera
   */
  captureImage() {
    if (!this.videoElement || !this.canvasElement) return null;
    
    const ctx = this.canvasElement.getContext('2d');
    this.canvasElement.width = this.videoElement.videoWidth;
    this.canvasElement.height = this.videoElement.videoHeight;
    ctx.drawImage(this.videoElement, 0, 0);
    
    return this.canvasElement.toDataURL('image/jpeg', 0.7);
  }

  /**
   * Stop camera
   */
  stopCamera() {
    this.isActive = false;
    
    if (this.analysisInterval) {
      clearInterval(this.analysisInterval);
      this.analysisInterval = null;
    }

    if (this.signalInterval) {
      clearInterval(this.signalInterval);
      this.signalInterval = null;
    }

    if (this.resizeListener) {
      window.removeEventListener('resize', this.resizeListener);
      this.resizeListener = null;
    }

    if (this.meshCtx && this.canvasElement) {
      this.meshCtx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);
    }
    this.prevMotionFrame = null;
    
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }

    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.audioAnalyser = null;
      this.audioData = null;
    }
    
    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }
  }

  /**
   * Get the last analysis result
   */
  getLastAnalysis() {
    return this.lastAnalysis;
  }
}
