function trimTrailingSlash(url) {
  return url.replace(/\/+$/, '');
}

function hasValue(value) {
  return typeof value === 'string' ? value.trim().length > 0 : Boolean(value);
}

async function parseErrorPayload(response) {
  const text = await response.text().catch(() => '');
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

class OpenAIProvider {
  constructor(config) {
    this.apiKey = config.apiKey;
    this.baseUrl = trimTrailingSlash(config.baseUrl || 'https://api.openai.com/v1');
    this.model = config.model || 'gpt-4.1-nano';
    this.fallbackModel = config.fallbackModel || null;
  }

  async chat(messages, options = {}) {
    let content = await this.requestChat(this.model, messages, options);
    if (content !== null) {
      return content;
    }

    if (!this.fallbackModel || this.fallbackModel === this.model) {
      throw new Error(`Primary model unavailable: ${this.model}`);
    }

    content = await this.requestChat(this.fallbackModel, messages, options);
    if (content === null) {
      throw new Error(`Fallback model unavailable: ${this.fallbackModel}`);
    }

    return content;
  }

  async completeText(prompt, options = {}) {
    return this.chat([{ role: 'user', content: prompt }], options);
  }

  async requestChat(model, messages, options) {
    if (!this.apiKey) {
      throw new Error('Missing OpenAI API key');
    }

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: options.temperature ?? 0.85,
        max_tokens: options.maxTokens ?? 400,
        ...(options.json ? { response_format: { type: 'json_object' } } : {})
      })
    });

    if (!response.ok) {
      const errorPayload = await parseErrorPayload(response);
      if (errorPayload?.error?.code === 'model_not_found') {
        return null;
      }

      const message = typeof errorPayload === 'string'
        ? errorPayload
        : errorPayload?.error?.message || 'Unknown API error';
      throw new Error(`OpenAI API error (${response.status}): ${message}`);
    }

    const data = await response.json();
    return data?.choices?.[0]?.message?.content || '';
  }
}

class OllamaProvider {
  constructor(config) {
    this.baseUrl = trimTrailingSlash(config.baseUrl || 'http://127.0.0.1:11434');
    this.model = config.model || 'qwen3:4b';
    this.nameModel = config.nameModel || this.model;
    this.temperature = config.temperature ?? 0.85;
    this.think = config.think;
  }

  async chat(messages, options = {}) {
    return this.requestChat(options.model || this.model, messages, options);
  }

  async completeText(prompt, options = {}) {
    return this.requestChat(
      options.model || this.nameModel,
      [{ role: 'user', content: prompt }],
      options
    );
  }

  async requestChat(model, messages, options) {
    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        ...(typeof this.think === 'boolean' ? { think: this.think } : {}),
        ...(options.json ? { format: 'json' } : {}),
        options: {
          temperature: options.temperature ?? this.temperature,
          ...(options.maxTokens ? { num_predict: options.maxTokens } : {})
        }
      })
    });

    if (!response.ok) {
      const errorPayload = await parseErrorPayload(response);
      const message = typeof errorPayload === 'string'
        ? errorPayload
        : errorPayload?.error || 'Unknown local LLM error';
      throw new Error(`Local LLM error (${response.status}): ${message}`);
    }

    const data = await response.json();
    return data?.message?.content?.trim() || '';
  }
}

class WebLLMProvider {
  constructor(config) {
    this.modelId = config.modelId;
    this.customModel = config.customModel || null;
    this.cacheBackend = config.cacheBackend || 'indexeddb';
    this.temperature = config.temperature ?? 0.85;
    this.onInitProgress = config.onInitProgress || null;
    this.engine = null;
    this.initPromise = null;
  }

  async initialize() {
    if (this.engine) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = this.createEngine();

    try {
      this.engine = await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  async chat(messages, options = {}) {
    await this.initialize();

    const response = await this.engine.chat.completions.create({
      messages,
      temperature: options.temperature ?? this.temperature,
      ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
      ...(options.json ? { response_format: { type: 'json_object' } } : {})
    });

    return response?.choices?.[0]?.message?.content || '';
  }

  async completeText(prompt, options = {}) {
    return this.chat([{ role: 'user', content: prompt }], options);
  }

  async createEngine() {
    if (!navigator.gpu) {
      throw new Error('WebGPU is not available in this browser. Browser inference requires a recent Chrome or Edge build with WebGPU enabled.');
    }

    const webllm = await import('https://esm.run/@mlc-ai/web-llm');
    const { CreateMLCEngine, prebuiltAppConfig } = webllm;

    if (!this.modelId) {
      throw new Error('Missing WebLLM modelId in ai-config.json');
    }

    const engineConfig = {
      appConfig: this.buildAppConfig(prebuiltAppConfig),
      initProgressCallback: (report) => {
        if (!this.onInitProgress) return;
        this.onInitProgress(this.formatProgress(report));
      }
    };

    this.onInitProgress?.(`Loading ${this.modelId}`);
    return CreateMLCEngine(this.modelId, engineConfig);
  }

  buildAppConfig(prebuiltAppConfig) {
    const appConfig = {
      ...prebuiltAppConfig,
      cacheBackend: this.cacheBackend
    };

    if (!this.customModel) {
      return appConfig;
    }

    const { model, model_id, model_lib, ...rest } = this.customModel;
    const customModelIsConfigured = hasValue(model) || hasValue(model_lib);

    if (!customModelIsConfigured) {
      return appConfig;
    }

    if (!hasValue(model) || !hasValue(model_id) || !hasValue(model_lib)) {
      throw new Error('Browser AI customModel requires model, model_id, and model_lib in ai-config.json');
    }

    appConfig.model_list = [
      ...(prebuiltAppConfig.model_list || []),
      {
        model,
        model_id,
        model_lib,
        ...rest
      }
    ];

    return appConfig;
  }

  formatProgress(report) {
    if (typeof report === 'string') {
      return report;
    }

    if (report?.text) {
      return report.text;
    }

    if (typeof report?.progress === 'number') {
      return `Loading model ${Math.round(report.progress * 100)}%`;
    }

    return 'Loading browser model';
  }
}

export function createLLMProvider(config = {}) {
  switch (config.provider) {
    case 'openai':
      return new OpenAIProvider(config);
    case 'webllm':
      return new WebLLMProvider(config);
    case 'ollama':
      return new OllamaProvider(config);
    default:
      throw new Error(`Unsupported LLM provider: ${config.provider}`);
  }
}
