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

const keyEntryX = 118;
const keyEntryY = 136;

function artLock(count, {index = 0, number = 1, open = false, id = 'lock', testKey = ''} = {}) {
  const [top, face, edge] = lockColors[(number - 1) % lockColors.length];
  return `<svg class="work-lock${open ? ' opened' : ''}" viewBox="${id === 'hero' ? '101 -8 207 220' : '0 -4 320 218'}" aria-hidden="true">
    <defs>
      <linearGradient id="lock-face-${id}" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${face}"/></linearGradient>
      <linearGradient id="lock-steel-${id}" x2="0" y2="1"><stop stop-color="#f5f0ff"/><stop offset=".4" stop-color="#d7cfee"/><stop offset="1" stop-color="#a79bc8"/></linearGradient>
      <clipPath id="lock-window-${id}"><rect x="126" y="104" width="154" height="59" rx="9"/></clipPath>
    </defs>
    <ellipse cx="203" cy="204" rx="90" ry="5.5" fill="#302379" opacity=".14"/>
    <path d="M162 82V77h20v5m43 0v-5h20v5" fill="#3d315f" stroke="#211841" stroke-width="2.2" stroke-linejoin="round"/>
    <g class="lock-shackle" fill="none" stroke-linecap="round">
      <path d="M172 109V52a31.5 31.5 0 0 1 63 0v31" stroke="#25204a" stroke-width="17"/>
      <path d="M172 109V52a31.5 31.5 0 0 1 63 0v31" stroke="url(#lock-steel-${id})" stroke-width="11.5"/>
      <path d="M169 70V53a34.5 34.5 0 0 1 32-35" stroke="#fffdf7" stroke-width="2" opacity=".82"/>
    </g>
    <rect x="112" y="87" width="182" height="111" rx="19" fill="${edge}" stroke="#25204a" stroke-width="3.2"/>
    <rect x="112" y="83" width="182" height="108" rx="19" fill="url(#lock-face-${id})" stroke="#25204a" stroke-width="3.2"/>
    <path d="M134 90h138q9 0 13 7" fill="none" stroke="#fffdf7" stroke-width="2.3" stroke-linecap="round" opacity=".66"/>
    <rect x="126" y="104" width="154" height="59" rx="9" fill="#302b4e" stroke="#25204a" stroke-width="3"/>
    <path d="M130 119v-4q0-7 7-7h131" fill="none" stroke="#ffffff" stroke-opacity=".17" stroke-width="2" stroke-linecap="round"/>
    <path d="M130 145h83v-22h-83Z" fill="#211b36"/>
    <path d="M128 147h109m-109 4h107" fill="none" stroke="#b2aacd" stroke-width="1.35" opacity=".43"/>
    <g clip-path="url(#lock-window-${id})">
      <path d="M216 149v-31h32v31h15" fill="none" stroke="#6f648c" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path class="lock-bolt" d="M230 105h14v32l-5 6h-9l-5-6v-25Z" fill="#cabcde" stroke="#211b36" stroke-width="2.2" stroke-linejoin="round"/>
      <path class="lock-bolt" d="M231 114v17" fill="none" stroke="#f9edff" stroke-width="2.2" stroke-linecap="round" opacity=".68"/>
      <path d="M253 134h13" fill="none" stroke="#a99fbd" stroke-width="2" stroke-linecap="round"/>
    </g>
    <path d="M107 128l8-6h20v28h-20l-8-6Z" fill="#211b36" stroke="#25204a" stroke-width="2.5" stroke-linejoin="round"/>
    ${testKey}
    <path class="entry-rim" d="M107 128l8-6h19m-27 22 8 6h19" fill="none" stroke="#a89bbf" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M251 107h13l-17 21h-13Z" fill="#fffdf7" opacity=".09"/>
    ${Array.from({length: count}, (_, i) => {
      const x = 203 + (i - (count - 1) / 2) * 19;
      const done = i < index || open;
      const color = keyColors[keyColorIndex(number, i)][0];
      return `<g transform="translate(${x} 177)">
        <circle r="6.2" fill="${done || i === index ? color : '#fffdf7'}" fill-opacity="${done || i === index ? '1' : '.52'}" stroke="#39305d" stroke-width="1.55"/>
        ${done ? '<path d="m-2.8 0 1.9 2 3.9-4" fill="none" stroke="#25204a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' : ''}
      </g>`;
    }).join('')}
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
  const state = unlocked ? ' just-unlocked' : phase === 'validate' ? (matches ? (last ? ' testing-final' : ' testing-match') : ' testing-snap') : '';
  // Keep the blade visible through the slot and the cutaway while the case covers it elsewhere.
  const testKey = phase === 'validate' || unlocked ? `<defs><clipPath id="test-key-entry"><path d="M-300-145H-11V-11H8V-28H156V26H8V11H-11V145H-300Z"/></clipPath></defs>
    <g class="test-key" transform="translate(${keyEntryX} ${keyEntryY})">
      <g clip-path="url(#test-key-entry)"><g class="test-pivot"><g class="test-slide">
        <svg x="-120.84" y="-31.27" width="127.2" height="54.06" viewBox="0 0 240 102" overflow="visible">${artKey(blank, {index: keyColorIndex(level.number, index), id: 'test', split: !matches})}</svg>
      </g></g></g>
      ${!matches ? '<path class="snap-flash" d="M-21-14l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" fill="#fff3a3"/>' : ''}
    </g>` : '';
  return `<div class="lock-scene${state}">${artLock(count, {index, number: level.number, open: unlocked, testKey})}
    ${unlocked ? '<div class="unlock-glints" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' : ''}
  </div>`;
}

export {artIcon, artKey, artHero, artPrinter, artTest, keyColorIndex, keyColors};
