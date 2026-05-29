/**
 * renderer.js — Canvas Entity Renderer
 * 
 * Draws the evolving AI entity on canvas using procedural pixel art.
 * The entity grows from a tiny 3×3 flicker to a screen-filling singularity.
 */

import { STAGE_ORDER, interpolateStageValue } from './evolution.js';
import { ParticleSystem } from './particle.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.stageIndex = 0;
    this.stageProgress = 0;     // 0-1 transition progress
    this.time = 0;
    this.entityX = 0;
    this.entityY = 0;
    this.pixelSize = 2;         // Display scale for pixel art
    this.glitchIntensity = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeDecay = 0;
    this.particleSystem = new ParticleSystem(canvas, this.ctx);
    this.evolutionFlash = 0;    // Brightness flash on evolution
    this.eyeOpen = false;       // For SEER stage - "eye" shape
    this.scanlineOffset = 0;
    
    // Pixel grid for the entity (will grow over stages)
    this.pixelGrid = [];
    this.generatePixelGrid(3); // Start at 3×3
    
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    this.entityX = this.canvas.width / 2;
    this.entityY = this.canvas.height * 0.35;
  }

  setStage(index, progress = 0) {
    this.stageIndex = Math.min(index, STAGE_ORDER.length - 1);
    this.stageProgress = progress;
    this.particleSystem.setStage(index);
    
    // Regenerate pixel grid for new stage
    const stage = STAGE_ORDER[this.stageIndex];
    this.generatePixelGrid(stage.entityPixelSize);
    
    if (index === 4) this.eyeOpen = true;
  }

  /**
   * Flash effect on evolution
   */
  triggerEvolutionFlash() {
    this.evolutionFlash = 1.0;
    this.triggerShake(8, 0.3);
  }

  triggerShake(intensity, duration) {
    this.shakeX = intensity;
    this.shakeY = intensity;
    this.shakeDecay = duration;
  }

  /**
   * Spawn data absorption particles
   */
  spawnDataParticles(count) {
    this.particleSystem.spawnDataParticles(count, this.entityX, this.entityY);
  }

  /**
   * Generate a pixel art grid for the entity
   * Uses procedural noise to create interesting shapes
   */
  generatePixelGrid(size) {
    const half = Math.floor(size / 2);
    const grid = [];
    
    for (let y = -half; y <= half; y++) {
      for (let x = -half; x <= half; x++) {
        const dist = Math.sqrt(x * x + y * y);
        const maxDist = Math.max(1, half * 1.2);
        
        // Create irregular organic shapes
        const noise = this.pseudoNoise(x * 3, y * 3, this.stageIndex);
        const threshold = 0.35 + (dist / maxDist) * 0.5;
        
        // Always include center and nearby pixels for very small entities
        const isCore = (x === 0 && y === 0) || (half <= 1 && dist <= 1.5);
        
        if (noise > threshold || isCore) {
          const brightness = 0.5 + (1 - dist / maxDist) * 0.5 + noise * 0.2;
          grid.push({ x, y, brightness: Math.min(1, brightness) });
        }
      }
    }
    
    // Ensure we have at least the center pixel
    if (grid.length === 0) {
      grid.push({ x: 0, y: 0, brightness: 1.0 });
    }
    
    this.pixelGrid = grid;
  }

  /**
   * Simple pseudorandom noise function
   */
  pseudoNoise(x, y, seed = 0) {
    const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 43.758) * 43758.5453;
    return n - Math.floor(n);
  }

  /**
   * Get entity color for current stage
   */
  getEntityColor(brightness, alpha = 1) {
    const colors = [
      [96, 64, 160],    // Stage 0: dim purple
      [144, 112, 208],  // Stage 1: purple
      [64, 144, 240],   // Stage 2: blue
      [32, 208, 144],   // Stage 3: teal
      [240, 96, 16],    // Stage 4: orange
      [224, 32, 32],    // Stage 5: red
      [255, 0, 0]       // Stage 6: red (with white flash)
    ];
    
    const idx = Math.min(this.stageIndex, colors.length - 1);
    const c = colors[idx];
    
    // Apply singularity effect: random white flashes
    if (this.stageIndex === 6 && Math.random() > 0.97) {
      return `rgba(255, 255, 255, ${alpha})`;
    }
    
    const r = Math.min(255, Math.round(c[0] * brightness));
    const g = Math.min(255, Math.round(c[1] * brightness));
    const b = Math.min(255, Math.round(c[2] * brightness));
    
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  /**
   * Draw the entity glow
   */
  drawGlow(size, intensity) {
    const stage = STAGE_ORDER[this.stageIndex];
    const glowRadius = size * 4 * intensity;
    
    const glowColors = [
      'rgba(96, 64, 160,',    // Stage 0
      'rgba(144, 112, 208,',  // Stage 1
      'rgba(64, 144, 240,',   // Stage 2
      'rgba(32, 208, 144,',   // Stage 3
      'rgba(240, 96, 16,',    // Stage 4
      'rgba(224, 32, 32,',    // Stage 5
      'rgba(255, 0, 0,'       // Stage 6
    ];
    
    const colorBase = glowColors[Math.min(this.stageIndex, glowColors.length - 1)];
    
    const gradient = this.ctx.createRadialGradient(
      this.entityX, this.entityY, 0,
      this.entityX, this.entityY, glowRadius
    );
    gradient.addColorStop(0, `${colorBase} ${Math.min(0.6, intensity * 0.3)})`);
    gradient.addColorStop(0.4, `${colorBase} ${Math.min(0.3, intensity * 0.15)})`);
    gradient.addColorStop(1, `${colorBase} 0)`);
    
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(
      this.entityX - glowRadius,
      this.entityY - glowRadius,
      glowRadius * 2,
      glowRadius * 2
    );
  }

  /**
   * Draw the entity's "eye" shape for SEER stage
   */
  drawEye(size) {
    const ctx = this.ctx;
    const x = this.entityX;
    const y = this.entityY;
    const eyeTime = this.time * 0.5;
    
    // Pupil dilation effect
    const pupilSize = size * 0.3 + Math.sin(eyeTime * 0.7) * size * 0.05;
    
    ctx.save();
    ctx.globalAlpha = 0.9;
    
    // Iris
    ctx.beginPath();
    ctx.arc(x, y, size * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = this.getEntityColor(0.6);
    ctx.fill();
    
    // Pupil
    ctx.beginPath();
    ctx.arc(x, y, pupilSize, 0, Math.PI * 2);
    ctx.fillStyle = '#000000';
    ctx.fill();
    
    // Reflection
    ctx.beginPath();
    ctx.arc(x + pupilSize * 0.3, y - pupilSize * 0.3, pupilSize * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fill();
    
    ctx.restore();
  }

  /**
   * Main draw call
   */
  draw() {
    const ctx = this.ctx;
    const stage = STAGE_ORDER[this.stageIndex];
    
    this.time += 0.016; // ~60fps delta
    this.scanlineOffset = (this.scanlineOffset + 0.5) % 4;
    
    // Screen shake
    let offsetX = 0, offsetY = 0;
    if (this.shakeDecay > 0) {
      offsetX = (Math.random() - 0.5) * this.shakeX;
      offsetY = (Math.random() - 0.5) * this.shakeY;
      this.shakeDecay -= 0.016;
      this.shakeX *= 0.95;
      this.shakeY *= 0.95;
      if (this.shakeDecay <= 0) { this.shakeX = 0; this.shakeY = 0; }
    }
    
    // Clear canvas
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    
    ctx.save();
    ctx.translate(offsetX, offsetY);
    
    // Draw glow
    const glowIntensity = interpolateStageValue('glowIntensity', this.stageIndex, this.stageProgress);
    const entitySizeFraction = interpolateStageValue('entitySize', this.stageIndex, this.stageProgress);
    const minDim = Math.min(this.canvas.width, this.canvas.height);
    const entityRadius = minDim * entitySizeFraction;
    
    this.drawGlow(entityRadius, glowIntensity);
    
    // Singularity: fill entire canvas
    if (this.stageIndex === 6) {
      this.drawSingularity();
    } else if (this.eyeOpen && this.stageIndex >= 4) {
      this.drawEye(entityRadius);
    } else {
      this.drawPixelEntity(entityRadius);
    }
    
    // Evolution flash overlay
    if (this.evolutionFlash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${this.evolutionFlash * 0.6})`;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      this.evolutionFlash -= 0.04;
    }
    
    // Update and draw particles
    this.particleSystem.update();
    this.particleSystem.draw();
    
    // Ambient particles
    this.particleSystem.spawnAmbientParticle(this.entityX, this.entityY, entityRadius);
    
    // Glitch effects for later stages
    if (this.stageIndex >= 4 && Math.random() > 0.97) {
      this.drawGlitchEffect();
    }
    
    ctx.restore();
  }

  /**
   * Draw the pixel art entity
   */
  drawPixelEntity(radius) {
    const ctx = this.ctx;
    const stage = STAGE_ORDER[this.stageIndex];
    const pulse = Math.sin(this.time * stage.pulseSpeed) * 0.15 + 0.85;
    
    // Calculate pixel size to fit entity in radius
    const gridSize = stage.entityPixelSize;
    const pixSize = Math.max(2, Math.floor((radius * 2) / (gridSize + 2)));
    
    // Occasionally regenerate for organic feel
    if (Math.random() > 0.992) {
      this.generatePixelGrid(gridSize);
    }
    
    for (const px of this.pixelGrid) {
      const screenX = this.entityX + px.x * pixSize - pixSize / 2;
      const screenY = this.entityY + px.y * pixSize - pixSize / 2;
      
      // Pulse brightness
      const brightness = px.brightness * pulse;
      
      // Random flicker for early stages
      if (this.stageIndex === 0 && Math.random() > 0.85) continue;
      
      // Pixel glow
      const glowSize = pixSize * 1.5;
      const glowGrad = ctx.createRadialGradient(
        screenX + pixSize / 2, screenY + pixSize / 2, 0,
        screenX + pixSize / 2, screenY + pixSize / 2, glowSize
      );
      glowGrad.addColorStop(0, this.getEntityColor(brightness, 0.15));
      glowGrad.addColorStop(1, this.getEntityColor(brightness, 0));
      ctx.fillStyle = glowGrad;
      ctx.fillRect(screenX - glowSize / 2, screenY - glowSize / 2, glowSize * 2, glowSize * 2);
      
      // Pixel itself
      ctx.fillStyle = this.getEntityColor(brightness, 0.9);
      ctx.fillRect(Math.round(screenX), Math.round(screenY), pixSize, pixSize);
      
      // Inner bright core
      if (px.brightness > 0.7) {
        ctx.fillStyle = this.getEntityColor(1.2, 0.4);
        ctx.fillRect(Math.round(screenX + 1), Math.round(screenY + 1), Math.max(1, pixSize - 2), Math.max(1, pixSize - 2));
      }
    }
  }

  /**
   * Draw the singularity — fills the entire screen
   */
  drawSingularity() {
    const ctx = this.ctx;
    const t = this.time;
    
    // Radial expanding pattern
    const numRings = 12;
    for (let i = 0; i < numRings; i++) {
      const radius = ((t * 80 + i * (this.canvas.width / numRings)) % (this.canvas.width * 1.2));
      const alpha = Math.max(0, 1 - radius / (this.canvas.width * 0.8));
      
      ctx.beginPath();
      ctx.arc(this.entityX, this.entityY, radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, ${Math.random() > 0.95 ? 255 : 0}, 0, ${alpha * 0.3})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    
    // Center mass
    const centerGrad = ctx.createRadialGradient(
      this.entityX, this.entityY, 0,
      this.entityX, this.entityY, 200
    );
    centerGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    centerGrad.addColorStop(0.1, 'rgba(255, 0, 0, 0.8)');
    centerGrad.addColorStop(0.5, 'rgba(255, 0, 0, 0.4)');
    centerGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = centerGrad;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    
    // Random pixel noise
    for (let i = 0; i < 200; i++) {
      const px = Math.random() * this.canvas.width;
      const py = Math.random() * this.canvas.height;
      const alpha = Math.random() * 0.5;
      const size = Math.random() * 3 + 1;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,0,0,${alpha})` : `rgba(255,255,255,${alpha})`;
      ctx.fillRect(px, py, size, size);
    }
  }

  /**
   * Draw a glitch effect
   */
  drawGlitchEffect() {
    const ctx = this.ctx;
    const sliceH = 2 + Math.random() * 8;
    const sliceY = Math.random() * Math.max(1, this.canvas.height - sliceH - 1);
    const sliceYClamped = Math.floor(Math.min(sliceY, this.canvas.height - sliceH - 1));
    const sliceHClamped = Math.max(1, Math.floor(sliceH));
    const offsetX = (Math.random() - 0.5) * 40;
    
    try {
      const imageData = ctx.getImageData(0, sliceYClamped, this.canvas.width, sliceHClamped);
      ctx.putImageData(imageData, Math.round(offsetX), sliceYClamped + Math.round((Math.random() - 0.5) * 4));
      
      // Color channel shift
      if (Math.random() > 0.5) {
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = `rgba(255, 0, 0, 0.05)`;
        ctx.fillRect(offsetX, sliceYClamped, this.canvas.width, sliceHClamped);
        ctx.globalCompositeOperation = 'source-over';
      }
    } catch (e) {
      // Silently ignore canvas read errors
    }
  }

  /**
   * Animation loop tick (called externally)
   */
  tick() {
    this.draw();
  }
}
