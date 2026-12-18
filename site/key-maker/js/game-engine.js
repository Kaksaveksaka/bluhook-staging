export function keyStars(number, retries, peeks) {
  const mistakes = retries + peeks;
  const grace = number <= 5 ? 1 : 0;
  if (mistakes <= grace) return 3;
  return mistakes === grace + 1 ? 2 : 1;
}

function matchingKey(target, blank) {
  return target.length === blank.length && target.every((height, index) => height === blank[index]);
}

export class KeyRound {
  #peekUsed = false;

  constructor(level, retries = 0, peeks = 0) {
    this.level = level;
    this.phase = 'memorize';
    this.index = 0;
    this.tooth = 0;
    this.retries = retries;
    this.peeks = peeks;
    this.blanks = level.keys.map(key => key.map(() => 0));
  }

  get target() { return this.level.keys[this.index]; }
  get blank() { return this.blanks[this.index]; }
  get count() { return this.level.keys.length; }
  get matches() { return matchingKey(this.target, this.blank); }
  get canPeek() { return this.phase === 'reconstruct' && !this.#peekUsed; }
  canPeekWith(banked = 0) { return this.phase === 'reconstruct' && banked > 0; }
  get stars() { return keyStars(this.level.number, this.retries, this.peeks); }

  advance() {
    const last = this.index === this.count - 1;
    switch (this.phase) {
      case 'memorize':
        if (last) this.enter('reconstruct');
        else this.index++;
        break;
      case 'peek':
        this.phase = 'reconstruct';
        break;
      case 'manufacture':
        if (last) this.enter('validate');
        else this.index++;
        break;
      case 'validate':
        if (!this.matches) this.phase = 'failure';
        else if (last) this.phase = 'success';
        else this.index++;
        break;
    }
  }

  enter(phase) {
    this.phase = phase;
    this.index = 0;
    this.tooth = 0;
  }

  select(index) {
    if (this.phase !== 'reconstruct' || !Number.isInteger(index) || index < 0 || index >= this.blank.length || index === this.tooth) return false;
    this.tooth = index;
    return true;
  }

  adjust(delta) {
    if (this.phase !== 'reconstruct' || (delta !== 1 && delta !== -1)) return false;
    const height = this.blank[this.tooth] + delta;
    if (height < 0 || height > this.level.maxHeight) return false;
    this.blank[this.tooth] = height;
    return true;
  }

  confirm() {
    if (this.phase !== 'reconstruct') return false;
    if (this.index === this.count - 1) this.enter('manufacture');
    else {
      this.index++;
      this.tooth = 0;
    }
    return true;
  }

  back() {
    if (this.phase !== 'reconstruct' || this.index === 0) return false;
    this.index--;
    this.tooth = 0;
    return true;
  }

  peek(force = false) {
    if (this.phase !== 'reconstruct' || (!force && this.#peekUsed)) return false;
    this.#peekUsed = true;
    this.peeks++;
    this.phase = 'peek';
    return true;
  }
}
