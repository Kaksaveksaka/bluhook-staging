// AUTO-SYNCED from packages/core/game-shell.js — edit the source in packages/ and run "npm run sync".
export function readGameSave(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

export function writeGameSave(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function applyGameTheme(theme) {
  document.body.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'zen-dark' ? '#111428' : '#fff9ed');
}

export function initGameShell() {
  const root = document.documentElement;
  root.setAttribute('data-direct-touch', '');
  document.addEventListener('pointerdown', () => {
    root.removeAttribute('data-keyboard-focus');
    root.setAttribute('data-direct-touch', '');
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab' || event.key.startsWith('Arrow')) {
      root.setAttribute('data-keyboard-focus', '');
      root.removeAttribute('data-direct-touch');
    }
  }, true);
  if (!document.body.dataset.theme) {
    applyGameTheme(readGameSave('bluhook-theme') === 'zen-dark' ? 'zen-dark' : 'paper');
  }
}

export function addGameThemeSetting(container) {
  if (!container || container.querySelector('#setting-theme')) return;
  container.insertAdjacentHTML('beforeend', `<div class="setting-row">
    <span class="setting-label">Dark mode</span><button id="setting-theme" class="switch"
      type="button" role="switch" aria-label="Dark mode" aria-checked="${document.body.dataset.theme === 'zen-dark'}"></button></div>`);
  const toggle = container.querySelector('#setting-theme');
  toggle.onclick = () => {
    const dark = document.body.dataset.theme !== 'zen-dark';
    const theme = dark ? 'zen-dark' : 'paper';
    applyGameTheme(theme);
    writeGameSave('bluhook-theme', theme);
    toggle.setAttribute('aria-checked', String(dark));
  };
}

export function createGameHaptics(adapter, progress, save) {
  const supported = () => typeof navigator.vibrate === 'function' || Boolean(globalThis.Capacitor?.Plugins?.Haptics);

  async function pulse(style = 'subtle') {
    if (!progress.vibration || !supported() || document.hidden ||
        matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
      if (await adapter.haptic(style)) return;
    } catch {}
    if (progress.vibration && !document.hidden) {
      try { navigator.vibrate?.(style === 'medium' ? 18 : 8); } catch {}
    }
  }

  function addSetting(container) {
    if (!supported() || !container) return;
    const row = document.createElement('div');
    row.className = 'setting-row';
    row.innerHTML = '<span class="setting-label">Vibration</span><button class="switch" type="button" role="switch" aria-label="Vibration"></button>';
    const button = row.querySelector('button');
    button.setAttribute('aria-checked', String(progress.vibration));
    button.onclick = () => {
      progress.vibration = !progress.vibration;
      button.setAttribute('aria-checked', String(progress.vibration));
      save();
      if (progress.vibration) void pulse();
    };
    container.append(row);
  }

  return {pulse, addSetting};
}

export function finishGameSplash(skip = false) {
  const splash = document.getElementById('tbh-splash');
  if (!splash) return;
  if (skip || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    splash.hidden = true;
    return;
  }
  setTimeout(() => {
    splash.classList.add('dissolving');
    setTimeout(() => { splash.hidden = true; }, 660);
  }, 370);
}

export function campaignUnlocked(total, {completed, rewardedThrough = 1}) {
  // Older playtest builds saved whichever level was selected, even before it was earned.
  let level = Math.min(total, rewardedThrough);
  while (level < total && completed[level]) level++;
  return level;
}

export function renderCampaignPicker({page, total, unlocked, current, level, titleId = 'modal-title', banner = false}) {
  const pageSize = 20;
  const pages = Math.ceil(unlocked / pageSize);
  const active = Math.max(0, Math.min(pages - 1, page ?? Math.floor((current - 1) / pageSize)));
  const first = active * pageSize + 1;
  const last = Math.min(first + pageSize - 1, total);
  const lock = '<svg class="campaign-lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z"/></svg>';
  const groups = new Set();
  const tiles = Array.from({length: last - first + 1}, (_, index) => {
    const number = first + index;
    const label = String(number).padStart(2, '0');
    if (number > unlocked) {
      return `<button type="button" class="level-option locked" data-level="${number}" disabled aria-label="Level ${number}, locked">${lock}<span>${label}</span></button>`;
    }
    const {difficulty, detail = '', result = '', completed = false, group = ''} = level(number);
    if (group) groups.add(group);
    const badge = ['Hard', 'Very Hard', 'Extreme'].includes(difficulty)
      ? `<small class="challenge-tier ${difficulty.toLowerCase().replace(' ', '-')}">${difficulty === 'Very Hard' ? 'V. Hard' : difficulty}</small>` : '';
    return `<button type="button" class="level-option${number === current ? ' current' : ''}${completed ? ' completed' : ''}" data-level="${number}"
      ${number === current ? 'aria-current="true"' : ''} aria-label="Level ${number}, ${difficulty}${detail}${group ? ', ' + group : ''}">
      <span>${label}</span>${badge}${result}</button>`;
  }).join('');
  const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-7-7 7 7-7 7"/></svg>';
  const dotStart = Math.floor(active / 5) * 5;
  const dots = Array.from({length: Math.min(5, pages - dotStart)}, (_, index) => {
    const target = dotStart + index;
    return `<button type="button" class="page-dot${target === active ? ' active' : ''}" data-page="${target}"
      aria-label="Page ${target + 1}" ${target === active ? 'aria-current="page"' : ''}></button>`;
  }).join('');
  const pagination = pages > 1 ? `<nav class="level-pagination" aria-label="Level pages">
    <button type="button" class="page-arrow campaign-previous" data-page="${active - 1}" ${active === 0 ? 'disabled' : ''} aria-label="Previous levels">${arrow}</button>
    <div class="page-center"><div class="page-dots">${dots}</div><span id="levels-range" class="page-range">${first}–${last}</span></div>
    ${active < pages - 1 ? `<button type="button" class="page-arrow" data-page="${active + 1}" aria-label="Next levels">${arrow}</button>` : '<span class="page-arrow-spacer"></span>'}
  </nav>` : '';
  const chapters = groups.size ? `<p class="campaign-chapters">${[...groups].join(' · ')}</p>` : '';
  return `<h2 id="${titleId}" class="modal-heading">LEVEL SELECT</h2>${chapters}<div class="level-grid">${tiles}</div>${pagination}
    ${banner ? '<div id="ad-banner" class="ad-banner" hidden aria-label="Advertisement"></div>' : ''}`;
}

export function bindCampaignPicker(container, onLevel, onPage, focusPage = false) {
  for (const button of container.querySelectorAll('[data-level]:not(:disabled)')) {
    button.onclick = () => onLevel(Number(button.dataset.level));
  }
  for (const button of container.querySelectorAll('[data-page]:not(:disabled)')) {
    button.onclick = () => onPage(Number(button.dataset.page));
  }
  if (focusPage) {
    const focus = container.querySelector('[data-page][aria-current]') ??
      container.querySelector('.level-option.current:not(:disabled)') ?? container.querySelector('.level-option:not(:disabled)');
    focus?.focus({preventScroll: true});
  }
}

export function createRewardedSkip({key, ads, total, onSkip}) {
  let streak = readGameSave(key);

  function save(value) {
    streak = value;
    writeGameSave(key, value);
  }

  function available(context) {
    return context.level < total && streak?.level === context.level && streak.count >= 3 &&
      ads.rewardAllowed('skip_level', context);
  }

  return {
    fail(context) {
      if (context.custom || streak?.attempt === context.attempt) return;
      save({level: context.level, attempt: context.attempt,
        count: streak?.level === context.level ? Math.min(3, streak.count + 1) : 1});
    },
    clear() {
      if (streak) save(null);
    },
    available,
    attach(container, context) {
      if (!available(context) || !container || container.querySelector('.rewarded-skip')) return;
      container.insertAdjacentHTML('afterbegin', `<div class="rewarded-skip">
        <button type="button" class="modal-btn">Watch an ad to skip</button><p role="status"></p></div>`);
      const offer = container.querySelector('.rewarded-skip');
      const button = offer.querySelector('button');
      button.onclick = async () => {
        const controls = [...container.querySelectorAll('button:not(:disabled)')];
        controls.forEach(control => { control.disabled = true; });
        const result = await ads.reward('skip_level', {...context, visible: !document.hidden}, () => {
          save(null);
          onSkip(context.level);
        });
        if (!result.rewarded && offer.isConnected) offer.querySelector('p').textContent = 'The ad was unavailable or unfinished. You can try again.';
        controls.forEach(control => { control.disabled = false; });
      };
    }
  };
}

export function createRewardedHints(ads, button, getContext) {
  const count = button.querySelector('.hint-count');
  let remaining = 3;
  const available = () => ads.rewardAllowed('hint', getContext());
  const limited = () => ads.provider && !getContext().custom;
  const update = () => {
    const hasAd = !remaining && available();
    count.hidden = !limited();
    count.textContent = hasAd ? 'Ad' : String(remaining);
    button.setAttribute('aria-label', hasAd ? 'Watch an ad for three hints' :
      limited() ? `Get a hint. ${remaining} hints remaining` : 'Get a hint');
  };

  return {
    update,
    remaining: () => remaining,
    reset(value = 3) {
      remaining = Number.isInteger(value) && value >= 0 && value <= 3 ? value : 3;
      update();
    },
    async use(reveal, onChange) {
      if (ads.busy) return;
      if (!limited() || remaining > 0) {
        if (reveal() && limited()) {
          remaining--;
          onChange();
        }
      } else if (available()) {
        const context = getContext();
        await ads.reward('hint', context, () => {
          if (context.attempt !== getContext().attempt) return;
          remaining = 3;
          onChange();
        });
      }
      update();
    }
  };
}
