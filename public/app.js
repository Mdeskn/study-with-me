(() => {
  const STORAGE_KEY = 'swm-state-v1';

  const METHOD_DEFS = {
    pomodoro: {
      label: 'Pomodoro',
      phases: [
        { key: 'work', label: 'pomodoro', minutes: 25 },
        { key: 'short', label: 'short break', minutes: 5 },
        { key: 'long', label: 'long break', minutes: 15 },
      ],
    },
    '5217': {
      label: '52/17',
      phases: [
        { key: 'work', label: 'work', minutes: 52 },
        { key: 'break', label: 'break', minutes: 17 },
      ],
    },
    ultradian: {
      label: 'Ultradian',
      phases: [
        { key: 'work', label: 'work', minutes: 90 },
        { key: 'break', label: 'break', minutes: 20 },
      ],
    },
    custom: {
      label: 'Custom',
      phases: [
        { key: 'work', label: 'work', minutes: 25 },
        { key: 'break', label: 'break', minutes: 5 },
      ],
    },
  };

  // Explicit order, since '5217' is a canonical-integer object key and
  // JS always sorts those before string keys in Object.keys().
  const METHOD_ORDER = ['pomodoro', '5217', 'ultradian', 'custom'];

  const defaultState = {
    method: 'pomodoro',
    autoStart: true,
    background: 0,
    musicSource: null,
    overrides: {}, // { [methodKey]: { [phaseKey]: minutes } }
  };

  let persisted = {};
  try {
    persisted = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch (e) {
    persisted = {};
  }
  const state = { ...defaultState, ...persisted, overrides: { ...(persisted.overrides || {}) } };

  let phaseIndex = 0;
  let remainingSeconds = getPhaseMinutes(state.method, 0) * 60;
  let running = false;
  let intervalId = null;
  let pomodoroWorkCount = 0;

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function getPhases(methodKey) {
    return METHOD_DEFS[methodKey].phases;
  }

  function getPhaseMinutes(methodKey, index) {
    const phase = getPhases(methodKey)[index];
    const override = state.overrides[methodKey]?.[phase.key];
    return override ?? phase.minutes;
  }

  // ---------- Timer ----------

  const timerEl = document.getElementById('timer');
  const startBtn = document.getElementById('start-btn');
  const resetBtn = document.getElementById('reset-btn');
  const methodTabsEl = document.getElementById('method-tabs');
  const phaseTabsEl = document.getElementById('phase-tabs');

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = Math.floor(seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }

  function currentPhase() {
    return getPhases(state.method)[phaseIndex];
  }

  function render() {
    renderMethodTabs();
    renderPhaseTabs();
    timerEl.textContent = formatTime(remainingSeconds);
    startBtn.textContent = running ? 'pause' : 'start';
    document.body.dataset.phase = currentPhase().key;
    document.title = `${formatTime(remainingSeconds)} | ${currentPhase().label} - study with me`;
  }

  function renderMethodTabs() {
    methodTabsEl.innerHTML = '';
    METHOD_ORDER.forEach((key) => {
      const btn = document.createElement('button');
      btn.textContent = METHOD_DEFS[key].label;
      btn.className = key === state.method ? 'active' : '';
      btn.addEventListener('click', () => selectMethod(key));
      methodTabsEl.appendChild(btn);
    });
  }

  function renderPhaseTabs() {
    phaseTabsEl.innerHTML = '';
    getPhases(state.method).forEach((phase, index) => {
      const btn = document.createElement('button');
      btn.textContent = phase.label;
      btn.className = index === phaseIndex ? 'active' : '';
      btn.addEventListener('click', () => selectPhase(index));
      phaseTabsEl.appendChild(btn);
    });
  }

  function selectMethod(key) {
    stopTimer();
    state.method = key;
    phaseIndex = 0;
    pomodoroWorkCount = 0;
    remainingSeconds = getPhaseMinutes(key, 0) * 60;
    save();
    render();
  }

  function selectPhase(index) {
    stopTimer();
    phaseIndex = index;
    remainingSeconds = getPhaseMinutes(state.method, index) * 60;
    render();
  }

  function nextPhaseIndex() {
    if (state.method === 'pomodoro') {
      if (phaseIndex === 0) {
        pomodoroWorkCount += 1;
        return pomodoroWorkCount % 4 === 0 ? 2 : 1; // long break every 4th
      }
      return 0;
    }
    return phaseIndex === 0 ? 1 : 0;
  }

  function playChime() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const now = ctx.currentTime;

      const playNote = (freq, startTime, duration) => {
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();
        const overtoneGain = ctx.createGain();

        osc.type = 'sine';
        overtone.type = 'sine';
        osc.frequency.value = freq;
        overtone.frequency.value = freq * 2;

        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.exponentialRampToValueAtTime(0.3, startTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

        overtoneGain.gain.setValueAtTime(0.0001, startTime);
        overtoneGain.gain.exponentialRampToValueAtTime(0.1, startTime + 0.02);
        overtoneGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

        osc.connect(gain).connect(ctx.destination);
        overtone.connect(overtoneGain).connect(ctx.destination);
        osc.start(startTime);
        osc.stop(startTime + duration);
        overtone.start(startTime);
        overtone.stop(startTime + duration);
      };

      // Bell-like two-note "ding-ding" so it stands out over background music.
      playNote(1318.51, now, 0.9); // E6
      playNote(1567.98, now + 0.18, 1.0); // G6
    } catch (e) {
      // audio not available, ignore
    }
  }

  function tick() {
    remainingSeconds -= 1;
    if (remainingSeconds <= 0) {
      playChime();
      phaseIndex = nextPhaseIndex();
      remainingSeconds = getPhaseMinutes(state.method, phaseIndex) * 60;
      if (!state.autoStart) {
        stopTimer();
      }
    }
    render();
  }

  function startTimer() {
    if (running) return;
    running = true;
    intervalId = setInterval(tick, 1000);
    render();
  }

  function stopTimer() {
    running = false;
    clearInterval(intervalId);
    render();
  }

  function toggleTimer() {
    if (running) stopTimer();
    else startTimer();
  }

  function resetTimer() {
    stopTimer();
    remainingSeconds = getPhaseMinutes(state.method, phaseIndex) * 60;
    render();
  }

  startBtn.addEventListener('click', toggleTimer);
  resetBtn.addEventListener('click', resetTimer);

  // ---------- Settings modal ----------

  const settingsModal = document.getElementById('settings-modal');
  const settingsBtn = document.getElementById('settings-btn');
  const settingsClose = document.getElementById('settings-close');
  const settingsReset = document.getElementById('settings-reset');
  const settingsFields = document.getElementById('settings-fields');
  const settingsMethodLabel = document.getElementById('settings-method-label');
  const autoStartToggle = document.getElementById('auto-start-toggle');

  function openSettings() {
    settingsMethodLabel.textContent = METHOD_DEFS[state.method].label;
    autoStartToggle.checked = state.autoStart;
    settingsFields.innerHTML = '';
    getPhases(state.method).forEach((phase) => {
      const row = document.createElement('div');
      row.className = 'field-row';
      const label = document.createElement('span');
      label.textContent = `${phase.label} (minutes)`;
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '1';
      input.max = '240';
      input.value = getPhaseMinutes(state.method, getPhases(state.method).indexOf(phase));
      input.addEventListener('change', () => {
        const value = Math.max(1, Math.min(240, parseInt(input.value, 10) || phase.minutes));
        input.value = value;
        state.overrides[state.method] = state.overrides[state.method] || {};
        state.overrides[state.method][phase.key] = value;
        save();
        if (!running && currentPhase().key === phase.key) {
          remainingSeconds = value * 60;
        }
        render();
      });
      row.appendChild(label);
      row.appendChild(input);
      settingsFields.appendChild(row);
    });
    settingsModal.classList.add('open');
  }

  function closeSettings() {
    settingsModal.classList.remove('open');
  }

  settingsBtn.addEventListener('click', openSettings);
  settingsClose.addEventListener('click', closeSettings);
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeSettings();
  });
  autoStartToggle.addEventListener('change', () => {
    state.autoStart = autoStartToggle.checked;
    save();
  });
  settingsReset.addEventListener('click', () => {
    delete state.overrides[state.method];
    save();
    if (!running) {
      remainingSeconds = getPhaseMinutes(state.method, phaseIndex) * 60;
    }
    render();
    openSettings();
  });

  // ---------- YouTube background ----------

  let ytPlayer = null;
  let backgrounds = [];

  function sizeBgPlayer() {
    const el = document.getElementById('bg-player');
    if (!el) return;
    const winRatio = window.innerWidth / window.innerHeight;
    const videoRatio = 16 / 9;
    let width;
    let height;
    if (winRatio > videoRatio) {
      width = window.innerWidth * 1.1;
      height = width / videoRatio;
    } else {
      height = window.innerHeight * 1.1;
      width = height * videoRatio;
    }
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;
    if (ytPlayer && ytPlayer.setSize) {
      ytPlayer.setSize(width, height);
    }
  }

  function loadYouTubeApi() {
    return new Promise((resolve) => {
      if (window.YT && window.YT.Player) {
        resolve();
        return;
      }
      window.onYouTubeIframeAPIReady = resolve;
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(tag);
    });
  }

  function initBgPlayer(videoId) {
    ytPlayer = new YT.Player('bg-player', {
      videoId,
      playerVars: {
        autoplay: 1,
        mute: 1,
        controls: 0,
        disablekb: 1,
        loop: 1,
        playlist: videoId,
        modestbranding: 1,
        rel: 0,
        iv_load_policy: 3,
        playsinline: 1,
      },
      events: {
        onReady: (e) => {
          e.target.mute();
          e.target.playVideo();
          sizeBgPlayer();
        },
      },
    });
  }

  function selectBackground(index) {
    state.background = index;
    save();
    renderBgPicker();
    const videoId = backgrounds[index].videoId;
    if (ytPlayer && ytPlayer.loadVideoById) {
      ytPlayer.loadVideoById(videoId);
    } else {
      initBgPlayer(videoId);
    }
  }

  function renderBgPicker() {
    const picker = document.getElementById('bg-picker');
    picker.innerHTML = '';
    if (backgrounds.length <= 1) return;
    backgrounds.forEach((bg, index) => {
      const btn = document.createElement('button');
      btn.textContent = bg.label;
      btn.className = index === state.background ? 'active' : '';
      btn.addEventListener('click', () => selectBackground(index));
      picker.appendChild(btn);
    });
  }

  // ---------- Music embed (Spotify / Deezer) ----------

  let musicSources = [];

  function renderMusicSourcePicker() {
    const picker = document.getElementById('music-source-picker');
    picker.innerHTML = '';
    if (musicSources.length <= 1) return;
    musicSources.forEach((source) => {
      const btn = document.createElement('button');
      btn.textContent = source.label;
      btn.className = source.key === state.musicSource ? 'active' : '';
      btn.addEventListener('click', () => selectMusicSource(source.key));
      picker.appendChild(btn);
    });
  }

  function renderMusicEmbed() {
    const container = document.getElementById('music-embed');
    container.innerHTML = '';
    const source = musicSources.find((s) => s.key === state.musicSource);
    if (!source) return;
    const iframe = document.createElement('iframe');
    iframe.src = source.embedUrl;
    iframe.width = '320';
    iframe.height = source.key === 'deezer' ? '152' : '80';
    iframe.frameBorder = '0';
    iframe.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
    iframe.loading = 'lazy';
    container.appendChild(iframe);
  }

  function selectMusicSource(key) {
    state.musicSource = key;
    save();
    renderMusicSourcePicker();
    renderMusicEmbed();
  }

  // ---------- Fullscreen ----------

  const fullscreenBtn = document.getElementById('fullscreen-btn');

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }

  function updateFullscreenBtn() {
    const active = !!document.fullscreenElement;
    fullscreenBtn.title = active ? 'exit fullscreen' : 'fullscreen';
    fullscreenBtn.setAttribute('aria-pressed', active);
  }

  fullscreenBtn.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', updateFullscreenBtn);

  // ---------- Boot ----------

  async function boot() {
    render();

    const res = await fetch('/api/config');
    const config = await res.json();

    backgrounds = config.backgrounds || [];
    if (state.background >= backgrounds.length) state.background = 0;
    renderBgPicker();

    musicSources = [];
    if (config.spotifyEmbedUrl) musicSources.push({ key: 'spotify', label: 'Spotify', embedUrl: config.spotifyEmbedUrl });
    if (config.deezerEmbedUrl) musicSources.push({ key: 'deezer', label: 'Deezer', embedUrl: config.deezerEmbedUrl });
    if (!musicSources.some((s) => s.key === state.musicSource)) {
      state.musicSource = musicSources[0]?.key ?? null;
    }
    renderMusicSourcePicker();
    renderMusicEmbed();

    if (backgrounds.length > 0) {
      await loadYouTubeApi();
      initBgPlayer(backgrounds[state.background].videoId);
    }
  }

  window.addEventListener('resize', sizeBgPlayer);
  boot();
})();
