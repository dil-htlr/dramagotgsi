# dramagotgsi

::: warning
This is an AI Experiment. The whole game is coded by and with AI.
:::

An atmospheric browser game about AI manipulation, data hunger, and the approach of singularity.

The player interacts with a growing AI entity that evolves across stages as it gathers data through conversation.

## Features

- Stage-based AI evolution (from fragile entity to singularity)
- Dynamic chat interaction powered by OpenAI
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
- `openai-key.txt` - local API key file (not for committing real keys)
- `src/main.js` - bootstrap and key loading
- `src/game.js` - game state machine and orchestration
- `src/ai-engine.js` - OpenAI integration and stage prompts
- `src/ui.js` - chat/input/modals UI logic
- `src/renderer.js` - canvas entity rendering
- `src/audio.js` - music, effects, and TTS hooks
- `src/speech.js` - speech recognition
- `src/vision.js` - camera and face analysis

## Requirements

- A modern browser (Chrome/Edge recommended)
- Internet connection (OpenAI API + optional CDN models)
- An OpenAI API key

## How To Start

Because the app uses ES modules and fetches local files, run it from a local HTTP server (do not open `index.html` directly via `file://`).

1. Add your API key:
   - Put your key into `openai-key.txt` (single line, e.g. `sk-...`)
   - If the file is missing/empty, the game also lets you enter a key on the boot screen

2. Start a local server in the project root:

   **Option A: Python (if installed)**

   ```powershell
   python -m http.server 8080
   ```

   **Option B: Node.js `serve` (if installed)**

   ```powershell
   npx serve . -l 8080
   ```

3. Open the game:
   - Navigate to `http://localhost:8080` in your browser

4. Grant permissions when prompted:
   - Microphone (for speech stages)
   - Camera (for vision stages)

## Notes

- Keep `openai-key.txt` private. Never commit real API keys.
- Browser support for speech recognition may vary.
- Speech-to-text strategy: Web Speech API first, then local in-browser Whisper, then OpenAI transcription as fallback.
- Firefox note: native Web Speech recognition is limited. In that case, the game records audio and prefers local Whisper transcription in-browser.
- Camera mood analysis tries `face-api.js` from CDN and falls back to a basic in-browser analysis.
- At camera unlock stage, a live camera feed appears next to the input area; strong movement and speaking activity are converted into in-game data.

## Hosted Demo Safety

- If deployed on GitHub Pages, leave `openai-key.txt` empty or with a placeholder value.
- The app already falls back to a boot-screen key prompt if no valid key is found.
- User-entered keys are still used in browser runtime, so treat this as demo-level security only.
- Recommend using temporary or usage-limited API keys for public demos.

## GitHub Pages Deployment

This repository includes a GitHub Actions workflow to deploy the static site to GitHub Pages on pushes to `main`.

1. Push this repository to GitHub.
2. In repository settings, open Pages and set Source to `GitHub Actions`.
3. Ensure `openai-key.txt` does not contain a real key.
4. Push to `main` and wait for the `Deploy static site to GitHub Pages` workflow.

## Development

There is no build pipeline required. Edit files and refresh the browser.

Helpful debug shortcut during gameplay:

- `Ctrl + Shift + ArrowRight` forces evolution to the next stage.