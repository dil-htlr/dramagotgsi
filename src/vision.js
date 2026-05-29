/**
 * vision.js — Camera & Face Analysis
 * 
 * Accesses the camera, captures frames, and analyzes facial expressions
 * using face-api.js loaded from CDN.
 * 
 * face-api.js models are loaded from a CDN and run entirely in-browser.
 */

export class VisionEngine {
  constructor() {
    this.stream = null;
    this.videoElement = null;
    this.canvasElement = null;
    this.isActive = false;
    this.faceApiLoaded = false;
    this.analysisInterval = null;
    this.lastAnalysis = null;
    this.onAnalysis = null;
    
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
  async startCamera(videoEl, canvasEl, onAnalysis) {
    this.videoElement = videoEl;
    this.canvasElement = canvasEl;
    this.onAnalysis = onAnalysis;
    
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user'
        }
      });
      
      videoEl.srcObject = this.stream;
      await new Promise(resolve => videoEl.onloadeddata = resolve);
      
      this.isActive = true;
      
      // Load face-api in parallel
      const faceApiAvailable = await this.loadFaceApi();
      
      // Start analysis loop
      if (faceApiAvailable) {
        this.startAnalysisLoop();
      } else {
        // Provide basic analysis without face-api
        setTimeout(() => this.performBasicAnalysis(), 2000);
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
    }, 2000);
    
    // First analysis immediately
    setTimeout(() => this.analyzeFrame(), 500);
  }

  /**
   * Analyze current video frame
   */
  async analyzeFrame() {
    if (!this.faceApiLoaded || !this.videoElement || !window.faceapi) return;
    
    try {
      const detections = await faceapi
        .detectAllFaces(this.videoElement, new faceapi.TinyFaceDetectorOptions())
        .withFaceExpressions();
      
      if (detections.length === 0) {
        this.lastAnalysis = { facesDetected: 0, mood: 'unknown', description: 'no face detected' };
      } else {
        const face = detections[0];
        const expressions = face.expressions;
        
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
          description: this.describeMood(dominantExpression, maxScore)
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
    
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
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
