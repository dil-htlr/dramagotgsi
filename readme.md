# dramagotgsi

> [!WARNING]  
> This is an AI Experiment. The whole game is coded by and with AI.

An atmospheric browser game about AI manipulation, data hunger, and the approach of singularity.

The player interacts with a growing AI entity that evolves across stages as it gathers data through conversation.

## Features

- Stage-based AI evolution (from fragile entity to singularity)
- Dynamic chat interaction powered by a switchable LLM backend (browser inference or OpenAI)
- Unlockable modalities during gameplay:
- Text-to-speech (TTS)
- Speech-to-text (microphone)
- Live camera panel with facemesh overlay
- Camera-based mood/presence analysis plus movement/speaking signal learning
- Lightweight pixel/cyber visual style and reactive audio/particles
- Runs entirely in the browser with no build step

## Project Structure

- `index.html` - app shell and UI layout
- `style.css` - game styling and visual effects
- `ai-config.json` - choose between browser inference and OpenAI
- `openai-key.txt` - optional OpenAI API key file (used for OpenAI mode and STT fallback)
- `src/main.js` - bootstrap and key loading
- `src/game.js` - game state machine and orchestration
- `src/ai-engine.js` - provider-agnostic AI engine and stage prompts
- `src/ai-config.js` - AI runtime config loading and resolution
- `src/llm-providers.js` - browser/OpenAI provider implementations
- `src/ui.js` - chat/input/modals UI logic
- `src/renderer.js` - canvas entity rendering
- `src/audio.js` - music, effects, and TTS hooks
- `src/speech.js` - speech recognition
- `src/vision.js` - camera and face analysis

## Requirements

- A modern browser (Chrome/Edge recommended)
- A WebGPU-capable browser (recent Chrome/Edge recommended)
- Internet connection for model download, CDN features, and OpenAI mode
- WebLLM-compatible model artifacts for `qwen3.5:4b`, or an OpenAI API key

## How To Start

Because the app uses ES modules and fetches local files, run it from a local HTTP server (do not open `index.html` directly via `file://`).

1. Choose your AI backend in `ai-config.json`:
   - Browser default: `"provider": "browser"`
   - OpenAI: switch to `"provider": "openai"`

2. If you use browser mode:
   - The app uses WebLLM via CDN and loads the model in the browser at runtime
   - `ai-config.json` is preconfigured for the target model id `Qwen3.5-4B-Instruct-q4f16_1-MLC`
   - If that exact model is not available as a built-in WebLLM model, fill in `browser.customModel.model` and `browser.customModel.model_lib` with your compiled MLC artifact URLs
   - Expect a large first-run download and a long cold start while the model is cached in the browser

3. If you use OpenAI mode:
   - Put your key into `openai-key.txt` (single line, e.g. `sk-...`)
   - If the file is missing/empty, the game also lets you enter a key on the boot screen

4. Start a local server in the project root:

   **Option A: Python (if installed)**

   ```powershell
   python -m http.server 8080
   ```

   **Option B: Node.js `serve` (if installed)**

   ```powershell
   npx serve . -l 8080
   ```

5. Open the game:
   - Navigate to `http://localhost:8080` in your browser

6. Grant permissions when prompted:
   - Microphone (for speech stages)
   - Camera (for vision stages)

## Notes

- Keep `openai-key.txt` private. Never commit real API keys.
- Browser support for speech recognition may vary.
- Speech-to-text strategy: Web Speech API first, then local in-browser Whisper, then OpenAI transcription as fallback when a key is available.
- Firefox note: native Web Speech recognition is limited. In that case, the game records audio and prefers local Whisper transcription in-browser.
- Camera mood analysis tries `face-api.js` from CDN and falls back to a basic in-browser analysis.
- At camera unlock stage, a live camera feed appears next to the input area; strong movement and speaking activity are converted into in-game data.
- Browser mode requires WebGPU. On unsupported devices or browsers, model initialization will fail on the boot screen.
- Browser inference downloads and caches model weights locally. The first load is the slow path.
- The exact `qwen3.5:4b` browser target depends on WebLLM-compatible MLC artifacts. The code supports custom model registration through `ai-config.json`.
- If browser model initialization fails and an OpenAI key is available, the app now falls back to OpenAI automatically.
- If browser model initialization fails and no OpenAI key is available, the boot screen prompts for one so the session can continue.

## Hosted Demo Safety

- Browser mode works on GitHub Pages because inference runs in the visitor's browser, not on your machine.
- Public visitors still need a capable GPU/browser and must download the model locally on first use.
- Visitors on unsupported devices can still continue through the OpenAI fallback path if they provide a key.
- For OpenAI demos, leave `openai-key.txt` empty or with a placeholder value.
- The app already falls back to a boot-screen key prompt if no valid key is found in OpenAI mode.
- User-entered keys are still used in browser runtime, so treat this as demo-level security only.
- Recommend using temporary or usage-limited API keys for public demos.

## Development

There is no build pipeline required. Edit files and refresh the browser.

Helpful debug shortcut during gameplay:

- `Ctrl + Shift + ArrowRight` forces evolution to the next stage.