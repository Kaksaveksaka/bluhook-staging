// Start level, keys per round, teeth per key, tallest tooth, seconds per preview.
const lessons = [
  [1, 1, 2, 2, 4.6],
  [3, 1, 3, 3, 4.4],
  [6, 2, 2, 2, 4.4],
  [10, 2, 3, 3, 4.2],
  [15, 1, 4, 4, 4.0],
  [21, 2, 3, 3, 4.1],
  [28, 2, 4, 4, 3.9],
  [35, 1, 5, 4, 3.8],
  [41, 2, 4, 4, 3.8],
  [48, 2, 5, 4, 3.7],
  [55, 1, 6, 4, 3.5],
  [61, 3, 3, 3, 4.2],
  [71, 2, 5, 4, 3.7],
  [77, 3, 4, 4, 3.9],
  [85, 2, 5, 4, 3.6],
  [91, 3, 5, 4, 3.7],
  [101, 2, 6, 4, 3.5],
  [106, 4, 3, 4, 4.1],
  [113, 4, 4, 4, 3.8],
];

const introPatterns = [[1, 2], [2, 0], [1, 2, 0], [2, 0, 3], [3, 1, 2]];
export const KEY_LEVEL_COUNT = 120;

export function keyDifficulty(number) {
  if (number <= 5) return 'Easy';
  if (number >= 10 && number % 10 === 0) return 'Very Hard';
  if (number === 12 || number % 10 === 5) return 'Hard';
  return 'Normal';
}

function makeKeyRandom(seed) {
  let state = seed >>> 0;
  return limit => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) % limit;
  };
}

function makeRound(random, keyCount, teeth, maxHeight, similar) {
  const keys = [];
  for (let index = 0; index < keyCount; index++) {
    let pattern;
    do {
      if (similar && index === 1) {
        pattern = [...keys[0]];
        const tooth = random(teeth);
        const height = pattern[tooth];
        pattern[tooth] = height === 0 || (height < maxHeight && random(2)) ? height + 1 : height - 1;
      } else {
        pattern = Array.from({length: teeth}, () => random(maxHeight + 1));
      }
    } while (new Set(pattern).size < 2 || keys.some(key => key.join('') === pattern.join('')));
    keys.push(pattern);
  }
  return keys;
}

export function makeKeyCampaign(seed = 0x6b657931) {
  const random = makeKeyRandom((seed >>> 0) || 1);
  const used = new Set();
  return Array.from({length: KEY_LEVEL_COUNT}, (_, index) => {
    const number = index + 1;
    let [, keyCount, teeth, maxHeight, seconds] = lessons.findLast(([start]) => number >= start);
    const difficulty = keyDifficulty(number);
    const hard = difficulty === 'Hard';
    const veryHard = difficulty === 'Very Hard';
    if (hard || veryHard) teeth = Math.min(6, teeth + 1);
    if (veryHard) maxHeight = Math.min(4, maxHeight + 1);
    if (number >= 21 && number % 10 === 1 && ! [61, 71, 91, 101].includes(number)) {
      teeth = Math.max(2, teeth - 1);
    }
    let keys;
    let signature;
    do {
      keys = introPatterns[index] ? [introPatterns[index]] : makeRound(random, keyCount, teeth, maxHeight, veryHard);
      signature = keys.map(key => key.join('')).join('|');
    } while (used.has(signature));
    used.add(signature);
    const previewMs = Math.round(Math.max(3, seconds - (veryHard ? 0.55 : hard ? 0.3 : 0)) * 1000);
    return Object.freeze({number, difficulty, maxHeight, previewMs, keys: Object.freeze(keys.map(key => Object.freeze(key)))});
  });
}

export const KEY_LEVELS = Object.freeze(makeKeyCampaign());
