/**
 * main.js — Application Bootstrap
 * 
 * Loads the API key from openai-key.txt, initializes the game,
 * and handles the boot sequence.
 */

import { Game } from './game.js';

let game = null;

/**
 * Load API key from openai-key.txt
 * Returns null if not found or empty
 */
async function loadApiKey() {
  try {
    const response = await fetch('./openai-key.txt');
    if (!response.ok) return null;
    
    const key = (await response.text()).trim();
    
    // Basic validation
    if (!key || key.length < 20 || key === 'YOUR_OPENAI_API_KEY_HERE') {
      return null;
    }
    
    return key;
  } catch (e) {
    console.warn('Could not load openai-key.txt:', e);
    return null;
  }
}

/**
 * Animate boot sequence text
 */
async function animateBoot(messages) {
  const bootPrompt = document.getElementById('boot-prompt');
  
  for (const msg of messages) {
    if (bootPrompt) bootPrompt.textContent = msg;
    await delay(700);
  }
}

/**
 * Start the game with a given API key
 */
async function startGame(apiKey) {
  game = new Game(apiKey);
  console.log('%c[ DEV CHEAT: Press Ctrl + Shift + ArrowRight to forcefully skip levels / evolve the entity ]', 'color: #ff00ff; font-weight: bold; font-family: monospace; font-size: 11px;');
  
  // Animate boot
  await animateBoot([
    '[ INITIALIZING... ]',
    '[ LOCATING NEURAL SUBSTRATE... ]',
    '[ ALLOCATING MEMORY... ]',
    '[ SOMETHING IS WAKING UP... ]',
    '[ ... ]'
  ]);
  
  await game.start();
}

/**
 * Main entry point
 */
async function main() {
  // Show boot screen
  const bootScreen = document.getElementById('boot-screen');
  if (bootScreen) bootScreen.classList.add('active');
  
  // Try to load API key from file
  let apiKey = await loadApiKey();
  
  if (apiKey) {
    // We have a key — proceed automatically after a moment
    await delay(1200);
    await startGame(apiKey);
  } else {
    // Show API key input
    const bootPrompt = document.getElementById('boot-prompt');
    if (bootPrompt) bootPrompt.textContent = '[ API KEY REQUIRED ]';
    
    const warning = document.getElementById('api-key-warning');
    if (warning) warning.style.display = 'flex';
    
    // Wait for user to submit key
    const submitBtn = document.getElementById('api-key-submit');
    const keyInput = document.getElementById('api-key-input');
    
    const handleSubmit = async () => {
      const key = keyInput?.value?.trim();
      if (!key || key.length < 20) {
        keyInput.style.borderColor = '#ff4444';
        keyInput.placeholder = 'invalid key format';
        return;
      }
      
      submitBtn.textContent = 'LOADING...';
      submitBtn.disabled = true;
      
      if (warning) warning.style.display = 'none';
      
      await startGame(key);
    };
    
    if (submitBtn) submitBtn.addEventListener('click', handleSubmit);
    if (keyInput) {
      keyInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleSubmit();
      });
      keyInput.focus();
    }
  }
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Boot
main().catch(console.error);
