import { LOOP } from '../config/constants.js';

/**
 * Fixed/delta timestep game loop supporting dynamic time dilation (timeScale).
 * Clamps frame delta so tab switches or stalls never cause tunneling spikes.
 */
export class GameLoop {
  constructor() {
    this._rafId = null;
    this._running = false;
    this._lastTime = 0;
    this._elapsed = 0;
    this._timeScale = LOOP.DEFAULT_TIME_SCALE;
    this._updateHandler = null;
    this._renderHandler = null;
    this._tick = this._tick.bind(this);
  }

  /** @param {(ctx: { delta: number, rawDelta: number, elapsed: number, timeScale: number }) => void} fn */
  setUpdateHandler(fn) {
    this._updateHandler = fn;
  }

  /** @param {() => void} fn */
  setRenderHandler(fn) {
    this._renderHandler = fn;
  }

  /** @param {number} scale */
  setTimeScale(scale) {
    this._timeScale = Math.max(0, scale);
  }

  /** @returns {number} */
  getTimeScale() {
    return this._timeScale;
  }

  /** @returns {boolean} */
  isRunning() {
    return this._running;
  }

  start() {
    if (this._running) return;
    this._running = true;
    this._lastTime = performance.now();
    this._rafId = requestAnimationFrame(this._tick);
  }

  stop() {
    if (!this._running) return;
    this._running = false;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  _tick(now) {
    if (!this._running) return;

    const rawDelta = Math.min((now - this._lastTime) / 1000, LOOP.MAX_DELTA);
    this._lastTime = now;

    const scaledDelta = rawDelta * this._timeScale;
    this._elapsed += scaledDelta;

    if (this._updateHandler) {
      this._updateHandler({
        delta: scaledDelta,
        rawDelta,
        elapsed: this._elapsed,
        timeScale: this._timeScale,
      });
    }

    if (this._renderHandler) {
      this._renderHandler();
    }

    this._rafId = requestAnimationFrame(this._tick);
  }
}
