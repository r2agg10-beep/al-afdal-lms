/**
 * Custom YouTube Player Engine (powered by official YouTube IFrame Player API)
 * Uses youtube-nocookie.com + custom controls + click shield + moving student watermark.
 */
(() => {
  "use strict";

  let apiPromise = null;

  function loadYouTubeApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (apiPromise) return apiPromise;
    apiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof prev === "function") prev();
        resolve();
      };
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(tag);
    });
    return apiPromise;
  }

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    const mm = String(m).padStart(2, "0");
    const ss = String(rem).padStart(2, "0");
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  class CustomYouTubeEngine {
    constructor(mountEl, { onReady } = {}) {
      this.mountEl = mountEl;
      this.onReady = onReady;
      this.player = null;
      this.timer = null;
      this.wmTimer = null;
      this.speed = 1;
      this.muted = false;
      this.isPlaying = false;
      this.currentVideoId = "";
      this.buildShell();
    }

    buildShell() {
      this.mountEl.innerHTML = `
        <div class="yt-engine" id="ytEngineRoot">
          <div class="yt-stage" id="ytStage">
            <div class="yt-iframe-host" id="ytIframeHost"></div>
            <div class="yt-click-shield" id="ytClickShield" title="تشغيل / إيقاف"></div>
            <div class="yt-watermark" id="ytWatermark" aria-hidden="true"></div>
            <button type="button" class="yt-center-play" id="ytCenterPlay" aria-label="تشغيل الفيديو">
              <svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>
            </button>
          </div>
          <div class="yt-controls">
            <div class="yt-seek-wrap">
              <input type="range" class="yt-seek" id="ytSeek" min="0" max="100" value="0" step="0.1" aria-label="تقديم وتأخير الفيديو" />
            </div>
            <div class="yt-bar">
              <div class="yt-bar-right">
                <button type="button" class="yt-ctrl-btn" id="ytPlayBtn" aria-label="تشغيل / إيقاف">
                  <svg class="ic-play" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>
                  <svg class="ic-pause" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>
                </button>
                <button type="button" class="yt-ctrl-btn" id="ytRewindBtn" title="-10 ثواني" aria-label="رجوع 10 ثواني">−10</button>
                <button type="button" class="yt-ctrl-btn" id="ytForwardBtn" title="+10 ثواني" aria-label="تقديم 10 ثواني">+10</button>
                <button type="button" class="yt-ctrl-btn" id="ytMuteBtn" aria-label="كتم الصوت">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
                </button>
                <span class="yt-time bidi-ltr" id="ytTime" dir="ltr">00:00 / 00:00</span>
              </div>
              <div class="yt-bar-left">
                <select class="yt-speed" id="ytSpeed" aria-label="سرعة التشغيل">
                  <option value="0.75">0.75x</option>
                  <option value="1" selected>1x</option>
                  <option value="1.25">1.25x</option>
                  <option value="1.5">1.5x</option>
                  <option value="2">2x</option>
                </select>
                <button type="button" class="yt-ctrl-btn" id="ytFsBtn" title="ملء الشاشة" aria-label="ملء الشاشة">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>
                </button>
              </div>
            </div>
          </div>
        </div>`;

      this.root = this.mountEl.querySelector("#ytEngineRoot");
      this.stage = this.mountEl.querySelector("#ytStage");
      this.watermark = this.mountEl.querySelector("#ytWatermark");
      this.centerPlay = this.mountEl.querySelector("#ytCenterPlay");
      this.playBtn = this.mountEl.querySelector("#ytPlayBtn");
      this.seek = this.mountEl.querySelector("#ytSeek");
      this.timeEl = this.mountEl.querySelector("#ytTime");
      this.speedEl = this.mountEl.querySelector("#ytSpeed");

      this.mountEl.querySelector("#ytClickShield").addEventListener("click", () => this.togglePlay());
      this.mountEl.querySelector("#ytClickShield").addEventListener("contextmenu", (e) => e.preventDefault());
      this.centerPlay.addEventListener("click", () => this.togglePlay());
      this.playBtn.addEventListener("click", () => this.togglePlay());
      this.mountEl.querySelector("#ytRewindBtn").addEventListener("click", () => this.jump(-10));
      this.mountEl.querySelector("#ytForwardBtn").addEventListener("click", () => this.jump(10));
      this.mountEl.querySelector("#ytMuteBtn").addEventListener("click", () => this.toggleMute());
      this.mountEl.querySelector("#ytFsBtn").addEventListener("click", () => this.toggleFullscreen());

      this.seek.addEventListener("input", () => {
        if (!this.player || !this.player.getDuration) return;
        const dur = this.player.getDuration();
        if (dur > 0) this.player.seekTo((Number(this.seek.value) / 100) * dur, true);
      });

      this.speedEl.addEventListener("change", () => {
        this.speed = Number(this.speedEl.value) || 1;
        if (this.player && this.player.setPlaybackRate) this.player.setPlaybackRate(this.speed);
      });
    }

    setWatermark(text) {
      this.watermark.textContent = text;
      clearInterval(this.wmTimer);
      const move = () => {
        const top = 12 + Math.random() * 64;
        const left = 8 + Math.random() * 58;
        this.watermark.style.top = `${top}%`;
        this.watermark.style.left = `${left}%`;
      };
      move();
      this.wmTimer = setInterval(move, 6500);
    }

    async load(videoId, watermarkText = "") {
      this.currentVideoId = videoId;
      if (watermarkText) this.setWatermark(watermarkText);
      await loadYouTubeApi();

      if (this.player && this.player.loadVideoById) {
        this.player.cueVideoById(videoId);
        this.setPlayingUI(false);
        return;
      }

      this.player = new window.YT.Player("ytIframeHost", {
        videoId,
        host: "https://www.youtube-nocookie.com",
        playerVars: {
          controls: 0,
          modestbranding: 1,
          rel: 0,
          iv_load_policy: 3,
          disablekb: 1,
          playsinline: 1,
          fs: 0,
        },
        events: {
          onReady: () => {
            this.startTick();
            if (typeof this.onReady === "function") this.onReady();
          },
          onStateChange: (ev) => {
            const playing = ev.data === window.YT.PlayerState.PLAYING;
            this.setPlayingUI(playing);
          },
        },
      });
    }

    setPlayingUI(playing) {
      this.isPlaying = playing;
      this.root.classList.toggle("is-playing", playing);
    }

    togglePlay() {
      if (!this.player || !this.player.playVideo) return;
      if (this.isPlaying) this.player.pauseVideo();
      else this.player.playVideo();
    }

    jump(delta) {
      if (!this.player || !this.player.getCurrentTime) return;
      const next = Math.max(0, this.player.getCurrentTime() + delta);
      this.player.seekTo(next, true);
    }

    toggleMute() {
      if (!this.player || !this.player.mute) return;
      this.muted = !this.muted;
      if (this.muted) this.player.mute();
      else this.player.unMute();
    }

    toggleFullscreen() {
      if (!document.fullscreenElement) {
        this.root.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    }

    startTick() {
      clearInterval(this.timer);
      this.timer = setInterval(() => {
        if (!this.player || !this.player.getDuration) return;
        const dur = this.player.getDuration() || 0;
        const cur = this.player.getCurrentTime() || 0;
        if (dur > 0) {
          this.seek.value = String((cur / dur) * 100);
          this.timeEl.textContent = `${fmtTime(cur)} / ${fmtTime(dur)}`;
        }
      }, 350);
    }

    destroy() {
      clearInterval(this.timer);
      clearInterval(this.wmTimer);
      if (this.player && this.player.destroy) {
        try { this.player.destroy(); } catch { /* ignore */ }
      }
      this.player = null;
    }
  }

  window.CustomYouTubeEngine = CustomYouTubeEngine;
})();
