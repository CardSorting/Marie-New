/**
 * Retry configuration and utilities for handling transient errors.
 */
export class RetryConfig {
    public maxRetries: number = 3;
    public baseDelayMs: number = 100;
    public maxDelayMs: number = 5000;
    public retryableErrors: string[] = [
        'ECONNRESET',
        'ETIMEDOUT',
        'ENOTFOUND',
        'timeout',
        'throttle',
        'rate limit',
        'too many requests'
    ];

    /**
     * Check if an error message indicates a retryable error.
     */
    public isRetryable(errorMessage: string): boolean {
        const lowerMessage = errorMessage.toLowerCase();
        return this.retryableErrors.some(err => lowerMessage.includes(err.toLowerCase()));
    }

    /**
     * Calculate exponential backoff delay.
     */
    public getBackoffDelay(attemptNumber: number): number {
        const delay = this.baseDelayMs * Math.pow(2, attemptNumber);
        // Add jitter (randomness) to prevent thundering herd
        const jitter = Math.random() * 0.3 * delay;
        return Math.min(delay + jitter, this.maxDelayMs);
    }
}

/**
 * Execute a function with retry logic.
 */
export async function withRetry<T>(
    fn: () => Promise<T>,
    config: RetryConfig,
    context: string
): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
        try {
            return await fn();
        } catch (error: any) {
            lastError = error;
            const errorMessage = error?.message || String(error);

            // Don't retry if error is not retryable
            if (!config.isRetryable(errorMessage)) {
                console.log(`[Marie] ${context}: Non-retryable error, failing immediately.`);
                throw error;
            }

            // Don't retry if we've exhausted attempts
            if (attempt >= config.maxRetries) {
                console.error(`[Marie] ${context}: Max retries (${config.maxRetries}) exceeded.`);
                throw error;
            }

            // Calculate backoff and retry
            const delay = config.getBackoffDelay(attempt);
            console.warn(`[Marie] ${context}: Attempt ${attempt + 1} failed, retrying in ${Math.round(delay)}ms... Error: ${errorMessage}`);
            await sleep(delay);
        }
    }

    // Should never reach here, but TypeScript needs it
    throw lastError || new Error(`${context}: Retry loop failed unexpectedly`);
}

/**
 * Sleep for a specified number of milliseconds.
 */
function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}
