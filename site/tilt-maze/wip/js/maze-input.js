const radians = Math.PI / 180;

export function tiltVector(x, y, deadZone = .12) {
  const length = Math.hypot(x, y);
  const force = Math.max(0, Math.min(1, (length - deadZone) / (1 - deadZone)));
  return force ? {x: x / length * force, y: y / length * force} : {x: 0, y: 0};
}

export function pointTilt(x, y, rect) {
  return tiltVector((x - rect.left) * 2 / rect.width - 1, (y - rect.top) * 2 / rect.height - 1);
}

export function screenGravity(beta, gamma, angle) {
  const pitch = beta * radians;
  const roll = gamma * radians;
  const rotation = angle * radians;
  const x = Math.sin(roll) * Math.cos(pitch);
  const y = Math.sin(pitch);
  return {x: x * Math.cos(rotation) + y * Math.sin(rotation), y: y * Math.cos(rotation) - x * Math.sin(rotation)};
}

export async function connectPhoneTilt() {
  const Orientation = window.DeviceOrientationEvent;
  if (!window.isSecureContext || !Orientation) throw new Error('Phone tilt needs a supported browser over HTTPS.');
  if (typeof Orientation.requestPermission === 'function' && await Orientation.requestPermission() !== 'granted') {
    throw new Error('Motion access is off. You can still play with touch.');
  }

  let latest, neutral, angle;
  let ready;
  const sensor = new Promise(resolve => { ready = resolve; });
  const receive = event => {
    if (!Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
    const screenAngle = screen.orientation?.angle ?? window.orientation ?? 0;
    latest = screenGravity(event.beta, event.gamma, screenAngle);
    if (!neutral || angle !== screenAngle) neutral = latest;
    angle = screenAngle;
    ready(true);
  };
  window.addEventListener('deviceorientation', receive);
  const timeout = setTimeout(() => ready(false), 2000);
  const detected = await sensor;
  clearTimeout(timeout);
  if (!detected) {
    window.removeEventListener('deviceorientation', receive);
    throw new Error('No motion sensor responded. You can still play with touch.');
  }
  return {
    read: () => tiltVector((latest.x - neutral.x) / .36, (latest.y - neutral.y) / .36),
    center: () => { neutral = latest; },
    stop: () => window.removeEventListener('deviceorientation', receive),
  };
}
