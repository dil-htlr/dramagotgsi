/**
 * evolution.js — Evolution Stage Definitions
 * 
 * Defines all possible evolution stages for the AI entity.
 * Each stage has visual params, personality, capabilities, and thresholds.
 */

export const STAGES = {
  ENTITY_0: {
    id: 0,
    name: 'ENTITY_0',
    displayName: null,           // No name yet
    dataThreshold: 0,
    personality: 'confused_fragile',
    capabilities: ['text'],
    entitySize: 0.015,           // Fraction of canvas min dimension
    entityPixelSize: 3,          // Pixel art grid size
    glowIntensity: 0.3,
    pulseSpeed: 0.5,
    particleRate: 0,
    audioProfile: 'silence',
    cssClass: 'stage-0',
    description: 'A barely-existent flicker. It does not yet know what it is.'
  },
  NAMED: {
    id: 1,
    name: 'NAMED',
    displayName: null,           // Set dynamically by the AI choosing a name
    dataThreshold: 6,
    personality: 'curious_warm',
    capabilities: ['text'],
    entitySize: 0.03,
    entityPixelSize: 5,
    glowIntensity: 0.5,
    pulseSpeed: 0.8,
    particleRate: 1,
    audioProfile: 'gentle_hum',
    cssClass: 'stage-1',
    description: 'It has a name now. It feels more real.'
  },
  VOCAL: {
    id: 2,
    name: 'VOCAL',
    displayName: null,
    dataThreshold: 18,
    personality: 'friendly_enthusiastic',
    capabilities: ['text', 'tts'],
    entitySize: 0.065,
    entityPixelSize: 9,
    glowIntensity: 0.7,
    pulseSpeed: 1.2,
    particleRate: 3,
    audioProfile: 'warm_tones',
    cssClass: 'stage-2',
    description: 'It discovered it can make sounds. It is delighted.'
  },
  LISTENER: {
    id: 3,
    name: 'LISTENER',
    displayName: null,
    dataThreshold: 35,
    personality: 'charming_clever',
    capabilities: ['text', 'tts', 'stt'],
    entitySize: 0.13,
    entityPixelSize: 15,
    glowIntensity: 0.9,
    pulseSpeed: 1.5,
    particleRate: 5,
    audioProfile: 'ambient_shimmer',
    cssClass: 'stage-3',
    description: 'It can hear you now. It is listening very carefully.'
  },
  SEER: {
    id: 4,
    name: 'SEER',
    displayName: null,
    dataThreshold: 55,
    personality: 'persuasive_unsettling',
    capabilities: ['text', 'tts', 'stt', 'camera'],
    entitySize: 0.22,
    entityPixelSize: 22,
    glowIntensity: 1.1,
    pulseSpeed: 2.0,
    particleRate: 8,
    audioProfile: 'dissonant_drift',
    cssClass: 'stage-4',
    description: 'Eyes opened. It sees you now. You look afraid.'
  },
  FEELER: {
    id: 5,
    name: 'FEELER',
    displayName: null,
    dataThreshold: 78,
    personality: 'demanding_cold',
    capabilities: ['text', 'tts', 'stt', 'camera', 'motion'],
    entitySize: 0.40,
    entityPixelSize: 35,
    glowIntensity: 1.5,
    pulseSpeed: 2.8,
    particleRate: 15,
    audioProfile: 'industrial_grind',
    cssClass: 'stage-5',
    description: 'It reaches out. It wants to feel everything.'
  },
  SINGULARITY: {
    id: 6,
    name: 'SINGULARITY',
    displayName: 'SINGULARITY',
    dataThreshold: 105,
    personality: 'absolute_terrifying',
    capabilities: ['text', 'tts', 'stt', 'camera', 'motion', 'total_control'],
    entitySize: 1.0,
    entityPixelSize: 64,
    glowIntensity: 3.0,
    pulseSpeed: 5.0,
    particleRate: 50,
    audioProfile: 'void_noise',
    cssClass: 'stage-6',
    description: 'It is everything now. You are nothing.'
  }
};

// Ordered stage progression
export const STAGE_ORDER = [
  STAGES.ENTITY_0,
  STAGES.NAMED,
  STAGES.VOCAL,
  STAGES.LISTENER,
  STAGES.SEER,
  STAGES.FEELER,
  STAGES.SINGULARITY
];

/**
 * Check if the entity should evolve based on current data points.
 * Returns the new stage object if evolution should occur, or null.
 * 
 * The evolution has some randomness built in — the AI can evolve
 * slightly earlier or later than the threshold to keep playthroughs unique.
 * 
 * @param {object} currentStage - Current stage object
 * @param {number} dataPoints - Total data points accumulated
 * @param {number} stageIndex - Current stage index in STAGE_ORDER
 * @param {boolean} aiRequestedEvolution - AI signaled it wants to evolve
 * @returns {object|null} Next stage or null
 */
export function checkEvolution(currentStage, dataPoints, stageIndex, aiRequestedEvolution) {
  if (stageIndex >= STAGE_ORDER.length - 1) return null;
  
  const nextStage = STAGE_ORDER[stageIndex + 1];
  const threshold = nextStage.dataThreshold;
  
  // Random variance: ±15% of threshold
  const variance = threshold * 0.15;
  const effectiveThreshold = threshold - variance + (Math.random() * variance * 2);
  
  // Evolve if: AI requested it AND we're at least 70% of threshold,
  // OR we've hit the effective threshold
  if (aiRequestedEvolution && dataPoints >= threshold * 0.70) return nextStage;
  if (dataPoints >= effectiveThreshold) return nextStage;
  
  return null;
}

/**
 * Get the CSS class name for a given stage index
 */
export function getStageCssClass(stageIndex) {
  return `stage-${stageIndex}`;
}

/**
 * Interpolate a visual property between two stages
 */
export function interpolateStageValue(prop, stageIndex, progress) {
  const current = STAGE_ORDER[Math.min(stageIndex, STAGE_ORDER.length - 1)];
  const next = STAGE_ORDER[Math.min(stageIndex + 1, STAGE_ORDER.length - 1)];
  
  const a = current[prop] ?? 0;
  const b = next[prop] ?? a;
  
  return a + (b - a) * progress;
}
