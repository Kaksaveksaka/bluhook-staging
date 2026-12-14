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

const settingsControlIcons = {
  "sound": "<svg class=\"settings-control-icon\" viewBox=\"0 0 24 19.29\" aria-hidden=\"true\"><path fill=\"currentColor\" stroke=\"none\" fill-rule=\"evenodd\" d=\"M12.9 1.8Q12.4 1.6 11.9 1.8Q11.5 2 9.3 3.8Q7 5.5 4.9 5.7Q2.8 5.8 2.4 6.1Q2 6.4 1.8 6.9Q1.6 7.4 1.6 9.8Q1.6 12.1 1.7 12.4Q1.8 12.7 2.1 13.1Q2.4 13.4 2.8 13.6Q3.3 13.8 5.2 13.9Q7 13.9 9.4 15.8Q11.8 17.6 12.2 17.6Q12.5 17.7 12.8 17.6Q13.2 17.5 13.4 17.1Q13.7 16.8 13.8 16.5Q13.9 16.2 13.9 9.6Q14 3 13.7 2.5Q13.4 1.9 12.9 1.8Z M18.9 2.2Q18.6 2.2 18.3 2.5Q17.9 2.7 17.9 3.1Q17.8 3.5 18.5 4.3Q19.1 5.2 19.4 5.8Q19.7 6.5 19.9 7.3Q20.2 8 20.3 8.8Q20.3 9.7 20.2 10.4Q20.1 11.2 19.8 12.1Q19.5 13 18.6 14.3Q17.8 15.6 17.8 15.9Q17.8 16.3 18.1 16.6Q18.4 16.8 18.6 16.9Q18.8 16.9 19.1 16.8Q19.5 16.6 20.1 15.8Q20.8 15 21.4 13.7Q22 12.3 22.2 11.3Q22.4 10.2 22.4 8.9Q22.3 7.7 21.9 6.3Q21.4 4.9 21 4.3Q20.6 3.6 20.1 3Q19.6 2.4 19.4 2.3Q19.1 2.2 18.9 2.2Z M16.2 4.8Q15.8 4.8 15.4 5Q15.1 5.2 15.1 5.6Q15 6 15.6 6.8Q16.1 7.7 16.3 8.3Q16.4 8.9 16.4 9.6Q16.4 10.2 16.2 10.9Q16 11.7 15.6 12.3Q15.1 12.8 15 13.2Q14.9 13.5 15.2 13.9Q15.4 14.3 15.9 14.4Q16.4 14.5 16.8 14.2Q17.2 13.8 17.7 13Q18.2 12.2 18.4 11.6Q18.6 10.9 18.7 9.9Q18.8 9 18.6 8.1Q18.3 7.2 18 6.5Q17.6 5.8 17.1 5.3Q16.6 4.8 16.2 4.8Z\"/></svg>",
  "vibration": "<svg class=\"settings-control-icon\" viewBox=\"0 0 24 20.38\" aria-hidden=\"true\"><path fill=\"currentColor\" stroke=\"none\" fill-rule=\"evenodd\" d=\"M12.2 1.6Q8.9 1.6 8.6 1.7Q8.2 1.8 7.8 2Q7.5 2.2 7.3 2.5Q7 2.8 6.8 3.3Q6.7 3.7 6.7 7.8Q6.6 11.8 6.7 14.3Q6.7 16.8 6.8 17.1Q6.8 17.3 7.2 17.8Q7.5 18.2 8 18.4Q8.5 18.7 11.7 18.8Q14.8 18.8 15.5 18.6Q16.2 18.5 16.6 18.1Q17 17.8 17.2 17.2Q17.4 16.6 17.4 10.3Q17.4 3.9 17.3 3.5Q17.2 3.1 16.8 2.6Q16.4 2.1 15.9 1.9Q15.5 1.7 12.2 1.6Z M8.9 4Q9.1 3.8 11.9 3.8Q14.8 3.8 15 3.9Q15.2 4 15.3 4.2Q15.3 4.4 15.3 9.4Q15.3 14.5 15.2 14.8Q15 15 12.1 15Q9.2 15 9 14.9Q8.8 14.8 8.8 9.5Q8.7 4.2 8.9 4Z M20.5 5.9Q20.3 5.9 20.1 6Q19.8 6.1 19.7 6.3Q19.6 6.6 20.1 7.6Q20.7 8.7 20.8 9.6Q20.9 10.6 20.7 11.3Q20.5 12.1 20.1 12.9Q19.6 13.8 19.6 14.1Q19.7 14.3 19.9 14.4Q20.1 14.6 20.5 14.6Q20.8 14.6 21.1 14.2Q21.5 13.8 21.9 13Q22.2 12.2 22.3 11.6Q22.4 10.9 22.4 9.9Q22.3 9 22.1 8.3Q21.9 7.5 21.5 6.8Q21.1 6.2 20.9 6.1Q20.7 5.9 20.5 5.9Z M3.8 5.9Q3.6 5.9 3.4 6.1Q3.1 6.3 2.7 6.9Q2.3 7.5 2 8.2Q1.8 8.8 1.7 9.4Q1.6 9.9 1.6 10.4Q1.6 11 1.8 11.8Q1.9 12.5 2.3 13.3Q2.6 14 3 14.3Q3.3 14.7 3.6 14.6Q4 14.6 4.2 14.3Q4.4 14.1 4.4 13.8Q4.4 13.6 4 12.9Q3.5 12.2 3.4 11.5Q3.2 10.8 3.4 9.7Q3.5 8.6 4 7.8Q4.5 6.9 4.5 6.6Q4.4 6.2 4.2 6.1Q4 5.9 3.8 5.9Z M18.8 7.7Q18.5 7.6 18.3 7.7Q18.1 7.7 18 7.9Q17.8 8.2 18.1 9.1Q18.5 10.1 18.4 10.6Q18.4 11 18.1 11.7Q17.8 12.3 18 12.6Q18.1 12.9 18.5 12.9Q18.8 13 19 12.9Q19.2 12.8 19.5 12.4Q19.8 11.9 20 11.1Q20.1 10.2 20 9.6Q19.9 9.1 19.7 8.6Q19.5 8.2 19.3 7.9Q19.1 7.7 18.8 7.7Z M5.8 7.7Q5.4 7.6 5.1 8Q4.7 8.3 4.4 9.3Q4.1 10.2 4.3 11.2Q4.5 12.2 4.7 12.6Q4.9 12.9 5.2 12.9Q5.4 13 5.7 12.9Q6 12.8 6.1 12.7Q6.2 12.5 6.2 12.3Q6.2 12.1 6 11.6Q5.7 11.1 5.7 10.6Q5.7 10.2 6 9.3Q6.3 8.4 6.2 8.1Q6.1 7.7 5.8 7.7Z M11.4 16.2Q11.7 16 12.1 16.1Q12.5 16.1 12.7 16.4Q12.9 16.6 12.9 17Q12.8 17.4 12.5 17.5Q12.2 17.7 11.8 17.7Q11.5 17.7 11.3 17.4Q11.1 17.1 11.1 16.8Q11.2 16.4 11.4 16.2Z\"/></svg>"
};

export function settingsControlIcon(name) {
  return settingsControlIcons[name];
}

export function gameHapticsSupported() {
  if (globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor?.Plugins?.Haptics) return true;
  if (typeof navigator.vibrate !== 'function') return false;
  return navigator.userAgentData?.mobile === true || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
}

export function createGameHaptics(adapter, progress, save) {

  async function pulse(style = 'subtle') {
    if (!progress.vibration || !gameHapticsSupported() || document.hidden ||
        matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
      if (await adapter.haptic(style)) return;
    } catch {}
    if (progress.vibration && !document.hidden) {
      try { navigator.vibrate?.(style === 'medium' ? 18 : 8); } catch {}
    }
  }

  function addSetting(container) {
    if (!gameHapticsSupported() || !container) return;
    const row = document.createElement('div');
    row.className = 'setting-row';
    row.innerHTML = `<span class="setting-label">${settingsControlIcon('vibration')}<span>Vibration</span></span><button class="switch" type="button" role="switch" aria-label="Vibration"></button>`;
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
