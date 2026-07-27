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
  let studyBufferSeconds = 0;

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
    if (currentPhase().key === 'work') {
      studyBufferSeconds += 1;
    }
    remainingSeconds -= 1;
    if (remainingSeconds <= 0) {
      playChime();
      phaseIndex = nextPhaseIndex();
      remainingSeconds = getPhaseMinutes(state.method, phaseIndex) * 60;
      flushStudyBuffer();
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
    flushStudyBuffer();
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

  // ---------- Study log ----------

  function dateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function flushStudyBuffer() {
    if (studyBufferSeconds <= 0) return Promise.resolve();
    const seconds = studyBufferSeconds;
    studyBufferSeconds = 0;
    return fetch('/api/study-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: dateKey(new Date()), seconds }),
      keepalive: true,
    }).catch(() => {});
  }

  setInterval(flushStudyBuffer, 15000);
  window.addEventListener('beforeunload', flushStudyBuffer);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushStudyBuffer();
  });

  function formatDuration(seconds) {
    const totalMinutes = Math.round(seconds / 60);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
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

  // ---------- Spotify embed ----------

  function renderSpotifyEmbed(embedUrl) {
    const container = document.getElementById('spotify-embed');
    if (!embedUrl) return;
    const iframe = document.createElement('iframe');
    iframe.src = embedUrl;
    iframe.width = '320';
    iframe.height = '80';
    iframe.frameBorder = '0';
    iframe.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
    iframe.loading = 'lazy';
    container.appendChild(iframe);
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

  // ---------- Stats ----------

  let statsGranularity = 'day';
  let statsSelectedDate = new Date();
  let studyLogCache = {};
  let statsTooltipEl = null;

  const statsBtn = document.getElementById('stats-btn');
  const statsModal = document.getElementById('stats-modal');
  const statsCloseBtn = document.getElementById('stats-close');
  const statsGranularityEl = document.getElementById('stats-granularity');
  const statsDateInput = document.getElementById('stats-date');

  function startOfWeek(date) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const day = (d.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
    d.setDate(d.getDate() - day);
    return d;
  }

  function getStatsTooltip() {
    if (!statsTooltipEl) {
      statsTooltipEl = document.createElement('div');
      statsTooltipEl.className = 'stats-tooltip';
      document.body.appendChild(statsTooltipEl);
    }
    return statsTooltipEl;
  }

  function showStatsTooltip(target, label, seconds) {
    const tip = getStatsTooltip();
    tip.textContent = '';
    const strong = document.createElement('strong');
    strong.textContent = formatDuration(seconds);
    tip.appendChild(strong);
    tip.appendChild(document.createTextNode(' on ' + label));
    const rect = target.getBoundingClientRect();
    tip.style.left = `${rect.left + rect.width / 2}px`;
    tip.style.top = `${rect.top - 8}px`;
    tip.classList.add('visible');
  }

  function hideStatsTooltip() {
    if (statsTooltipEl) statsTooltipEl.classList.remove('visible');
  }

  function renderStatsBars(entries) {
    const chart = document.getElementById('stats-chart');
    const axis = document.getElementById('stats-axis-labels');
    chart.innerHTML = '';
    axis.innerHTML = '';
    if (!entries.length) return;

    const maxValue = Math.max(1, ...entries.map((e) => e.value));
    entries.forEach((entry) => {
      const wrap = document.createElement('div');
      wrap.className = 'stats-bar-wrap';

      const bar = document.createElement('div');
      bar.className = 'stats-bar';
      bar.style.height = `${Math.max(2, (entry.value / maxValue) * 100)}%`;
      bar.tabIndex = 0;
      bar.addEventListener('pointerenter', () => showStatsTooltip(bar, entry.tooltipLabel, entry.value));
      bar.addEventListener('focus', () => showStatsTooltip(bar, entry.tooltipLabel, entry.value));
      bar.addEventListener('pointerleave', hideStatsTooltip);
      bar.addEventListener('blur', hideStatsTooltip);
      wrap.appendChild(bar);
      chart.appendChild(wrap);

      const label = document.createElement('span');
      label.textContent = entry.axisLabel;
      axis.appendChild(label);
    });
  }

  function renderStats() {
    const totalEl = document.getElementById('stats-total');
    const labelEl = document.getElementById('stats-period-label');
    statsDateInput.value = dateKey(statsSelectedDate);

    statsGranularityEl.querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.granularity === statsGranularity);
    });

    const todayStr = dateKey(new Date());

    if (statsGranularity === 'day') {
      const seconds = studyLogCache[dateKey(statsSelectedDate)] || 0;
      totalEl.textContent = formatDuration(seconds);
      const prefix = dateKey(statsSelectedDate) === todayStr ? 'Today: ' : '';
      labelEl.textContent = prefix + statsSelectedDate.toLocaleDateString(undefined, {
        weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
      });
      renderStatsBars([]);
      return;
    }

    if (statsGranularity === 'week') {
      const start = startOfWeek(statsSelectedDate);
      const entries = [];
      let total = 0;
      for (let i = 0; i < 7; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        const seconds = studyLogCache[dateKey(d)] || 0;
        total += seconds;
        entries.push({
          value: seconds,
          axisLabel: d.toLocaleDateString(undefined, { weekday: 'short' }),
          tooltipLabel: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        });
      }
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      totalEl.textContent = formatDuration(total);
      labelEl.textContent = `${start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} to ${end.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
      renderStatsBars(entries);
      return;
    }

    if (statsGranularity === 'month') {
      const y = statsSelectedDate.getFullYear();
      const m = statsSelectedDate.getMonth();
      const daysInMonth = new Date(y, m + 1, 0).getDate();
      const entries = [];
      let total = 0;
      for (let day = 1; day <= daysInMonth; day++) {
        const d = new Date(y, m, day);
        const seconds = studyLogCache[dateKey(d)] || 0;
        total += seconds;
        const showLabel = day === 1 || day === daysInMonth || day % 5 === 0;
        entries.push({
          value: seconds,
          axisLabel: showLabel ? String(day) : '',
          tooltipLabel: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        });
      }
      totalEl.textContent = formatDuration(total);
      labelEl.textContent = statsSelectedDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      renderStatsBars(entries);
      return;
    }

    // year
    const y = statsSelectedDate.getFullYear();
    const entries = [];
    let total = 0;
    for (let m = 0; m < 12; m++) {
      const daysInMonth = new Date(y, m + 1, 0).getDate();
      let monthSeconds = 0;
      for (let day = 1; day <= daysInMonth; day++) {
        monthSeconds += studyLogCache[dateKey(new Date(y, m, day))] || 0;
      }
      total += monthSeconds;
      entries.push({
        value: monthSeconds,
        axisLabel: new Date(y, m, 1).toLocaleDateString(undefined, { month: 'short' }),
        tooltipLabel: new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
      });
    }
    totalEl.textContent = formatDuration(total);
    labelEl.textContent = String(y);
    renderStatsBars(entries);
  }

  function shiftStatsDate(delta) {
    const d = new Date(statsSelectedDate);
    if (statsGranularity === 'day') d.setDate(d.getDate() + delta);
    else if (statsGranularity === 'week') d.setDate(d.getDate() + delta * 7);
    else if (statsGranularity === 'month') d.setMonth(d.getMonth() + delta, 1);
    else d.setFullYear(d.getFullYear() + delta);
    statsSelectedDate = d;
    renderStats();
  }

  async function openStatsModal() {
    statsModal.classList.add('open');
    await flushStudyBuffer();
    try {
      const res = await fetch('/api/study-log');
      studyLogCache = await res.json();
    } catch (e) {
      studyLogCache = {};
    }
    statsGranularity = 'day';
    statsSelectedDate = new Date();
    renderStats();
  }

  function closeStatsModal() {
    statsModal.classList.remove('open');
    hideStatsTooltip();
  }

  statsBtn.addEventListener('click', openStatsModal);
  statsCloseBtn.addEventListener('click', closeStatsModal);
  statsModal.addEventListener('click', (e) => {
    if (e.target === statsModal) closeStatsModal();
  });
  statsGranularityEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-granularity]');
    if (!btn) return;
    statsGranularity = btn.dataset.granularity;
    renderStats();
  });
  document.getElementById('stats-prev').addEventListener('click', () => shiftStatsDate(-1));
  document.getElementById('stats-next').addEventListener('click', () => shiftStatsDate(1));
  statsDateInput.addEventListener('change', (e) => {
    if (!e.target.value) return;
    statsSelectedDate = parseDateKey(e.target.value);
    renderStats();
  });

  // ---------- Boot ----------

  async function boot() {
    render();

    const res = await fetch('/api/config');
    const config = await res.json();

    backgrounds = config.backgrounds || [];
    if (state.background >= backgrounds.length) state.background = 0;
    renderBgPicker();
    renderSpotifyEmbed(config.spotifyEmbedUrl);

    if (backgrounds.length > 0) {
      await loadYouTubeApi();
      initBgPlayer(backgrounds[state.background].videoId);
    }
  }

  window.addEventListener('resize', sizeBgPlayer);
  boot();
})();
