const keyColors = [
  ['#ffd65e', '#f49636'], ['#ff82a5', '#e74780'], ['#84ecc6', '#2ba887'], ['#b4a5ff', '#7963e4'],
];
const lockColors = [
  ['#a8f3d0', '#63dca7', '#31a67b'], ['#d8c7ff', '#b09bf6', '#815bd7'],
  ['#ffdd9d', '#ffb06e', '#d48251'], ['#b6e9ff', '#7bcbe9', '#479ac3'],
];

// All bows join the blade at bottom shoulder (64, 73) and close to top shoulder (64, 40).
const KEY_BOWS = [
  {
    id: 'classic',
    label: 'Classic',
    minLevel: 1,
    outerTail: 'L59 81 Q54 86 47 86 L24 86 Q12 86 10 74 L7 59 Q6.5 56.5 7 54 L10 39 Q12 27 24 27 L47 27 Q54 27 59 32 L64 40',
    hole: 'M22 45 L41 45 Q45 45 45 49 L45 64 Q45 68 41 68 L22 68 Q18 68 18 64 L18 49 Q18 45 22 45 Z',
    glint: 'M16 40 Q17 34 25 33 L45 33',
  },
  {
    id: 'round',
    label: 'Medallion',
    minLevel: 6,
    outerTail: 'C59 78 49 86 35 86 C19 86 7 73 7 56.5 C7 40 19 27 35 27 C49 27 59 35 64 40',
    hole: 'M20 56.5 C20 51 24 47 29.5 47 C35 47 39 51 39 56.5 C39 62 35 66 29.5 66 C24 66 20 62 20 56.5 Z',
    glint: 'M15 44 C19 36 27 33 36 33',
  },
  {
    id: 'hex',
    label: 'Hex',
    minLevel: 13,
    outerTail: 'L56 82 Q53 86 48 86 L24 86 Q19 86 17 81 L8 61 Q6.5 56.5 8 52 L17 32 Q19 27 24 27 L48 27 Q53 27 56 31 L64 40',
    hole: 'M27 44 L37 44 Q41 44 41 48 L41 65 Q41 69 37 69 L27 69 Q23 69 23 65 L23 48 Q23 44 27 44 Z',
    glint: 'M15 46 L21 35 Q23 33 27 33 L46 33',
  },
  {
    id: 'diamond',
    label: 'Diamond',
    minLevel: 25,
    outerTail: 'L41 85 Q36 88 31 85 L10 61 Q6.5 56.5 10 52 L31 28 Q36 25 41 28 L64 40',
    hole: 'M35 44 L47 56.5 L35 69 L23 56.5 Z',
    glint: 'M16 51 L31 35 Q35 32 40 34',
  },
  {
    id: 'clover',
    label: 'Clover',
    minLevel: 40,
    outerTail: 'L56 76 C53 84 46 87 38 87 C29 87 24 81 24 73 C14 73 7 66 7 56.5 C7 47 14 40 24 40 C24 32 29 26 38 26 C46 26 53 29 56 37 L64 40',
    hole: 'M25.5 56.5 C25.5 51.8 29.3 48 34 48 C38.7 48 42.5 51.8 42.5 56.5 C42.5 61.2 38.7 65 34 65 C29.3 65 25.5 61.2 25.5 56.5 Z',
    glint: 'M14 48 C18 44 22 44 26 44 M29 34 C32 31 36 31 41 31',
  },
  {
    id: 'shield',
    label: 'Shield',
    minLevel: 60,
    outerTail: 'L56 81 Q54 86 48 86 L34 86 Q19 85 8 59 Q6.5 56.5 8 54 Q19 28 34 27 L48 27 Q54 27 56 32 L64 40',
    hole: 'M44 46 L44 67 Q44 70 40 69 L25 59 Q22 56.5 25 54 L40 44 Q44 43 44 46 Z',
    glint: 'M16 47 Q23 34 36 33 L48 33',
  },
  {
    id: 'octagon',
    label: 'Vault',
    minLevel: 80,
    outerTail: 'L58 76 L49 86 L23 86 L8 71 L8 42 L23 27 L49 27 L58 37 L64 40',
    hole: 'M23.5 56.5 C23.5 51.2 27.8 47 33 47 C38.2 47 42.5 51.2 42.5 56.5 C42.5 61.8 38.2 66 33 66 C27.8 66 23.5 61.8 23.5 56.5 Z',
    glint: 'M14 45 L25 33 L45 33',
  },
  {
    id: 'crown',
    label: 'Crown',
    minLevel: 100,
    outerTail: 'L56 80 Q53 86 46 86 L18 86 Q10 86 12 79 L19 68 L8 59 Q5.5 56.5 8 54 L19 45 L12 34 Q10 27 18 27 L46 27 Q53 27 56 33 L64 40',
    hole: 'M28 56.5 C28 51 32 47 37 47 C42 47 46 51 46 56.5 C46 62 42 66 37 66 C32 66 28 62 28 56.5 Z',
    glint: 'M18 33 L45 33',
  },
];

const bowById = new Map(KEY_BOWS.map(bow => [bow.id, bow]));
const getKeyBow = id => bowById.get(id) ?? KEY_BOWS[0];

const keyColorIndex = (number, index) => (number - 1 + index) % keyColors.length;

function keyBowStyle(number = 1, index = 0) {
  let unlockedCount = 1;
  for (let i = 1; i < KEY_BOWS.length; i++) {
    if (number >= KEY_BOWS[i].minLevel) unlockedCount = i + 1;
  }
  const milestone = KEY_BOWS.findIndex(bow => bow.minLevel === number);
  const base = milestone >= 0
    ? milestone
    : (unlockedCount - 1 + Math.floor(Math.max(0, number - 1) / 3)) % unlockedCount;
  return KEY_BOWS[(base + index) % unlockedCount].id;
}

function artIcon(name, className = '') {
  return `<svg class="${className}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

function artKey(pattern, {index = 0, bow = 'classic', lcd = false, selected = -1, id = 'blank', split = false} = {}) {
  const [top, side] = keyColors[index % keyColors.length];
  const bowSpec = getKeyBow(bow);
  const pitch = Math.min(35, 126 / pattern.length);
  const left = 145 - pitch * pattern.length / 2;
  const centers = pattern.map((_, i) => left + pitch * (i + .5));
  const cuts = pattern.map((depth, i) => {
    if (!depth) return '';
    const x = centers[i];
    const edge = pitch / 2 - 1;
    const floor = 38 + depth * 5.8;
    return `H${x - edge}L${x - 4} ${floor}H${x + 4}L${x + edge} 38`;
  }).join('');
  const outline = `M64 40H72L78 38${cuts}H207L228 59 217 73H64 ${bowSpec.outerTail} Z ${bowSpec.hole}`;
  if (lcd) {
    const cursor = centers[selected];
    return `<svg class="lcd-key" viewBox="0 0 240 91" aria-hidden="true">
      <path class="lcd-ruler" d="M${left} 31h${pitch * pattern.length}${centers.map(x => `M${x} 31v-5`).join('')}"/>
      ${pattern.map((depth, i) => `<text x="${centers[i]}" y="22" text-anchor="middle" class="${i === selected ? 'selected-number' : ''}">${depth}</text>`).join('')}
      <path class="lcd-cursor" d="M${cursor} 1v7m-3-3 3 3 3-3"/>
      <path class="lcd-profile" d="${outline}" fill-rule="evenodd"/>
      <path class="lcd-groove" d="M72 65h142"/>
    </svg>`;
  }
  const key = `<path d="${outline}" transform="translate(0 4)" fill="${side}"/><path d="${outline}" fill="url(#key-fill-${id})"/>
    <path d="M69 67h146" stroke="${side}" stroke-width="3.6" fill="none" opacity=".76"/>
    <path d="${bowSpec.glint} M69 64h142" stroke="#fff9ed" stroke-width="2.6" opacity=".76" fill="none"/>`;
  return `<svg class="plastic-key" data-bow="${bowSpec.id}" viewBox="0 0 240 102" aria-hidden="true">
    <defs><linearGradient id="key-fill-${id}" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${side}"/></linearGradient>
      ${split ? `<clipPath id="key-rear-${id}"><path d="M0 0H122L115 52l10 9-12 41H0Z"/></clipPath><clipPath id="key-tip-${id}"><path d="M122 0h118v102H113l12-41-10-9Z"/></clipPath>` : ''}
    </defs><g fill-rule="evenodd" stroke="#22157d" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
      ${split ? `<g class="key-rear" clip-path="url(#key-rear-${id})">${key}</g><g class="key-tip" clip-path="url(#key-tip-${id})">${key}</g>` : key}
    </g></svg>`;
}

function artLock(count, {index = 0, number = 1, open = false, id = 'lock'} = {}) {
  const [top, face, edge] = lockColors[(number - 1) % lockColors.length];
  const shackleY = open ? -26 : 0;
  const boltX = open ? -16 : 0;
  return `<svg class="work-lock${open ? ' opened' : ''}" viewBox="${id === 'hero' ? '101 -10 207 222' : '0 -6 320 220'}" aria-hidden="true">
    <defs>
      <linearGradient id="lock-face-${id}" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${face}"/></linearGradient>
      <linearGradient id="lock-steel-${id}" x2="0" y2="1"><stop stop-color="#faf8ff"/><stop offset=".42" stop-color="#dad2f0"/><stop offset="1" stop-color="#9e91c4"/></linearGradient>
      <linearGradient id="lock-brass-${id}" x2="0" y2="1"><stop stop-color="#ffe587"/><stop offset="1" stop-color="#ef9d35"/></linearGradient>
      <clipPath id="lock-window-${id}"><rect x="128" y="102" width="152" height="63" rx="10"/></clipPath>
    </defs>
    <ellipse cx="204" cy="205" rx="92" ry="6" fill="#251877" opacity=".15"/>
    <g class="lock-shackle" transform="translate(0 ${shackleY})" fill="none" stroke-linecap="round">
      <path d="M169 108V52a34 34 0 0 1 68 0v32" stroke="#22157d" stroke-width="19" stroke-linejoin="round"/>
      <path d="M169 108V52a34 34 0 0 1 68 0v32" stroke="url(#lock-steel-${id})" stroke-width="12.5" stroke-linejoin="round"/>
      <path d="M165 69V53a38 38 0 0 1 35-38" stroke="#fffdf7" stroke-width="2.2" opacity=".88"/>
      <rect x="226" y="71" width="7" height="10" rx="2.5" fill="#22157d"/>
    </g>
    <path d="M158 84v-6h22v6m46 0v-6h22v6" fill="#473a6f" stroke="#22157d" stroke-width="2.4" stroke-linejoin="round"/>
    <rect x="112" y="88" width="184" height="113" rx="22" fill="${edge}" stroke="#22157d" stroke-width="3.4"/>
    <rect x="112" y="82" width="184" height="110" rx="22" fill="url(#lock-face-${id})" stroke="#22157d" stroke-width="3.4"/>
    <path d="M134 89h140q9 0 13 7" fill="none" stroke="#fffdf7" stroke-width="2.5" stroke-linecap="round" opacity=".72"/>
    <circle cx="125" cy="95" r="2.6" fill="#fffdf7" stroke="#22157d" stroke-width="1.6"/>
    <circle cx="283" cy="95" r="2.6" fill="#fffdf7" stroke="#22157d" stroke-width="1.6"/>
    <circle cx="125" cy="179" r="2.6" fill="${edge}" stroke="#22157d" stroke-width="1.6"/>
    <circle cx="283" cy="179" r="2.6" fill="${edge}" stroke="#22157d" stroke-width="1.6"/>
    <rect x="128" y="102" width="152" height="63" rx="10" fill="#2b2449" stroke="#22157d" stroke-width="3.2"/>
    <g clip-path="url(#lock-window-${id})">
      <rect x="128" y="102" width="152" height="63" fill="#261f42"/>
      <rect x="128" y="114" width="90" height="22" fill="#463b72" stroke="#22157d" stroke-width="1.8"/>
      <rect x="128" y="121" width="90" height="8" fill="#1b1530"/>
      <line x1="128" y1="136" x2="218" y2="136" stroke="#85e8bd" stroke-width="1.4" stroke-dasharray="3 3" opacity=".6"/>
      ${[145, 169, 193].map((px, pi) => {
        const drop = [11, 6, 13][pi];
        return `<rect x="${px - 5}" y="136" width="10" height="28" rx="3" fill="#1b1530"/>
          <path d="M${px - 3} 162l6-3-6-3 6-3-6-3" fill="none" stroke="#9b8fc2" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
          <rect x="${px - 3.6}" y="${127 + drop}" width="7.2" height="10" rx="2" fill="#d3cbe8" stroke="#22157d" stroke-width="1.4"/>
          <rect x="${px - 3.6}" y="${125}" width="7.2" height="${drop + 2}" rx="2" fill="url(#lock-brass-${id})" stroke="#22157d" stroke-width="1.4"/>`;
      }).join('')}
      <circle cx="225" cy="125" r="8" fill="#8275ab" stroke="#22157d" stroke-width="2"/>
      <g transform="translate(${boltX} 0)">
        <path d="M227 118h30q5 0 5 7t-5 7h-30Z" fill="#dfd7f5" stroke="#22157d" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M231 122h23" stroke="#fffdf7" stroke-width="2" stroke-linecap="round" opacity=".75"/>
      </g>
      <path d="M242 100h16l-22 68h-16Z" fill="#fffdf7" opacity=".08"/>
    </g>
    <rect x="128" y="102" width="152" height="63" rx="10" fill="none" stroke="#22157d" stroke-width="3.2"/>
    <path d="M106 121l9-5h15v28h-15l-9-5Z" fill="#dad2f0" stroke="#22157d" stroke-width="2.8" stroke-linejoin="round"/>
    <rect x="112" y="121" width="11" height="18" rx="2" fill="#22157d"/>
    ${Array.from({length: count}, (_, i) => {
      const x = 204 + (i - (count - 1) / 2) * 19;
      const done = i < index || open;
      const color = keyColors[keyColorIndex(number, i)][0];
      return `<g transform="translate(${x} 179)">
        <circle r="6.4" fill="${done || i === index ? color : '#fffdf7'}" fill-opacity="${done || i === index ? '1' : '.55'}" stroke="#22157d" stroke-width="1.7"/>
        ${done ? '<path d="m-2.8 0 1.9 2 3.9-4" fill="none" stroke="#22157d" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' : ''}
      </g>`;
    }).join('')}
  </svg>`;
}

function artHero() {
  return `<div class="home-lock">${artLock(1, {open: true, id: 'hero'})}</div>
    <div class="home-key">${artKey([1, 3, 2], {id: 'hero', bow: 'classic'})}</div>
    <svg viewBox="0 0 300 228" class="hero-glints" aria-hidden="true"><path d="M243 33q3 19 19 22-17 2-19 21-2-19-19-21 17-3 19-22Z" fill="#ffcd54"/><path d="M58 46q1 11 11 13-10 1-11 12-1-11-11-12 10-2 11-13Z" fill="#8c71eb"/><path d="m264 123 5-11m5 18 11-5" fill="none" stroke="#ff8aa3" stroke-width="4" stroke-linecap="round"/></svg>`;
}

function artPrinter(pattern, index, bow = 'classic') {
  return `<div class="printer" aria-hidden="true">
    <div class="printer-shell"><div class="printer-bay">
      <div class="printer-rail"></div><div class="printer-nozzle"></div>
      <div class="printer-key">${artKey(pattern, {index, bow, id: 'print'})}</div><div class="printer-tray"></div>
    </div><div class="printer-console"><span class="printer-led"></span><div class="printer-meter"><i></i></div><span class="printer-dial"></span></div></div>
  </div>`;
}

function artTest(round) {
  const {phase, count, level} = round;
  return `<div class="lock-scene" data-lock-phase="${phase}" data-key-bow="${keyBowStyle(level.number, round.index)}">${artLock(count, {index: round.index, number: level.number, open: phase === 'success'})}</div>`;
}

export {KEY_BOWS, artIcon, artKey, artHero, artPrinter, artTest, getKeyBow, keyBowStyle, keyColorIndex, keyColors, lockColors};
