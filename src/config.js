import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

export const DEFAULT_MODEL = 'gemini-4-neon';
export const DEFAULT_THINKING_LEVEL = 'high';
export const DEFAULT_API_KEY = 'sk-custom-secret-key';
export const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
export const DEFAULT_LOCALE = 'en-US';
export const DEFAULT_TIMEZONE_ID = 'America/New_York';

const COUNTRY_GEO_MAP = {
  US: { locale: 'en-US', timezoneId: 'America/New_York' },
  CA: { locale: 'en-CA', timezoneId: 'America/Toronto' },
  GB: { locale: 'en-GB', timezoneId: 'Europe/London' },
  UK: { locale: 'en-GB', timezoneId: 'Europe/London' },
  DE: { locale: 'de-DE', timezoneId: 'Europe/Berlin' },
  FR: { locale: 'fr-FR', timezoneId: 'Europe/Paris' },
  NL: { locale: 'nl-NL', timezoneId: 'Europe/Amsterdam' },
  ES: { locale: 'es-ES', timezoneId: 'Europe/Madrid' },
  IT: { locale: 'it-IT', timezoneId: 'Europe/Rome' },
  PL: { locale: 'pl-PL', timezoneId: 'Europe/Warsaw' },
  FI: { locale: 'fi-FI', timezoneId: 'Europe/Helsinki' },
  SE: { locale: 'sv-SE', timezoneId: 'Europe/Stockholm' },
  CH: { locale: 'de-CH', timezoneId: 'Europe/Zurich' },
  AU: { locale: 'en-AU', timezoneId: 'Australia/Sydney' },
  JP: { locale: 'ja-JP', timezoneId: 'Asia/Tokyo' },
  SG: { locale: 'en-SG', timezoneId: 'Asia/Singapore' },
  IN: { locale: 'en-IN', timezoneId: 'Asia/Kolkata' },
  BR: { locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' },
  RU: { locale: 'ru-RU', timezoneId: 'Europe/Moscow' },
  KZ: { locale: 'ru-KZ', timezoneId: 'Asia/Almaty' },
  AE: { locale: 'en-AE', timezoneId: 'Asia/Dubai' }
};

/**
 * Resolves and validates API_KEY configuration.
 * In production (NODE_ENV=production), refuses to start without an explicit non-empty API_KEY.
 */
export function resolveApiKey(env = process.env) {
  const nodeEnv = typeof env.NODE_ENV === 'string' ? env.NODE_ENV.trim().toLowerCase() : '';
  const isProduction = nodeEnv === 'production';
  const rawApiKey = typeof env.API_KEY === 'string' ? env.API_KEY.trim() : '';

  if (isProduction && !rawApiKey) {
    const message =
      '[Security] Fatal: API_KEY environment variable is required in production (NODE_ENV=production). ' +
      'Set a strong API_KEY in your environment or .env before starting the server.';
    console.error(message);
    throw new Error(message);
  }

  return rawApiKey || DEFAULT_API_KEY;
}

/**
 * Synchronizes browser locale and timezoneId with proxy exit geo-location
 * (via PROXY_COUNTRY or geo tags in proxy credentials/URL) when explicit overrides are not set.
 */
export function resolveGeoProfile(env = process.env) {
  const explicitLocale = typeof env.BROWSER_LOCALE === 'string' ? env.BROWSER_LOCALE.trim() : '';
  const explicitTimezone = typeof env.BROWSER_TIMEZONE === 'string' ? env.BROWSER_TIMEZONE.trim() : '';

  let countryCode = typeof env.PROXY_COUNTRY === 'string' ? env.PROXY_COUNTRY.trim().toUpperCase() : '';

  if (!countryCode) {
    const proxyHintSource = [env.PROXY_USERNAME, env.PROXY_SERVER].filter(Boolean).join(' ');
    const countryMatch = /(?:country|geo|region)[=_-]([a-z]{2})\b/i.exec(proxyHintSource);
    if (countryMatch) {
      countryCode = countryMatch[1].toUpperCase();
    }
  }

  const mapped = countryCode ? COUNTRY_GEO_MAP[countryCode] : null;
  return {
    locale: explicitLocale || mapped?.locale || DEFAULT_LOCALE,
    timezoneId: explicitTimezone || mapped?.timezoneId || DEFAULT_TIMEZONE_ID,
    countryCode: countryCode || null
  };
}

/**
 * Resolves optional Playwright proxy configuration from environment variables.
 */
export function resolveProxyConfig(env = process.env) {
  const server = typeof env.PROXY_SERVER === 'string' ? env.PROXY_SERVER.trim() : '';
  if (!server) {
    return null;
  }
  const proxy = { server };
  if (typeof env.PROXY_USERNAME === 'string' && env.PROXY_USERNAME.trim()) {
    proxy.username = env.PROXY_USERNAME.trim();
  }
  if (typeof env.PROXY_PASSWORD === 'string' && env.PROXY_PASSWORD.trim()) {
    proxy.password = env.PROXY_PASSWORD.trim();
  }
  return proxy;
}

const geoProfile = resolveGeoProfile(process.env);
const proxyConfig = resolveProxyConfig(process.env);

const chromiumArgs = [
  '--disable-dev-shm-usage',
  '--disable-gpu',
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--no-first-run',
  '--no-zygote',
  '--disable-background-networking',
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-breakpad',
  '--disable-component-extensions-with-background-pages',
  '--disable-extensions',
  '--disable-features=Translate,BackForwardCache,MediaRouter,OptimizationHints',
  '--disable-blink-features=AutomationControlled',
  '--disable-ipc-flooding-protection',
  '--disable-renderer-backgrounding',
  '--disable-search-engine-choice-screen',
  '--memory-pressure-off'
];

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  host: process.env.HOST || '0.0.0.0',
  logLevel: process.env.LOG_LEVEL || 'info',
  nodeEnv: (process.env.NODE_ENV || 'development').trim().toLowerCase(),

  // API Security
  apiKey: resolveApiKey(process.env),

  // Model & Thinking Level Defaults
  defaultModel: process.env.DEFAULT_MODEL || DEFAULT_MODEL,
  defaultThinkingLevel: process.env.DEFAULT_THINKING_LEVEL || DEFAULT_THINKING_LEVEL,

  // Authentication & Gemini Web URLs
  authStatePath: path.resolve(process.cwd(), process.env.AUTH_STATE_PATH || 'auth_state.json'),
  geminiUrl: process.env.GEMINI_URL || 'https://gemini.google.com/app',

  // Browser Execution & Anti-Detect Options (headed Google Chrome by default)
  browserChannel: process.env.BROWSER_CHANNEL || 'chrome',
  headless: process.env.HEADLESS === 'true',
  userAgent: process.env.BROWSER_USER_AGENT || DEFAULT_USER_AGENT,
  locale: geoProfile.locale,
  timezoneId: geoProfile.timezoneId,
  proxy: proxyConfig,

  maxQueueSize: parseInt(process.env.MAX_QUEUE_SIZE || '50', 10),
  generationTimeoutMs: parseInt(process.env.GENERATION_TIMEOUT_MS || '180000', 10),
  waitStopButtonTimeoutMs: parseInt(process.env.WAIT_STOP_BUTTON_TIMEOUT_MS || '15000', 10),
  githubImportTimeoutMs: parseInt(process.env.GITHUB_IMPORT_TIMEOUT_MS || '10000', 10),

  // Humanized Timing Constants
  readingBaseDelayMs: 2000,
  readingWordDelayMs: 250,
  readingJitterMaxMs: 3000,
  typingDelayMinMs: 40,
  typingDelayMaxMs: 120,
  humanPauseMinMs: 500,
  humanPauseMaxMs: 1500,

  // Optimized Chromium flags for low-memory VPS environments (<= 2GB RAM)
  chromiumArgs,

  get browserLaunchOptions() {
    const opts = {
      channel: this.browserChannel,
      headless: this.headless,
      args: this.chromiumArgs,
      ignoreDefaultArgs: ['--enable-automation']
    };
    if (this.proxy) {
      opts.proxy = this.proxy;
    }
    return opts;
  }
};
