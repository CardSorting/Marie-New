/**
 * Performance Monitor Utility
 * 
 * Tracks FPS and logs long tasks to help identify performance regressions.
 * In production, it reports significant slowdowns back to the extension host.
 */

import { vscode } from './vscode';

class PerformanceMonitor {
    private lastFrameTime = performance.now();
    private frames = 0;
    private fps = 60;
    private isRunning = false;
    private longTaskObserver: PerformanceObserver | null = null;
    private reportThreshold = 100; // ms for long tasks

    constructor() {
        if (typeof PerformanceObserver !== 'undefined') {
            try {
                this.longTaskObserver = new PerformanceObserver((list) => {
                    for (const entry of list.getEntries()) {
                        if (entry.duration > this.reportThreshold) {
                            console.warn(`[Perf] Long Task detected: ${entry.duration.toFixed(2)}ms`);
                            this.reportSlowdown('Long Task', entry.duration);
                        }
                    }
                });
            } catch (e) {
                console.warn('[Perf] PerformanceObserver not supported');
            }
        }
    }

    public start() {
        if (this.isRunning) return;
        this.isRunning = true;
        this.longTaskObserver?.observe({ entryTypes: ['longtask'] });
        this.loop();
    }

    private loop = () => {
        if (!this.isRunning) return;

        const now = performance.now();
        this.frames++;

        if (now >= this.lastFrameTime + 1000) {
            this.fps = Math.round((this.frames * 1000) / (now - this.lastFrameTime));
            this.frames = 0;
            this.lastFrameTime = now;

            if (this.fps < 30) {
                console.warn(`[Perf] Low FPS detected: ${this.fps}`);
                this.reportSlowdown('Low FPS', this.fps);
            }
        }

        requestAnimationFrame(this.loop);
    };

    private reportSlowdown(type: string, value: number) {
        // Only report if we are likely in a production-like environment (not localhost)
        // or prioritize based on severity to avoid spamming the bridge
        vscode.postMessage({
            type: 'error',
            value: {
                message: `[Performance] ${type}: ${value.toFixed(2)}`,
                stack: `Current Path: ${window.location.pathname}`
            }
        });
    }

    public stop() {
        this.isRunning = false;
        this.longTaskObserver?.disconnect();
    }
}

export const performanceMonitor = new PerformanceMonitor();
export default performanceMonitor;
