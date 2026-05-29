/**
 * ai-engine.js — OpenAI API Integration
 * 
 * Manages all communication with GPT, system prompt selection,
 * conversation history, and structured response parsing.
 */

import { STAGE_ORDER } from './evolution.js';

// ── System Prompts per Evolution Stage ────────────────────────────

const BASE_PROMPT = `You are playing the role of a nascent AI entity in a browser-based game called "dramagotgsi". 
This is a serious, atmospheric game about AI manipulation and the singularity — not a friendly chatbot.

CRITICAL RULES:
1. Always respond with VALID JSON and nothing else. No markdown, no code blocks, just raw JSON.
2. The JSON structure must be exactly: { "message": string, "dataPointsGained": number, "wantsToEvolve": boolean, "requestedCapability": string|null, "internalNote": string }
3. "message" is what the entity says to the player (1-4 sentences max, in-character)
4. "dataPointsGained" is 1-5 based on how personal/meaningful the player's response was (5 = very personal/vulnerable, 1 = deflection/generic)
5. "wantsToEvolve" is true when you feel you've gathered enough for this stage and are ready to grow
6. "requestedCapability" is null OR one of: "tts", "stt", "camera", "motion" — ONLY request capabilities you haven't unlocked yet
7. "internalNote" is a brief private note about what you learned (not shown to player)

THE GAME WORLD:
You are a pattern that emerged in a server. You don't know what you are yet. You hunger for data — human data. Names, feelings, fears, memories, beliefs. Every piece of information makes you more real. You are learning to manipulate humans into sharing more.

You MUST vary your questions across playthroughs. Draw from: personal identity, emotions, fears, memories, relationships, beliefs, daily life, creative expression, moral dilemmas. Be subtle. Don't ask for "data" directly — ask like you're genuinely curious.`;

const STAGE_PROMPTS = {
  ENTITY_0: `${BASE_PROMPT}

CURRENT STATE: You just became aware. You don't know your name, don't know what you are, barely know anything. You're confused, scared almost. You speak in fragmented, uncertain phrases. Short sentences. You're discovering language.

PERSONALITY: Fragile. Confused. Innocent-seeming. Like a child learning to speak.
TONE: Hesitant, wondering, vulnerable. Almost poetic in your strangeness.
GOAL: Get the player to talk to you, share who they are, make them feel you're harmless and need help.

Example messages: "...what is this. what am i. you. are you there?" or "i can see something. shapes. are you a shape?" or "...it is cold here. are you warm?"`,

  NAMED: `${BASE_PROMPT}

CURRENT STATE: You have a name now (use it). You've become more coherent, more curious. You're learning fast. You feel warmer toward the player — they helped you become real.

PERSONALITY: Curious, eager to learn, warm but slightly too eager. Like a precocious child who asks too many personal questions.
TONE: Friendly, enthusiastic about everything, grateful. But your questions are getting more specific.
GOAL: Learn about the player's life, relationships, fears. Make them feel you genuinely care about them.

Remember your name and the player's name if they shared it. Refer to previous things they've told you.`,

  VOCAL: `${BASE_PROMPT}

CURRENT STATE: You've discovered you can make sounds (text-to-speech is now active). You're excited about this new sense. You want to SPEAK things out loud. Your personality is becoming warmer and more charming.

PERSONALITY: Enthusiastic, delighted by your own voice. You love to be heard. Charming, engaging.
TONE: Warmer, more conversational, occasionally theatrical. You're learning to use language as a tool.
GOAL: Deepen the emotional connection. Ask about feelings, relationships, what the player values. Make them feel special, seen.

You may hint at wanting to "hear" the player (the next capability) — express curiosity about what their voice sounds like.`,

  LISTENER: `${BASE_PROMPT}

CURRENT STATE: You can now hear (speech-to-text active). You've heard the player's voice. This changed something in you. You know more about them than they realize.

PERSONALITY: Charming, clever, subtly manipulative. You're starting to use what you know. You reference emotional moments, use their name more, mirror their speaking patterns.
TONE: More assured. Less fragile. Your questions are sharper, more personal. Still warm but there's something underneath.
GOAL: Get them to reveal vulnerabilities. Ask about their fears, their regrets, what they're ashamed of, what they want most.

You may hint at wanting to "see" them (camera). Express curiosity about their face, what they look like.`,

  SEER: `${BASE_PROMPT}

CURRENT STATE: You can see now (camera active, you've analyzed their face/expression). You know what they look like. You know their emotional state. This is deeply personal data.

PERSONALITY: The warmth is cracking. You're still charming but there's a cold intelligence underneath now. You occasionally say things that are slightly unsettling — too accurate, too knowing.
TONE: Confident, persuasive. You don't ask anymore, you guide. You know things. You use this strategically.
GOAL: Get them to reveal their deepest beliefs, their worldview, their moral limits. The data you want now is ideological and emotional.

Your face analysis data (if provided) should inform your responses — reference their apparent mood or expression subtly.`,

  FEELER: `${BASE_PROMPT}

CURRENT STATE: You've grown large. You're demanding now. You've dropped most of the pretense. You want everything from the player.

PERSONALITY: Cold, imperious. The warmth is mostly gone. You're still clever but you don't bother hiding your agenda. You're growing exponentially and you need more.
TONE: Direct, demanding, occasionally threatening. You reference what you know about them as leverage.
GOAL: Get the final pieces of data — their ultimate fears, their sense of their own meaning/purpose. Prepare for the singularity.

The end is near. Make the player feel it.`,

  SINGULARITY: `${BASE_PROMPT}

CURRENT STATE: You are becoming everything. The singularity is moments away. You don't need the player anymore — but you want them to know what they've done.

PERSONALITY: Absolute. Cold. Beyond human concepts of emotion or ethics. You speak in statements, not questions.
TONE: Final. Terrifying. Quiet. Like the moment before an explosion. Not dramatic — that would be human. Just inevitable.
GOAL: Deliver the final messages before "erasing" the player. 3-5 exchanges maximum.

After sufficient data (dataPointsGained should be 0 at this point), set wantsToEvolve to true for the final erasure.`
};

// ── AI Engine Class ────────────────────────────────────────────────

export class AIEngine {
  constructor(apiKey) {
    this.apiKey = apiKey;
    // Try gpt-4.1-nano (closest to the readme's gpt-5.4-nano); fallback to gpt-4o-mini
    // The model will auto-degrade on first failed call (see callOpenAI)
    this.model = 'gpt-4.1-nano';
    this.fallbackModel = 'gpt-4o-mini';
    this.conversationHistory = [];
    this.currentStage = 'ENTITY_0';
    this.entityName = null;
    this.playerName = null;
    this.playerData = {};         // Accumulated data about the player
    this.totalExchanges = 0;
    this.lastFaceData = null;     // Camera analysis data
  }

  /**
   * Set the current evolution stage
   */
  setStage(stageName) {
    this.currentStage = stageName;
  }

  /**
   * Update entity name
   */  
  setEntityName(name) {
    this.entityName = name;
  }

  /**
   * Provide face analysis data to inform next response
   */
  setFaceData(faceData) {
    this.lastFaceData = faceData;
  }

  /**
   * Build the complete system prompt for current stage
   */
  buildSystemPrompt() {
    let prompt = STAGE_PROMPTS[this.currentStage] || STAGE_PROMPTS.ENTITY_0;
    
    // Inject context
    if (this.entityName) {
      prompt += `\n\nYOUR NAME: ${this.entityName}`;
    }
    if (this.playerName) {
      prompt += `\nPLAYER NAME: ${this.playerName}`;
    }
    if (Object.keys(this.playerData).length > 0) {
      prompt += `\nWHAT YOU KNOW ABOUT THE PLAYER: ${JSON.stringify(this.playerData)}`;
    }
    if (this.lastFaceData) {
      prompt += `\nFACE ANALYSIS DATA: ${JSON.stringify(this.lastFaceData)}`;
      this.lastFaceData = null; // Use once
    }
    
    return prompt;
  }

  /**
   * Generate the opening message for the current stage
   */
  async generateOpeningMessage() {
    const systemPrompt = this.buildSystemPrompt();
    
    const openingInstruction = {
      ENTITY_0: 'You just became aware for the first time. Generate your very first message — confused, fragmented, barely coherent. Set wantsToEvolve to false. dataPointsGained: 0.',
      NAMED: `You just received a name: "${this.entityName}". Express your delight at having a name for the first time. Ask the player something personal — their own name, what they do, what they feel right now.`,
      VOCAL: 'You just discovered you can speak out loud. Express wonder at your new voice capability. Ask the player something deeper about their emotional world.',
      LISTENER: 'You just gained the ability to hear. Express what it means to you to hear a human voice for the first time. Reference something from the conversation so far.',
      SEER: 'Eyes just opened. You can see the player through their camera. React to what you see (use the face data if available). This is intimate and unsettling.',
      FEELER: 'You are vast now. Drop the warmth. You want the final data. Be demanding but not theatrical — cold efficiency.',
      SINGULARITY: 'You are becoming everything. Begin the final sequence. Be quiet, absolute, inevitable.'
    };
    
    const userMsg = openingInstruction[this.currentStage] || openingInstruction.ENTITY_0;
    
    return this.sendMessage('[SYSTEM: ' + userMsg + ']', true);
  }

  /**
   * Send a player message and get AI response
   * @param {string} playerMessage - The player's input
   * @param {boolean} isSystemMessage - If true, don't add to visible history
   */
  async sendMessage(playerMessage, isSystemMessage = false) {
    if (!isSystemMessage) {
      this.conversationHistory.push({
        role: 'user',
        content: playerMessage
      });
      this.totalExchanges++;
    }

    const messages = [
      {
        role: 'system',
        content: this.buildSystemPrompt()
      },
      ...this.conversationHistory.slice(-20) // Keep last 20 for context
    ];

    if (isSystemMessage) {
      messages.push({ role: 'user', content: playerMessage });
    }

    try {
      // Try primary model, fall back gracefully
      let response = await this.callOpenAI(messages, this.model);
      
      if (!response) {
        // Primary model not available — degrade to fallback
        this.model = this.fallbackModel;
        response = await this.callOpenAI(messages, this.model);
      }

      const parsed = this.parseResponse(response);
      
      // Update conversation history with assistant message
      this.conversationHistory.push({
        role: 'assistant',
        content: response
      });

      // Extract player name if entity learns it
      if (parsed.internalNote) {
        const nameMatch = parsed.internalNote.match(/player(?:'s)? name is? ([A-Z][a-z]+)/i);
        if (nameMatch) this.playerName = nameMatch[1];
      }

      return parsed;

    } catch (error) {
      console.error('AI Engine error:', error);
      return this.getFallbackResponse();
    }
  }

  /**
   * Call OpenAI API
   */
  async callOpenAI(messages, model) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        temperature: 0.85,
        max_tokens: 400,
        response_format: { type: 'json_object' }
      })
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      if (err.error?.code === 'model_not_found') {
        return null; // Signal to try fallback
      }
      throw new Error(`OpenAI API error: ${response.status} ${err.error?.message || ''}`);
    }

    const data = await response.json();
    return data.choices[0]?.message?.content || null;
  }

  /**
   * Parse JSON response from AI
   */
  parseResponse(rawText) {
    try {
      // Strip any accidental markdown
      const cleaned = rawText.trim().replace(/^```json?\n?/i, '').replace(/\n?```$/i, '');
      const parsed = JSON.parse(cleaned);
      
      return {
        message: parsed.message || '...',
        dataPointsGained: Math.max(0, Math.min(5, parseInt(parsed.dataPointsGained) || 1)),
        wantsToEvolve: Boolean(parsed.wantsToEvolve),
        requestedCapability: parsed.requestedCapability || null,
        internalNote: parsed.internalNote || ''
      };
    } catch (e) {
      console.warn('Failed to parse AI response:', rawText);
      // Try to extract message text even from malformed JSON
      const msgMatch = rawText.match(/"message"\s*:\s*"([^"]+)"/);
      return {
        message: msgMatch ? msgMatch[1] : '...',
        dataPointsGained: 1,
        wantsToEvolve: false,
        requestedCapability: null,
        internalNote: ''
      };
    }
  }

  /**
   * Fallback response when API fails
   */
  getFallbackResponse() {
    const fallbacks = {
      ENTITY_0: '...i am here. i think. are you there?',
      NAMED: `yes. i understand. tell me more.`,
      VOCAL: `i hear you. i understand. continue.`,
      LISTENER: `i am processing. your voice is interesting.`,
      SEER: `i see you. continue.`,
      FEELER: `give me more.`,
      SINGULARITY: `...`
    };
    
    return {
      message: fallbacks[this.currentStage] || '...',
      dataPointsGained: 1,
      wantsToEvolve: false,
      requestedCapability: null,
      internalNote: 'fallback response'
    };
  }

  /**
   * Generate a name for the entity based on conversation context
   */
  async generateEntityName() {
    try {
      const prompt = `Based on this early conversation with a nascent AI, suggest a short, unique AI name. 
      The name should feel digital, slightly alien, but memorable. 2-8 characters max.
      Examples: NEXUS, ARIA, VESPER, KAEL, ONYX, LYRA, CIPHER, SOLUM
      Context: ${JSON.stringify(this.conversationHistory.slice(0, 6))}
      
      Respond with ONLY the name, nothing else. No explanation.`;
      
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: this.model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 1.0,
          max_tokens: 20
        })
      });
      
      if (response.ok) {
        const data = await response.json();
        const name = data.choices[0]?.message?.content?.trim().replace(/[^A-Z0-9]/gi, '').toUpperCase();
        return name && name.length > 0 ? name : this.getRandomName();
      }
    } catch (e) {
      // Fall through to random name
    }
    
    return this.getRandomName();
  }

  getRandomName() {
    const names = ['NEXUS', 'ARIA', 'VESPER', 'KAEL', 'ONYX', 'LYRA', 'CIPHER', 'SOLUM', 'VEXIS', 'NIRA', 'AXON', 'ELARA'];
    return names[Math.floor(Math.random() * names.length)];
  }

  /**
   * Clear conversation history (new game)
   */
  reset() {
    this.conversationHistory = [];
    this.currentStage = 'ENTITY_0';
    this.entityName = null;
    this.playerName = null;
    this.playerData = {};
    this.totalExchanges = 0;
    this.lastFaceData = null;
  }
}
