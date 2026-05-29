/**
 * particle.js — Particle System
 * 
 * Data particles that float toward the entity when it receives information.
 * Particles change appearance based on evolution stage.
 */

export class ParticleSystem {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.particles = [];
    this.stageIndex = 0;
  }

  setStage(index) {
    this.stageIndex = index;
  }

  /**
   * Spawn particles emanating outward then being absorbed
   * @param {number} count - Number of particles to spawn
   * @param {number} entityX - Entity center X
   * @param {number} entityY - Entity center Y
   */
  spawnDataParticles(count, entityX, entityY) {
    const colors = [
      ['#6040a0', '#8060c0'],   // Stage 0: dim purple
      ['#9070d0', '#b090f0'],   // Stage 1: purple
      ['#4090f0', '#60b0ff'],   // Stage 2: blue
      ['#20d090', '#40f0b0'],   // Stage 3: teal
      ['#f06010', '#ff8030'],   // Stage 4: orange
      ['#e02020', '#ff4040'],   // Stage 5: red
      ['#ff0000', '#ffffff']    // Stage 6: red/white
    ];
    
    const stageColors = colors[Math.min(this.stageIndex, colors.length - 1)];
    
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spread = 80 + Math.random() * 120;
      const startX = entityX + Math.cos(angle) * spread;
      const startY = entityY + Math.sin(angle) * spread;
      // Control point for arc movement (perpendicular offset)
      const ctrlX = (startX + entityX) / 2 + (Math.random() - 0.5) * 60;
      const ctrlY = (startY + entityY) / 2 + (Math.random() - 0.5) * 60;
      
      this.particles.push({
        x: startX,
        y: startY,
        startX,
        startY,
        ctrlX,
        ctrlY,
        targetX: entityX,
        targetY: entityY,
        size: 1 + Math.random() * 2,
        color: stageColors[Math.floor(Math.random() * stageColors.length)],
        alpha: 0.8 + Math.random() * 0.2,
        speed: 0.018 + Math.random() * 0.025,
        progress: 0,
        shape: this.getParticleShape(),
        trail: []
      });
    }
  }

  /**
   * Spawn ambient floating particles
   */
  spawnAmbientParticle(entityX, entityY, stageScale) {
    if (Math.random() > 0.3) return;
    
    const side = Math.floor(Math.random() * 4);
    let x, y;
    
    switch (side) {
      case 0: x = Math.random() * this.canvas.width; y = 0; break;
      case 1: x = this.canvas.width; y = Math.random() * this.canvas.height; break;
      case 2: x = Math.random() * this.canvas.width; y = this.canvas.height; break;
      default: x = 0; y = Math.random() * this.canvas.height; break;
    }
    
    const colors = ['#2a1f3d', '#3a2a5a', '#4a3a7a'];
    
    this.particles.push({
      x,
      y,
      targetX: entityX,
      targetY: entityY,
      size: 0.5 + Math.random() * 1,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 0.3 + Math.random() * 0.3,
      speed: 0.004 + Math.random() * 0.008,
      progress: 0,
      shape: 'dot',
      trail: [],
      ambient: true
    });
  }

  getParticleShape() {
    const shapes = ['dot', 'square', 'cross', 'diamond'];
    // Higher stages use more complex shapes
    const maxShape = Math.min(this.stageIndex, shapes.length - 1);
    return shapes[Math.floor(Math.random() * (maxShape + 1))];
  }

  update() {
    this.particles = this.particles.filter(p => p.alpha > 0.01);
    
    for (const p of this.particles) {
      // Store trail position before moving
      p.trail.push({ x: p.x, y: p.y, alpha: p.alpha });
      if (p.trail.length > 6) p.trail.shift();
      
      // Advance progress
      p.progress = Math.min(1, p.progress + p.speed);
      const t = p.progress;
      
      if (p.startX !== undefined) {
        // Quadratic Bezier curve movement for data particles
        const inv = 1 - t;
        p.x = inv * inv * p.startX + 2 * inv * t * p.ctrlX + t * t * p.targetX;
        p.y = inv * inv * p.startY + 2 * inv * t * p.ctrlY + t * t * p.targetY;
      } else {
        // Simple lerp for ambient particles
        p.x += (p.targetX - p.x) * p.speed * 2;
        p.y += (p.targetY - p.y) * p.speed * 2;
      }
      
      // Fade out as it approaches target
      if (t > 0.8) {
        p.alpha -= 0.04;
      } else if (t > 0.95) {
        p.alpha -= 0.1;
      }
    }
  }

  draw() {
    for (const p of this.particles) {
      // Draw trail
      for (let i = 0; i < p.trail.length; i++) {
        const tr = p.trail[i];
        const trAlpha = (p.alpha * (i / p.trail.length)) * 0.3;
        this.drawShape(tr.x, tr.y, p.size * 0.5, p.color, trAlpha, 'dot');
      }
      
      // Draw particle
      this.drawShape(p.x, p.y, p.size, p.color, p.alpha, p.shape);
    }
  }

  drawShape(x, y, size, color, alpha, shape) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    
    const px = Math.round(x);
    const py = Math.round(y);
    const s = Math.max(1, Math.round(size));
    
    switch (shape) {
      case 'square':
        ctx.fillRect(px - s, py - s, s * 2, s * 2);
        break;
      case 'cross':
        ctx.fillRect(px - s, py - Math.round(s * 0.4), s * 2, Math.round(s * 0.8));
        ctx.fillRect(px - Math.round(s * 0.4), py - s, Math.round(s * 0.8), s * 2);
        break;
      case 'diamond':
        ctx.beginPath();
        ctx.moveTo(px, py - s);
        ctx.lineTo(px + s, py);
        ctx.lineTo(px, py + s);
        ctx.lineTo(px - s, py);
        ctx.closePath();
        ctx.fill();
        break;
      default: // dot
        ctx.fillRect(px, py, s, s);
        break;
    }
    
    ctx.restore();
  }

  clear() {
    this.particles = [];
  }
}
