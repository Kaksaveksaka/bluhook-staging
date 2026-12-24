const radians = Math.PI / 180;

export function tiltVector(x, y, deadZone = .12) {
  const length = Math.hypot(x, y);
  const force = Math.max(0, Math.min(1, (length - deadZone) / (1 - deadZone)));
  return force ? {x: x / length * force, y: y / length * force} : {x: 0, y: 0};
}

export function pointTilt(x, y, rect) {
  return tiltVector((x - rect.left) * 2 / rect.width - 1, (y - rect.top) * 2 / rect.height - 1);
}

export function arrowPadVector(x, y, rect) {
  if (!rect?.width || !rect?.height) return {x: 0, y: 0};
  const col = (x - rect.left) * 3 / rect.width;
  const row = (y - rect.top) * 2 / rect.height;
  const dx = col < 1 ? -1 : col > 2 ? 1 : 0;
  const dy = row < 1 ? -1 : dx === 0 ? 1 : 0;
  return tiltVector(dx, dy, 0);
}

export function screenGravity(beta, gamma, angle) {
  const pitch = beta * radians;
  const roll = gamma * radians;
  const rotation = angle * radians;
  const x = Math.sin(roll) * Math.cos(pitch);
  const y = Math.sin(pitch);
  return {x: x * Math.cos(rotation) + y * Math.sin(rotation), y: y * Math.cos(rotation) - x * Math.sin(rotation)};
}

export function isMobileDevice() {
  const ua = globalThis.navigator?.userAgent || '';
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const coarse = Boolean(globalThis.window?.matchMedia?.('(pointer: coarse)')?.matches && (globalThis.navigator?.maxTouchPoints ?? 0) > 0);
  return mobileUa || coarse;
}

export function readGamepadTilt(pads = globalThis.navigator?.getGamepads?.()) {
  if (!pads) return {x: 0, y: 0};
  for (const pad of pads) {
    if (!pad || !pad.connected) continue;
    const dpadX = (pad.buttons?.[15]?.pressed ? 1 : 0) - (pad.buttons?.[14]?.pressed ? 1 : 0);
    const dpadY = (pad.buttons?.[13]?.pressed ? 1 : 0) - (pad.buttons?.[12]?.pressed ? 1 : 0);
    if (dpadX || dpadY) return tiltVector(dpadX, dpadY, .14);
    const lx = pad.axes?.[0] ?? 0;
    const ly = pad.axes?.[1] ?? 0;
    const left = tiltVector(lx, ly, .14);
    if (left.x || left.y) return left;
    if ((pad.axes?.length ?? 0) >= 4) {
      const right = tiltVector(pad.axes[2] ?? 0, pad.axes[3] ?? 0, .14);
      if (right.x || right.y) return right;
    }
  }
  return {x: 0, y: 0};
}

export function detectGamepadInfo(pads = globalThis.navigator?.getGamepads?.()) {
  if (!pads) return {connected: false, name: '', isXbox: false};
  for (const pad of pads) {
    if (!pad || !pad.connected) continue;
    const name = pad.id || 'Controller';
    return {connected: true, name, isXbox: /xbox|xinput|045e/i.test(name)};
  }
  return {connected: false, name: '', isXbox: false};
}

export function readGamepadActions(pads = globalThis.navigator?.getGamepads?.()) {
  const actions = {confirm: false, cancel: false, recenter: false, restart: false};
  if (!pads) return actions;
  for (const pad of pads) {
    if (!pad || !pad.connected) continue;
    if (pad.buttons?.[0]?.pressed) actions.confirm = true;
    if (pad.buttons?.[1]?.pressed) actions.cancel = true;
    if (pad.buttons?.[8]?.pressed) actions.recenter = true;
    if (pad.buttons?.[3]?.pressed || pad.buttons?.[9]?.pressed) actions.restart = true;
  }
  return actions;
}

export function parseControllerMotion(vendorId, productId, reportId, view) {
  if (vendorId === 0x054c && (productId === 0x0ce6 || productId === 0x0df2)) {
    const offset = reportId === 0x01 ? 22 : reportId === 0x31 ? 23 : -1;
    if (offset < 0 || view.byteLength < offset + 6) return null;
    const ax = view.getInt16(offset, true);
    const az = view.getInt16(offset + 4, true);
    return {x: (-ax / 8192) || 0, y: (-az / 8192) || 0};
  }
  if (vendorId === 0x054c && (productId === 0x05c4 || productId === 0x09cc)) {
    const offset = reportId === 0x01 ? 19 : reportId === 0x11 ? 21 : -1;
    if (offset < 0 || view.byteLength < offset + 6) return null;
    const ax = view.getInt16(offset, true);
    const az = view.getInt16(offset + 4, true);
    return {x: (-ax / 8192) || 0, y: (-az / 8192) || 0};
  }
  if (vendorId === 0x057e && (productId === 0x2009 || productId === 0x2006 || productId === 0x2007)) {
    if (reportId !== 0x30 || view.byteLength < 19) return null;
    const ax = view.getInt16(13, true);
    const ay = view.getInt16(15, true);
    return {x: (-ay / 4096) || 0, y: (ax / 4096) || 0};
  }
  return null;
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

export async function connectControllerGyro(onDisconnect) {
  if (!navigator.hid || !window.isSecureContext) {
    throw new Error('Controller gyro needs Chrome or Edge over HTTPS. Analog sticks, D-pad, and keyboard still work.');
  }
  const filters = [
    {vendorId: 0x054c, productId: 0x0ce6},
    {vendorId: 0x054c, productId: 0x0df2},
    {vendorId: 0x054c, productId: 0x05c4},
    {vendorId: 0x054c, productId: 0x09cc},
    {vendorId: 0x057e, productId: 0x2009},
    {vendorId: 0x057e, productId: 0x2006},
    {vendorId: 0x057e, productId: 0x2007},
  ];
  const devices = await navigator.hid.requestDevice({filters});
  const device = devices?.[0];
  if (!device) {
    const padInfo = detectGamepadInfo();
    if (padInfo.isXbox) {
      throw new Error('Standard Xbox controllers have no built-in gyro hardware. Use Left Stick or D-Pad — or switch a 3rd-party gyro pad to Switch Pro / PS mode.');
    }
    throw new Error('No gyro controller selected (DualSense, DualShock 4, or Switch Pro required). Analog sticks, D-pad, mouse, and keys work automatically.');
  }
  if (!device.opened) await device.open();

  if (device.vendorId === 0x057e) {
    try {
      await device.sendReport(0x01, new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0x40, 0x01]));
      await device.sendReport(0x01, new Uint8Array([1, 0, 0, 0, 0, 0, 0, 0, 0, 0x03, 0x30]));
    } catch {
      // Ignore if device already streams or rejects output command
    }
  }

  let smooth, neutral;
  let ready;
  const sensor = new Promise(resolve => { ready = resolve; });
  const onReport = event => {
    const view = event.data instanceof DataView ? event.data : new DataView(event.data.buffer);
    const parsed = parseControllerMotion(device.vendorId, device.productId, event.reportId, view);
    if (!parsed) return;
    if (!smooth) {
      smooth = {...parsed};
      neutral = {...parsed};
      ready(true);
    } else {
      smooth.x += (parsed.x - smooth.x) * .35;
      smooth.y += (parsed.y - smooth.y) * .35;
    }
  };
  const handleDisconnect = event => {
    if (event.device !== device) return;
    stop();
    onDisconnect?.();
  };
  const stop = () => {
    device.removeEventListener('inputreport', onReport);
    navigator.hid.removeEventListener('disconnect', handleDisconnect);
    device.close().catch(() => {});
  };
  device.addEventListener('inputreport', onReport);
  navigator.hid.addEventListener('disconnect', handleDisconnect);
  const timeout = setTimeout(() => ready(false), 2500);
  const detected = await sensor;
  clearTimeout(timeout);
  if (!detected) {
    stop();
    throw new Error('No gyro packets received from controller. Analog sticks and D-pad still work.');
  }
  return {
    name: device.productName || 'Controller',
    read: () => tiltVector((smooth.x - neutral.x) / .38, (smooth.y - neutral.y) / .38),
    center: () => { neutral = {...smooth}; },
    stop,
  };
}
