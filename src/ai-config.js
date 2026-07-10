const DEFAULT_AI_CONFIG = {
  provider: 'browser',
  browser: {
    type: 'webllm',
    modelId: 'Qwen3.5-4B-Instruct-q4f16_1-MLC',
    nameModel: 'Qwen3.5-4B-Instruct-q4f16_1-MLC',
    cacheBackend: 'indexeddb',
    temperature: 0.85,
    customModel: {
      model: '',
      model_id: 'Qwen3.5-4B-Instruct-q4f16_1-MLC',
      model_lib: ''
    }
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4.1-nano',
    fallbackModel: 'gpt-4o-mini'
  }
};

function mergeAIConfig(overrides = {}) {
  return {
    ...DEFAULT_AI_CONFIG,
    ...overrides,
    browser: {
      ...DEFAULT_AI_CONFIG.browser,
      ...(overrides.browser || {}),
      customModel: {
        ...DEFAULT_AI_CONFIG.browser.customModel,
        ...((overrides.browser && overrides.browser.customModel) || {})
      }
    },
    openai: {
      ...DEFAULT_AI_CONFIG.openai,
      ...(overrides.openai || {})
    }
  };
}

export async function loadAIConfig() {
  try {
    const response = await fetch('./ai-config.json', { cache: 'no-store' });
    if (!response.ok) {
      return mergeAIConfig();
    }

    const parsed = await response.json();
    return mergeAIConfig(parsed);
  } catch (error) {
    console.warn('Could not load ai-config.json, using defaults:', error);
    return mergeAIConfig();
  }
}

export function resolveAIRuntime(aiConfig, openaiApiKey = null, providerOverride = null) {
  const provider = providerOverride || (aiConfig.provider === 'openai' ? 'openai' : 'browser');

  if (provider === 'openai') {
    return {
      llm: {
        provider: 'openai',
        apiKey: openaiApiKey,
        baseUrl: aiConfig.openai.baseUrl,
        model: aiConfig.openai.model,
        fallbackModel: aiConfig.openai.fallbackModel
      },
      openaiApiKey
    };
  }

  return {
    llm: {
      provider: aiConfig.browser.type,
      modelId: aiConfig.browser.modelId,
      nameModel: aiConfig.browser.nameModel || aiConfig.browser.modelId,
      cacheBackend: aiConfig.browser.cacheBackend,
      temperature: aiConfig.browser.temperature,
      customModel: aiConfig.browser.customModel || null
    },
    openaiApiKey
  };
}

export function getBootModeLabel(aiConfig) {
  if (aiConfig.provider === 'openai') {
    return `OPENAI MODE - ${aiConfig.openai.model}`;
  }

  return `BROWSER MODE - ${aiConfig.browser.modelId}`;
}
