/**
 * main.js — Application Bootstrap
 * 
 * Loads AI runtime configuration, initializes the game,
 * and handles the boot sequence.
 */

import { Game } from './game.js';
import { getBootModeLabel, loadAIConfig, resolveAIRuntime } from './ai-config.js';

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

function showApiKeyPrompt() {
  const warning = document.getElementById('api-key-warning');
  if (warning) warning.style.display = 'flex';
}

function hideApiKeyPrompt() {
  const warning = document.getElementById('api-key-warning');
  if (warning) warning.style.display = 'none';
}

async function promptForOpenAIKey(aiConfig, bootPrompt, promptMessage) {
  if (bootPrompt) bootPrompt.textContent = promptMessage;

  showApiKeyPrompt();

  const submitBtn = document.getElementById('api-key-submit');
  const keyInput = document.getElementById('api-key-input');

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      if (submitBtn) submitBtn.removeEventListener('click', handleSubmit);
      if (keyInput) keyInput.removeEventListener('keydown', handleKeydown);
    };

    const handleSubmit = async () => {
      const key = keyInput?.value?.trim();
      if (!key || key.length < 20) {
        if (keyInput) {
          keyInput.style.borderColor = '#ff4444';
          keyInput.placeholder = 'invalid key format';
        }
        return;
      }

      if (submitBtn) {
        submitBtn.textContent = 'LOADING...';
        submitBtn.disabled = true;
      }

      hideApiKeyPrompt();
      cleanup();

      try {
        await startGame(resolveAIRuntime(aiConfig, key, 'openai'));
        resolve();
      } catch (error) {
        reject(error);
      }
    };

    const handleKeydown = (e) => {
      if (e.key === 'Enter') {
        handleSubmit();
      }
    };

    if (submitBtn) {
      submitBtn.textContent = 'PROCEED';
      submitBtn.disabled = false;
      submitBtn.addEventListener('click', handleSubmit);
    }

    if (keyInput) {
      keyInput.style.borderColor = '';
      keyInput.addEventListener('keydown', handleKeydown);
      keyInput.focus();
    }
  });
}

async function startWithBrowserFallback(aiConfig, apiKey, bootPrompt) {
  const runtimeConfig = resolveAIRuntime(aiConfig, apiKey, 'browser');
  runtimeConfig.llm.onInitProgress = (status) => {
    if (bootPrompt) bootPrompt.textContent = `[ ${String(status).toUpperCase()} ]`;
  };

  try {
    await startGame(runtimeConfig);
  } catch (error) {
    console.error('Browser AI initialization failed:', error);

    if (apiKey) {
      if (bootPrompt) bootPrompt.textContent = '[ BROWSER AI FAILED - FALLING BACK TO OPENAI ]';
      await delay(1000);
      await startGame(resolveAIRuntime(aiConfig, apiKey, 'openai'));
      return;
    }

    await promptForOpenAIKey(
      aiConfig,
      bootPrompt,
      '[ BROWSER AI FAILED - ENTER OPENAI KEY TO CONTINUE ]'
    );
  }
}

/**
 * Start the game with a given API key
 */
async function startGame(runtimeConfig) {
  game = new Game(runtimeConfig);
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

  const aiConfig = await loadAIConfig();
  const bootPrompt = document.getElementById('boot-prompt');
  if (bootPrompt) bootPrompt.textContent = `[ ${getBootModeLabel(aiConfig)} ]`;
  
  // Try to load API key from file for OpenAI mode and STT fallback
  let apiKey = await loadApiKey();

  if (aiConfig.provider !== 'openai') {
    await delay(1200);
    await startWithBrowserFallback(aiConfig, apiKey, bootPrompt);
    return;
  }
  
  if (apiKey) {
    // We have a key — proceed automatically after a moment
    await delay(1200);
    await startGame(resolveAIRuntime(aiConfig, apiKey));
  } else {
    await promptForOpenAIKey(aiConfig, bootPrompt, '[ API KEY REQUIRED ]');
  }
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Boot
main().catch((error) => {
  console.error(error);
  const bootPrompt = document.getElementById('boot-prompt');
  if (bootPrompt) {
    bootPrompt.textContent = `[ INIT FAILED: ${error?.message || 'UNKNOWN ERROR'} ]`;
  }
});
