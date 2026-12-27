import { STAGE_THEMES, STYLE_RANKS } from '../config/constants.js';

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/**
 * Clean retro HUD (Phase 5 Final Polish):
 * - Live-3D Title Screen with 1-glance 4-badge Tomato Legend & big pulsing PLAY NOW button
 * - Dedicated ESC Pause Menu (RESUME, RESTART, MUTE / UNMUTE)
 * - Corner Mute indicator synced with M key
 * - Polished Victory (MM:SS, Peak Style Rank, Thugs KO, Stage Cleared) & Defeat overlays
 * - All Phase 2 removals strictly preserved (no top-right surface text, painted %, or clicker).
 */
export class HUDManager {
  constructor() {
    this.overlay = document.getElementById('hud-overlay');
    this.enterButton = document.getElementById('hud-enter-btn');
    this.errorEl = document.getElementById('hud-error');
    this.crosshair = document.getElementById('crosshair');

    this.muteBtn = document.getElementById('hud-mute-btn');
    this.pauseOverlay = document.getElementById('hud-pause-overlay');
    this.btnResume = document.getElementById('btn-resume');
    this.btnPauseRestart = document.getElementById('btn-pause-restart');
    this.btnPauseMute = document.getElementById('btn-pause-mute');

    this.gameHud = document.getElementById('game-hud');
    this.topCenter = document.getElementById('hud-top-center');
    this.bossPanel = document.getElementById('hud-boss-panel');
    this.bossFill = document.getElementById('hud-boss-fill');
    this.bossHpText = document.getElementById('hud-boss-hp-text');
    this.busIcon = document.getElementById('hud-bus-icon');
    this.stageBadge = document.getElementById('hud-stage-badge');
    this.tutorialCard = document.getElementById('hud-tutorial-card');
    this.tutStepLabel = document.getElementById('tut-step-label');
    this.tutPrompt = document.getElementById('tut-prompt');
    this.tutSubhint = document.getElementById('tut-subhint');
    this.tutSegs = this.tutorialCard ? Array.from(this.tutorialCard.querySelectorAll('.tut-seg')) : [];
    this.calloutEl = document.getElementById('hud-callout');
    this.eatBadge = document.getElementById('hud-eat-badge');

    this.stylePanel = document.getElementById('hud-style');
    this.styleRankEl = document.getElementById('hud-style-rank');
    this.styleLabelEl = document.getElementById('hud-style-label');
    this.styleFill = document.getElementById('hud-style-fill');

    this.hpTextEl = document.getElementById('hud-hp-text');
    this.hpFill = document.getElementById('hud-hp-fill');
    this.slowMoPanel = document.getElementById('hud-slowmo-panel');
    this.slowMoTextEl = document.getElementById('hud-slowmo-text');
    this.slowMoFill = document.getElementById('hud-slowmo-fill');
    this.dashPanel = document.getElementById('hud-dash-panel');
    this.dashTextEl = document.getElementById('hud-dash-text');
    this.dashFill = document.getElementById('hud-dash-fill');

    this.grabPrompt = document.getElementById('hud-grab-prompt');
    this.radialSpeedLines = document.getElementById('radial-speed-lines');
    this.speedAura = document.getElementById('speed-aura');
    this.rushAura = document.getElementById('rush-aura');
    this.slowMoVignette = document.getElementById('slowmo-vignette');
    this.damageFlash = document.getElementById('damage-flash');

    this.endOverlay = document.getElementById('hud-end-overlay');
    this.endTitle = document.getElementById('hud-end-title');
    this.endSub = document.getElementById('hud-end-sub');
    this.stat1 = document.getElementById('stat-1');
    this.stat2 = document.getElementById('stat-2');
    this.stat3 = document.getElementById('stat-3');
    this.stat4 = document.getElementById('stat-4');
    this.btnRetry = document.getElementById('btn-retry-stage');

    this._calloutTimer = 0;
    this._refillFlashTimer = 0;
    this._tutFlashTimer = 0;
    this._lastOnRed = null;
    this._lastIsRushing = false;
    this._lastDashText = '';
    this._lastPromptMode = 'none';
    this._lastRankId = 'D';
    this._lastRankIdx = 0;
    this._lastStage = -1;

    this._onEnterCallback = null;
    this._onResumeCallback = null;
    this._onRestartCallback = null;
    this._onMuteToggleCallback = null;
    this._onRetryCallback = null;

    if (this.overlay) {
      this.overlay.addEventListener('click', (e) => {
        if (e.target === this.enterButton) e.stopPropagation();
        this.clearError();
        if (this._onEnterCallback) this._onEnterCallback();
      });
    }
    if (this.enterButton) {
      this.enterButton.addEventListener('click', (e) => {
        e.stopPropagation();
        this.clearError();
        if (this._onEnterCallback) this._onEnterCallback();
      });
    }
    if (this.btnResume) this.btnResume.addEventListener('click', () => this._onResumeCallback && this._onResumeCallback());
    if (this.btnPauseRestart) this.btnPauseRestart.addEventListener('click', () => this._onRestartCallback && this._onRestartCallback());
    if (this.btnPauseMute) this.btnPauseMute.addEventListener('click', () => this._onMuteToggleCallback && this._onMuteToggleCallback());
    if (this.muteBtn) this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this._onMuteToggleCallback) this._onMuteToggleCallback();
    });
    if (this.btnRetry) this.btnRetry.addEventListener('click', () => this._onRetryCallback && this._onRetryCallback());
  }

  onEnterClick(cb) { this._onEnterCallback = cb; }
  onResumeClick(cb) { this._onResumeCallback = cb; }
  onRestartClick(cb) { this._onRestartCallback = cb; }
  onMuteToggle(cb) { this._onMuteToggleCallback = cb; }
  onRetryStage(cb) { this._onRetryCallback = cb; }

  setMuted(muted) {
    if (this.muteBtn) {
      this.muteBtn.classList.toggle('is-muted', muted);
      this.muteBtn.textContent = muted ? 'MUTED [M]' : 'SFX ON [M]';
    }
    if (this.btnPauseMute) {
      this.btnPauseMute.textContent = muted ? 'Unmute Audio [M]' : 'Mute Audio [M]';
    }
  }

  showCallout(text, duration = 1.25, color = '#ffe66d') {
    if (!this.calloutEl) return;
    this.calloutEl.textContent = text;
    this.calloutEl.style.color = color;
    this.calloutEl.classList.add('is-visible');
    this._calloutTimer = duration;
  }

  setTutorialVisible(visible) {
    if (this.tutorialCard) this.tutorialCard.classList.toggle('is-visible', visible);
    if (this.bossPanel) this.bossPanel.style.display = visible ? 'none' : 'block';
    if (this.stageBadge) this.stageBadge.style.display = visible ? 'none' : 'inline-block';
  }

  setTutorialStep(step, title, promptHtml, subhint = '', isWarn = false) {
    if (this.tutStepLabel) this.tutStepLabel.textContent = `STEP ${step} / 4 — ${title}`;
    if (this.tutPrompt) this.tutPrompt.innerHTML = promptHtml;
    if (this.tutSubhint) {
      this.tutSubhint.textContent = subhint;
      this.tutSubhint.classList.toggle('is-warn', Boolean(isWarn));
    }
    for (const seg of this.tutSegs) {
      const idx = Number(seg.dataset.seg);
      seg.classList.toggle('is-done', idx < step);
      seg.classList.toggle('is-active', idx === step);
    }
  }

  setTutorialSubhint(text, isWarn = false) {
    if (!this.tutSubhint) return;
    this.tutSubhint.textContent = text;
    this.tutSubhint.classList.toggle('is-warn', Boolean(isWarn));
  }

  flashTutorialComplete() {
    this._tutFlashTimer = 0.4;
    if (this.tutorialCard) this.tutorialCard.classList.add('is-step-done');
    if (this.tutStepLabel && !this.tutStepLabel.textContent.startsWith('✓')) {
      this.tutStepLabel.textContent = `✓ ${this.tutStepLabel.textContent}`;
    }
  }

  flashSlowMoRefill() {
    this._refillFlashTimer = 0.42;
    if (this.slowMoPanel) this.slowMoPanel.classList.add('is-refill-flash');
  }

  hideEndScreen() {
    if (this.endOverlay) this.endOverlay.classList.remove('is-visible');
  }

  showVictory({ timeSec, peakRankId, kos, stageCleared }) {
    if (!this.endOverlay) return;
    if (this.pauseOverlay) this.pauseOverlay.classList.remove('is-visible');
    this.endTitle.textContent = 'La Tomatina Saved!';
    this.endTitle.style.color = '#ffe66d';
    this.endSub.textContent = 'El Alcalde Limpio was drenched!';
    this.stat1.textContent = `Time: ${formatClock(timeSec)}`;
    this.stat2.textContent = `Peak Rank: ${peakRankId}`;
    this.stat3.textContent = `Thugs KO: ${kos}`;
    this.stat4.textContent = `Cleared: Stage ${stageCleared}`;
    this.btnRetry.textContent = 'Play Again';
    this.endOverlay.classList.add('is-visible');
  }

  showDefeat(reason, { timeSec, mayorHpPct, kos }) {
    if (!this.endOverlay) return;
    if (this.pauseOverlay) this.pauseOverlay.classList.remove('is-visible');
    this.endTitle.textContent = reason === 'escaped' ? 'The Festival Was Cleaned!' : 'Knocked Out!';
    this.endTitle.style.color = '#ff4b4b';
    this.endSub.textContent = reason === 'escaped' ? 'The Mayor reached City Hall Gate!' : 'Overwhelmed by Hard Tomatoes!';
    this.stat1.textContent = `Mayor HP Left: ${Math.max(0, Math.round(mayorHpPct))}%`;
    this.stat2.textContent = `Survived: ${formatClock(timeSec)}`;
    this.stat3.textContent = `Thugs KO: ${kos}`;
    this.stat4.textContent = reason === 'escaped' ? 'Bus Escaped' : 'Player KO';
    this.btnRetry.textContent = 'Retry (R)';
    this.endOverlay.classList.add('is-visible');
  }

  setLocked(locked, hasEntered = false) {
    // Show Title Card only before first entry; show clean ESC PAUSE overlay if unlocked after entering!
    if (this.overlay) this.overlay.classList.toggle('is-hidden', locked || hasEntered);
    if (this.pauseOverlay) this.pauseOverlay.classList.toggle('is-visible', !locked && hasEntered);

    if (this.crosshair) {
      this.crosshair.classList.toggle('is-visible', locked);
      if (!locked) this.crosshair.classList.remove('is-catch', 'is-dodge');
    }
    if (this.gameHud) this.gameHud.classList.toggle('is-visible', locked);
    if (this.topCenter) this.topCenter.classList.toggle('is-visible', locked);
    if (this.stylePanel) this.stylePanel.classList.toggle('is-visible', locked);

    if (!locked) {
      if (this.grabPrompt) this.grabPrompt.classList.remove('is-visible', 'is-catch', 'is-dodge');
      if (this.speedAura) this.speedAura.classList.remove('is-active');
      if (this.radialSpeedLines) {
        this.radialSpeedLines.style.opacity = '0';
        this.radialSpeedLines.classList.remove('is-crimson');
      }
      if (this.rushAura) this.rushAura.classList.remove('is-active', 'is-chili');
      if (this.slowMoVignette) this.slowMoVignette.classList.remove('is-active');
      if (this.damageFlash) this.damageFlash.style.opacity = '0';
      this._lastOnRed = null;
      this._lastIsRushing = false;
      this._lastPromptMode = 'none';
    }
  }

  updateGameplayHUD(state) {
    const {
      delta, stageLevel, bossHp, bossMaxHp, busProgress,
      hp, maxHp, damageFlash, stamina, maxStamina, inSlowMo,
      onRedPaint, isRushing, isChiliRush, horizSpeed = 0,
      isDashing, dashReadyRatio, dashRemaining,
      holdingHard, promptMode, styleScore,
    } = state;

    if (this._calloutTimer > 0) {
      this._calloutTimer = Math.max(0, this._calloutTimer - delta);
      if (this._calloutTimer <= 0 && this.calloutEl) this.calloutEl.classList.remove('is-visible');
    }

    if (this._refillFlashTimer > 0) {
      this._refillFlashTimer = Math.max(0, this._refillFlashTimer - delta);
      if (this._refillFlashTimer <= 0 && this.slowMoPanel) this.slowMoPanel.classList.remove('is-refill-flash');
    }

    if (this._tutFlashTimer > 0) {
      this._tutFlashTimer = Math.max(0, this._tutFlashTimer - delta);
      if (this._tutFlashTimer <= 0 && this.tutorialCard) this.tutorialCard.classList.remove('is-step-done');
    }

    if (this.bossFill) this.bossFill.style.width = `${Math.max(0, (bossHp / bossMaxHp) * 100).toFixed(1)}%`;
    if (this.bossHpText) this.bossHpText.textContent = `${Math.ceil(bossHp)} / ${bossMaxHp}`;
    if (this.busIcon) this.busIcon.style.left = `${(busProgress * 100).toFixed(1)}%`;

    if (stageLevel !== this._lastStage && this.stageBadge) {
      this._lastStage = stageLevel;
      const isFinal = stageLevel >= 2;
      const t = STAGE_THEMES[isFinal ? 2 : 1];
      this.stageBadge.textContent = isFinal ? `Stage 2 — Final · ${t.name}` : `Stage 1 · ${t.name}`;
    }

    let rank = STYLE_RANKS[0];
    let rankIdx = 0;
    let nextMin = STYLE_RANKS[1].min;
    for (let i = STYLE_RANKS.length - 1; i >= 0; i--) {
      if (styleScore >= STYLE_RANKS[i].min) {
        rank = STYLE_RANKS[i];
        rankIdx = i;
        nextMin = STYLE_RANKS[i + 1]?.min ?? rank.min + 35;
        break;
      }
    }
    this._lastRankIdx = rankIdx;
    if (rank.id !== this._lastRankId && this.styleRankEl && this.styleLabelEl) {
      this._lastRankId = rank.id;
      this.styleRankEl.textContent = rank.id;
      this.styleRankEl.style.color = rank.color;
      this.styleLabelEl.textContent = rank.label;
    }
    if (this.styleFill) {
      this.styleFill.style.width = `${Math.max(0, Math.min(100, ((styleScore - rank.min) / Math.max(1, nextMin - rank.min)) * 100)).toFixed(0)}%`;
      this.styleFill.style.background = rank.color;
    }

    if (this.hpFill) this.hpFill.style.width = `${Math.max(0, (hp / maxHp) * 100).toFixed(0)}%`;
    if (this.hpTextEl) this.hpTextEl.textContent = `${Math.ceil(hp)}`;

    if (this.slowMoFill) this.slowMoFill.style.width = `${Math.max(0, (stamina / maxStamina) * 100).toFixed(0)}%`;
    if (this.slowMoTextEl) {
      this.slowMoTextEl.textContent = this._refillFlashTimer > 0 ? '+SLOW-MO!' : `${Math.round(stamina)}`;
    }
    if (this.slowMoPanel) {
      this.slowMoPanel.classList.toggle('is-fast-charge', onRedPaint && !inSlowMo && stamina < maxStamina - 1);
    }

    if (this.eatBadge) this.eatBadge.classList.toggle('is-visible', holdingHard);
    if (this.slowMoVignette) this.slowMoVignette.classList.toggle('is-active', inSlowMo);
    if (this.rushAura) {
      this.rushAura.classList.toggle('is-active', isRushing);
      this.rushAura.classList.toggle('is-chili', isRushing && isChiliRush);
    }
    if (this.damageFlash) this.damageFlash.style.opacity = damageFlash > 0.01 ? `${(damageFlash * 0.85).toFixed(2)}` : '0';

    if (this.radialSpeedLines) {
      if (inSlowMo || horizSpeed < 6.0) {
        this.radialSpeedLines.style.opacity = '0';
      } else {
        const norm = Math.max(0, Math.min(1, (horizSpeed - 6.0) / 14.0));
        const modeBoost = isRushing ? 0.65 : onRedPaint ? 0.45 : 0.24;
        this.radialSpeedLines.style.opacity = Math.min(0.75, norm * modeBoost).toFixed(2);
        this.radialSpeedLines.classList.toggle('is-crimson', Boolean(isRushing || onRedPaint));
      }
    }

    if (onRedPaint !== this._lastOnRed || Boolean(isRushing) !== this._lastIsRushing) {
      this._lastOnRed = onRedPaint;
      this._lastIsRushing = Boolean(isRushing);
      if (this.dashPanel) this.dashPanel.classList.toggle('is-red-boost', onRedPaint || this._lastIsRushing);
      if (this.speedAura) this.speedAura.classList.toggle('is-active', onRedPaint || this._lastIsRushing);
    }

    if (this.dashFill && this.dashTextEl) {
      const clamped = Math.max(0, Math.min(1, dashReadyRatio));
      this.dashFill.style.width = `${(clamped * 100).toFixed(0)}%`;
      const isReady = clamped >= 0.999 && !isDashing;
      const label = isDashing ? 'Slide!' : isReady ? 'Ready' : `${dashRemaining.toFixed(1)}s`;
      if (label !== this._lastDashText) { this._lastDashText = label; this.dashTextEl.textContent = label; }
    }

    if (promptMode !== this._lastPromptMode) {
      this._lastPromptMode = promptMode;
      if (this.crosshair) {
        this.crosshair.classList.toggle('is-catch', promptMode === 'catch');
        this.crosshair.classList.toggle('is-dodge', promptMode === 'dodge');
      }
      if (this.grabPrompt) {
        this.grabPrompt.classList.toggle('is-visible', promptMode !== 'none');
        this.grabPrompt.classList.toggle('is-catch', promptMode === 'catch');
        this.grabPrompt.classList.toggle('is-dodge', promptMode === 'dodge');
        if (promptMode === 'catch') this.grabPrompt.textContent = 'CATCH!';
        else if (promptMode === 'dodge') this.grabPrompt.textContent = 'DODGE!';
        else if (promptMode === 'grab') this.grabPrompt.textContent = 'Click to Grab Tomato';
      }
    }
  }

  getRankId() { return this._lastRankId || 'D'; }
  getRankIndex() { return this._lastRankIdx || 0; }
  showError(msg) { if (this.errorEl) this.errorEl.textContent = msg; }
  clearError() { if (this.errorEl) this.errorEl.textContent = ''; }
  dispose() {}
}
