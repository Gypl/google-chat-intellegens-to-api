import PQueue from 'p-queue';
import { config } from './config.js';
import { GithubImportError, QueueFullError, SessionExpiredError } from './errors.js';
import { browserWorker } from './browser.js';

/**
 * Counts words in an assistant response string or `{ content }` object.
 */
export function countResponseWords(response) {
  const text = typeof response === 'string' ? response : (response?.content ?? '');
  if (typeof text !== 'string' || !text.trim()) {
    return 0;
  }
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Computes human-like reading delay before starting the next request:
 * Base_Delay (2000ms) + (Response_Words_Count * 250ms) + Random_Jitter (0-3000ms).
 * For the first request after server start (no previous response), words = 0.
 */
export function calculateReadingDelayMs(previousResponse, randomFn = Math.random) {
  const baseDelay = config.readingBaseDelayMs;
  const wordCount = countResponseWords(previousResponse);
  const wordDelay = wordCount * config.readingWordDelayMs;
  const jitter = Math.floor(randomFn() * (config.readingJitterMaxMs + 1));
  return baseDelay + wordDelay + jitter;
}

export class RequestDispatcher {
  constructor() {
    this.queue = new PQueue({ concurrency: 1 });
    this.maxQueueSize = config.maxQueueSize; // 50
    this.isPausedForAuth = false;
    this.lastResponse = null;
    this.sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Returns current queue diagnostics.
   */
  get stats() {
    return {
      waiting: this.queue.size,
      running: this.queue.pending,
      maxQueueSize: this.maxQueueSize,
      isPausedForAuth: this.isPausedForAuth
    };
  }

  /**
   * Enqueues a prompt request to the FIFO queue.
   * Throws QueueFullError (HTTP 429) if queue waiting count >= 50.
   */
  async enqueue({
    prompt,
    action = 'continue',
    chatId = null,
    model = config.defaultModel,
    thinkingLevel = config.defaultThinkingLevel,
    githubRepo = null
  }) {
    // If paused due to expired session, reject immediately with 401
    if (this.isPausedForAuth) {
      throw new SessionExpiredError();
    }

    // Strict FIFO queue limit check: if 50 waiting, instantly reject with 429
    if (this.queue.size >= this.maxQueueSize) {
      throw new QueueFullError('Queue is full');
    }

    // Schedule task in strict FIFO order
    return this.queue.add(async () => {
      try {
        // Emulate human reading pause before processing the next prompt
        const readingDelayMs = calculateReadingDelayMs(this.lastResponse);
        if (readingDelayMs > 0) {
          console.info(`[RequestDispatcher] Humanized reading pause: ${readingDelayMs}ms...`);
          await this.sleep(readingDelayMs);
        }

        const result = await browserWorker.sendMessage(prompt, action, chatId, {
          model,
          thinkingLevel,
          githubRepo
        });
        this.lastResponse = result;
        return result;
      } catch (err) {
        if (err instanceof SessionExpiredError) {
          console.error('[RequestDispatcher] Session expired during request. Pausing and clearing queue.');
          this.isPausedForAuth = true;
          this.queue.clear();
        } else if (err instanceof GithubImportError) {
          console.warn(`[RequestDispatcher] GitHub import failed: ${err.message}`);
        }
        throw err;
      }
    });
  }

  /**
   * Resumes queue once new authentication is provided.
   */
  resume() {
    this.isPausedForAuth = false;
  }
}

export const requestDispatcher = new RequestDispatcher();
