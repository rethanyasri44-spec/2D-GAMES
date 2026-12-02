'use strict';

(() => {
  const GAME_TITLE = 'Cinder Aperture';
  const MAX_DEVICE_PIXEL_RATIO = 2;

  const GameState = Object.freeze({
    LOADING: 'loading',
    READY: 'ready',
  });

  /**
   * Coordinates initialization, responsive canvas sizing, loading screen
   * transitions, and the core animation loop for Cinder Aperture.
   */
  class CinderApertureApp {
    constructor() {
      this.container = document.getElementById('game-container');
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
      this.loadingScreen = document.getElementById('loading-screen');
      this.loadingBarFill = document.getElementById('loading-bar-fill');
      this.loadingStatus = document.getElementById('loading-status');

      this.state = GameState.LOADING;
      this.viewport = { width: 0, height: 0, dpr: 1 };
      this.lastTimestamp = 0;
      this.animationFrameId = null;

      this.handleResize = this.resizeCanvas.bind(this);
      this.loop = this.loop.bind(this);
    }

    /**
     * Boots the application: sets up responsive sizing, runs initial loading,
     * and starts the render loop.
     */
    async init() {
      if (!this.container || !this.canvas || !this.ctx) {
        throw new Error('Required game DOM elements are missing.');
      }

      this.resizeCanvas();
      this.bindEvents();
      this.startLoop();

      await this.loadInitialResources();
      this.finishLoading();
    }

    bindEvents() {
      window.addEventListener('resize', this.handleResize);

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(this.handleResize);
        this.resizeObserver.observe(this.container);
      }
    }

    /**
     * Matches the canvas backing store to the container dimensions and DPR
     * so rendering stays crisp across screen sizes.
     */
    resizeCanvas() {
      const rect = this.container.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_PIXEL_RATIO);

      if (
        this.viewport.width === width &&
        this.viewport.height === height &&
        this.viewport.dpr === dpr
      ) {
        return;
      }

      this.viewport = { width, height, dpr };
      this.canvas.width = Math.floor(width * dpr);
      this.canvas.height = Math.floor(height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    /**
     * Placeholder initialization sequence for future asset/audio preloading.
     */
    async loadInitialResources() {
      const steps = [
        { progress: 30, label: 'Preparing canvas...' },
        { progress: 70, label: 'Calibrating viewport...' },
        { progress: 100, label: 'Ready' },
      ];

      for (const step of steps) {
        this.updateLoadingUI(step.progress, step.label);
        await this.wait(220);
      }
    }

    updateLoadingUI(progress, label) {
      if (this.loadingBarFill) {
        this.loadingBarFill.style.width = `${progress}%`;
      }
      if (this.loadingStatus) {
        this.loadingStatus.textContent = label;
      }
    }

    finishLoading() {
      this.state = GameState.READY;
      if (this.loadingScreen) {
        this.loadingScreen.classList.add('is-hidden');
      }
    }

    startLoop() {
      if (this.animationFrameId !== null) {
        return;
      }
      this.lastTimestamp = performance.now();
      this.animationFrameId = requestAnimationFrame(this.loop);
    }

    loop(timestamp) {
      const deltaSeconds = Math.min((timestamp - this.lastTimestamp) / 1000, 0.1);
      this.lastTimestamp = timestamp;

      this.update(deltaSeconds);
      this.render();

      this.animationFrameId = requestAnimationFrame(this.loop);
    }

    update(_deltaSeconds) {
      // Gameplay systems will be added here in future milestones.
    }

    render() {
      const { width, height } = this.viewport;
      const ctx = this.ctx;

      // Clear and draw ambient background frame.
      const gradient = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        0,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.65
      );
      gradient.addColorStop(0, '#1d1316');
      gradient.addColorStop(1, '#09080a');

      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      if (this.state !== GameState.READY) {
        return;
      }

      // Minimal ready-state canvas indicator (no gameplay implemented yet).
      const centerX = width * 0.5;
      const centerY = height * 0.5;
      const radius = Math.min(width, height) * 0.08;

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 138, 76, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(245, 237, 228, 0.65)';
      ctx.font = '500 14px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(GAME_TITLE, centerX, centerY + radius + 28);
      ctx.restore();
    }

    wait(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    const app = new CinderApertureApp();
    app.init().catch((error) => {
      console.error('Failed to initialize Cinder Aperture:', error);
      const status = document.getElementById('loading-status');
      if (status) {
        status.textContent = 'Initialization failed.';
      }
    });
  });
})();
