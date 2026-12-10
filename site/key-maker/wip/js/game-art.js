const keyColors = [
  ['#ffd65e', '#f49636'], ['#ff82a5', '#e74780'], ['#84ecc6', '#2ba887'], ['#b4a5ff', '#7963e4'],
];
const lockColors = [
  ['#a8f3d0', '#63dca7', '#31a67b'], ['#d8c7ff', '#b09bf6', '#815bd7'],
  ['#ffdd9d', '#ffb06e', '#d48251'], ['#b6e9ff', '#7bcbe9', '#479ac3'],
];

const keyColorIndex = (number, index) => (number - 1 + index) % keyColors.length;

function artIcon(name, className = '') {
  return `<svg class="${className}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

function artKey(pattern, {index = 0, lcd = false, selected = -1, id = 'blank', split = false} = {}) {
  const [top, side] = keyColors[index];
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
  const outline = `M62 40H72L78 38${cuts}H207L228 59 217 73H66L55 85H26Q14 85 12 73L7 48Q5 34 17 30L44 25Q54 23 58 33Z M22 45l19-5q3-.6 4 3l2.6 11q.7 3-2.7 4L27 62q-3 .8-4-2l-3-11q-.8-3 2-4Z`;
  if (lcd) {
    const cursor = centers[selected];
    return `<svg class="lcd-key" viewBox="0 0 240 91" aria-hidden="true">
      <path class="lcd-ruler" d="M${left} 31h${pitch * pattern.length}${centers.map(x => `M${x} 31v-5`).join('')}"/>
      ${pattern.map((depth, i) => `<text x="${centers[i]}" y="22" text-anchor="middle" class="${i === selected ? 'selected-number' : ''}">${depth}</text>`).join('')}
      <path class="lcd-cursor" d="M${cursor} 1v7m-3-3 3 3 3-3"/>
      <path class="lcd-profile" d="${outline}" fill-rule="evenodd"/>
      <path class="lcd-groove" d="M72 66h142"/>
    </svg>`;
  }
  const key = `<path d="${outline}" transform="translate(0 4)" fill="${side}"/><path d="${outline}" fill="url(#key-fill-${id})"/>
    <path d="M69 68h148" stroke="${side}" stroke-width="4" fill="none" opacity=".76"/>
    <path d="M16 41q1-3 6-4l21-5M69 65h144" stroke="#fff9ed" stroke-width="2.7" opacity=".74" fill="none"/>`;
  return `<svg class="plastic-key" viewBox="0 0 240 102" aria-hidden="true">
    <defs><linearGradient id="key-fill-${id}" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${side}"/></linearGradient>
      ${split ? `<clipPath id="key-rear-${id}"><path d="M0 0H122L115 52l10 9-12 41H0Z"/></clipPath><clipPath id="key-tip-${id}"><path d="M122 0h118v102H113l12-41-10-9Z"/></clipPath>` : ''}
    </defs><g fill-rule="evenodd" stroke="#22157d" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
      ${split ? `<g class="key-rear" clip-path="url(#key-rear-${id})">${key}</g><g class="key-tip" clip-path="url(#key-tip-${id})">${key}</g>` : key}
    </g></svg>`;
}

const lockSocketX = (count, index) => 130 + (index - (count - 1) / 2) * 44;
const lockSocketY = 140;

function artLock(count, {index = 0, number = 1, open = false, id = 'lock', testKey = ''} = {}) {
  const [top, face, edge] = lockColors[(number - 1) % lockColors.length];
  const sockets = Array.from({length: count}, (_, i) => lockSocketX(count, i));
  return `<svg class="work-lock${open ? ' opened' : ''}" viewBox="0 0 274 210" aria-hidden="true">
    <defs>
      <linearGradient id="lock-face-${id}" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${face}"/></linearGradient>
      <linearGradient id="lock-steel-${id}" x2=".65" y2="1"><stop stop-color="#f0edff"/><stop offset=".48" stop-color="#c0b8e2"/><stop offset="1" stop-color="#9284bf"/></linearGradient>
    </defs>
    <ellipse cx="137" cy="198" rx="102" ry="8" fill="#302379" opacity=".13"/>
    <path d="M42 101 65 83q8-5 17-5h136q24 0 24 23v53q0 15-13 23l-20 11H59q-23 0-23-23v-48q0-10 6-16Z" fill="${edge}" stroke="#231783" stroke-width="3.8" stroke-linejoin="round"/>
    <path d="M43 101 67 85q8-5 16-5h134q17 0 22 14l-23 15H43Z" fill="${top}"/>
    <path d="M67 85q8-5 16-5h134q13 0 19 9" fill="none" stroke="#fffdf7" stroke-opacity=".49" stroke-width="2.2" stroke-linecap="round"/>
    <ellipse cx="106" cy="86" rx="12" ry="5.2" fill="#42357c"/>
    <ellipse cx="180" cy="86" rx="12" ry="5.2" fill="#42357c"/>
    <g class="lock-shackle" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M106 86V57a37 37 0 0 1 74 0v29" stroke="#231783" stroke-width="19"/>
      <path d="M106 86V57a37 37 0 0 1 74 0v29" stroke="url(#lock-steel-${id})" stroke-width="13"/>
      <path d="M103 66V56c0-20 15-33 33-35M177 61v20" stroke="#fffdf7" stroke-opacity=".84" stroke-width="2.9"/>
    </g>
    <rect x="36" y="94" width="186" height="94" rx="22" fill="url(#lock-face-${id})" stroke="#231783" stroke-width="3.8"/>
    <path d="M47 118v-2q0-12 13-12h138" fill="none" stroke="#fffdf7" stroke-opacity=".67" stroke-width="3.3" stroke-linecap="round"/>
    <path d="M58 180h139q11 0 16-9" fill="none" stroke="${edge}" stroke-width="2.8" stroke-linecap="round" opacity=".54"/>
    ${sockets.map((x, i) => {
      const [cap, sleeve] = keyColors[keyColorIndex(number, i)];
      return `<g class="lock-socket${i === index ? ' active-socket' : ''}${(i < index || open) ? ' matched-socket' : ''}" transform="translate(${x} ${lockSocketY})">
        <path d="M-4-15H8c6 0 11 7 11 15S14 15 8 15H-4Z" fill="#281957" opacity=".15" transform="translate(2 3)"/>
        <path d="M-4-14H7c6 0 10 6 10 14S13 14 7 14H-4Z" fill="${sleeve}" stroke="#2b1b70" stroke-width="2.4"/>
        <path d="M1-10h7q4 1 5 4" fill="none" stroke="${cap}" stroke-width="2.5" stroke-linecap="round"/>
        <ellipse cx="-4" rx="9.5" ry="14" fill="${cap}" stroke="#2b1b70" stroke-width="2.4"/>
        <ellipse class="keyhole" cx="-4" rx="6.1" ry="10.2" fill="#24164f"/>
        <path class="keyhole" d="M-7-8q-3 3-3 8" fill="none" stroke="#fff8de" stroke-opacity=".72" stroke-width="1.45" stroke-linecap="round"/>
        <path class="socket-check" d="m-9 0 3 3 7-7" fill="none" stroke="#22157d" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      </g>`;
    }).join('')}
    ${testKey}
  </svg>`;
}

function artHero() {
  return `<div class="home-lock">${artLock(1, {open: true, id: 'hero'})}</div>
    <div class="home-key">${artKey([1, 3, 2], {id: 'hero'})}</div>
    <svg viewBox="0 0 300 228" class="hero-glints" aria-hidden="true"><path d="M243 33q3 19 19 22-17 2-19 21-2-19-19-21 17-3 19-22Z" fill="#ffcd54"/><path d="M58 46q1 11 11 13-10 1-11 12-1-11-11-12 10-2 11-13Z" fill="#8c71eb"/><path d="m264 123 5-11m5 18 11-5" fill="none" stroke="#ff8aa3" stroke-width="4" stroke-linecap="round"/></svg>`;
}

function artPrinter(pattern, index) {
  return `<div class="printer" aria-hidden="true">
    <div class="printer-shell"><div class="printer-bay">
      <div class="printer-rail"></div><div class="printer-nozzle"></div>
      <div class="printer-key">${artKey(pattern, {index, id: 'print'})}</div><div class="printer-tray"></div>
    </div><div class="printer-console"><span class="printer-led"></span><div class="printer-meter"><i></i></div><span class="printer-dial"></span></div></div>
  </div>`;
}

function artTest(round) {
  const {phase, count, index, blank, matches, level} = round;
  const unlocked = phase === 'success';
  const last = index === count - 1;
  const socketX = lockSocketX(count, index);
  const state = unlocked ? ' just-unlocked' : phase === 'validate' ? (matches ? (last ? ' testing-final' : ' testing-match') : ' testing-snap') : '';
  // The clip follows the inside edge of the cylinder. The lip paints over the blade.
  const testKey = phase === 'validate' || unlocked ? `<defs><clipPath id="test-key-entry"><path d="M-260-145H0V-10Q5 0 0 10V145H-260Z"/></clipPath></defs>
    <g class="test-key" transform="translate(${socketX} ${lockSocketY})">
      <g clip-path="url(#test-key-entry)"><g class="test-pivot"><g class="test-slide">
        <svg x="-108.76" y="-28.15" width="115.2" height="48.96" viewBox="0 0 240 102" overflow="visible">${artKey(blank, {index: keyColorIndex(level.number, index), id: 'test', split: !matches})}</svg>
      </g></g></g>
      <path class="socket-lip" d="M-4-13C7-13 9 12-3 13C4 8 4-9-4-13Z" fill="${keyColors[keyColorIndex(level.number, index)][0]}"/>
      ${!matches ? '<path class="snap-flash" d="M-58-10l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" fill="#fff3a3"/>' : ''}
    </g>` : '';
  return `<div class="lock-scene${state}">${artLock(count, {index, number: level.number, open: unlocked, testKey})}
    ${unlocked ? '<div class="unlock-glints" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' : ''}
  </div>`;
}

export {artIcon, artKey, artHero, artPrinter, artTest, keyColorIndex, keyColors};
