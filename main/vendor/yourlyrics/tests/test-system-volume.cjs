'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createSystemVolumeController } = require('../src/main/audio/system-volume');

function makeDeferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

test('win32: reads JSON volume, handles muted, passes windowsHide: true', async () => {
  const calls = [];
  let response = { err: null, stdout: '{"volume":0.6250,"muted":false}\n' };
  const ctrl = createSystemVolumeController({
    platform: 'win32',
    existsSync: () => true,
    resolveWinHelperPath: () => 'C:\\fake\\loudness-tap.exe',
    execFile(cmd, args, opts, cb) {
      calls.push({ cmd, args, opts });
      cb(response.err, response.stdout);
    },
  });

  const vol = await ctrl.readSystemVolume();
  assert.equal(vol, 0.625);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].cmd, 'C:\\fake\\loudness-tap.exe');
  assert.deepEqual(calls[0].args, ['--get-volume']);
  assert.equal(calls[0].opts.windowsHide, true);

  response = { err: null, stdout: '{"volume":0.7500,"muted":true}\n' };
  assert.equal(await ctrl.readSystemVolume(), 0);
});

test('win32: writes --set-volume, clamps 0..1, coalesces rapid writes, skips read while writing', async () => {
  const calls = [];
  const gates = [];
  const ctrl = createSystemVolumeController({
    platform: 'win32',
    existsSync: () => true,
    resolveWinHelperPath: () => 'C:\\fake\\loudness-tap.exe',
    execFile(cmd, args, opts, cb) {
      const gate = makeDeferred();
      calls.push({ cmd, args, opts });
      gates.push(() => {
        cb(null, '');
        gate.resolve();
      });
    },
  });

  // Burst synchronous writes coalesce to the last value (0.50).
  ctrl.writeSystemVolume(0.1);
  ctrl.writeSystemVolume(0.3);
  ctrl.writeSystemVolume(0.5);
  await Promise.resolve();
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].args, ['--set-volume', '0.50']);
  assert.equal(calls[0].opts.windowsHide, true);

  // While write is in flight, readSystemVolume returns null instead of racing.
  assert.equal(await ctrl.readSystemVolume(), null);

  // Another write queued while in flight flushes after first completes, clamped to 0.00.
  ctrl.writeSystemVolume(-0.4);
  assert.equal(calls.length, 1);
  gates[0]();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].args, ['--set-volume', '0.00']);
  gates[1]();
});

test('linux: wpctl read (including MUTED) and write (mute on 0, unmute on >0)', async () => {
  const calls = [];
  let getOut = 'Volume: 0.42\n';
  const ctrl = createSystemVolumeController({
    platform: 'linux',
    execFile(cmd, args, opts, cb) {
      calls.push({ cmd, args, opts });
      if (cmd === 'wpctl' && args[0] === 'get-volume') {
        return cb(null, getOut);
      }
      if (cmd === 'wpctl') {
        return cb(null, '');
      }
      cb(new Error('unexpected cmd'));
    },
  });

  assert.equal(await ctrl.readSystemVolume(), 0.42);
  getOut = 'Volume: 0.80 [MUTED]\n';
  assert.equal(await ctrl.readSystemVolume(), 0);

  calls.length = 0;
  ctrl.writeSystemVolume(0);
  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual(
    calls.map((c) => [c.cmd, ...c.args]),
    [
      ['wpctl', 'set-volume', '@DEFAULT_AUDIO_SINK@', '0'],
      ['wpctl', 'set-mute', '@DEFAULT_AUDIO_SINK@', '1'],
    ]
  );

  calls.length = 0;
  ctrl.writeSystemVolume(0.73);
  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual(
    calls.map((c) => [c.cmd, ...c.args]),
    [
      ['wpctl', 'set-mute', '@DEFAULT_AUDIO_SINK@', '0'],
      ['wpctl', 'set-volume', '-l', '1.0', '@DEFAULT_AUDIO_SINK@', '0.73'],
    ]
  );
});

test('linux: falls back to pactl when wpctl fails (including get-sink-mute yes)', async () => {
  const calls = [];
  let muteOut = 'Mute: no\n';
  const ctrl = createSystemVolumeController({
    platform: 'linux',
    execFile(cmd, args, _opts, cb) {
      calls.push([cmd, ...args]);
      if (cmd === 'wpctl') {
        const err = new Error('ENOENT');
        err.code = 'ENOENT';
        return cb(err, '');
      }
      if (cmd === 'pactl' && args[0] === 'get-sink-mute') {
        return cb(null, muteOut);
      }
      if (cmd === 'pactl' && args[0] === 'get-sink-volume') {
        return cb(null, 'Volume: front-left: 45875 /  70% / -9.30 dB');
      }
      if (cmd === 'pactl') {
        return cb(null, '');
      }
      cb(new Error('unexpected cmd'));
    },
  });

  assert.equal(await ctrl.readSystemVolume(), 0.7);
  muteOut = 'Mute: yes\n';
  assert.equal(await ctrl.readSystemVolume(), 0);

  calls.length = 0;
  ctrl.writeSystemVolume(0.55);
  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual(calls, [
    ['pactl', 'set-sink-mute', '@DEFAULT_SINK@', '0'],
    ['pactl', 'set-sink-volume', '@DEFAULT_SINK@', '55%'],
  ]);
});

test('linux: falls back to amixer when wpctl and pactl both fail', async () => {
  const calls = [];
  let amixerOut = '  Front Left: Playback 42598 [65%] [on]\n';
  const ctrl = createSystemVolumeController({
    platform: 'linux',
    execFile(cmd, args, _opts, cb) {
      calls.push([cmd, ...args]);
      if (cmd === 'wpctl' || cmd === 'pactl') {
        return cb(new Error('not found'), '');
      }
      if (cmd === 'amixer' && args[0] === 'sget') {
        return cb(null, amixerOut);
      }
      if (cmd === 'amixer') {
        return cb(null, '');
      }
      cb(new Error('unexpected cmd'));
    },
  });

  assert.equal(await ctrl.readSystemVolume(), 0.65);
  amixerOut = '  Front Left: Playback 42598 [65%] [off]\n';
  assert.equal(await ctrl.readSystemVolume(), 0);

  calls.length = 0;
  ctrl.writeSystemVolume(0.4);
  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual(calls, [['amixer', 'sset', 'Master', '40%', 'unmute']]);
});

test('darwin: preserves osascript read, muted, and write behavior', async () => {
  const calls = [];
  let out = 'output volume:55, input volume:50, alert volume:100, output muted:false';
  const ctrl = createSystemVolumeController({
    platform: 'darwin',
    execFile(cmd, args, _opts, cb) {
      calls.push([cmd, ...args]);
      cb(null, out);
    },
  });

  assert.equal(await ctrl.readSystemVolume(), 0.55);
  out = 'output volume:55, input volume:50, alert volume:100, output muted:true';
  assert.equal(await ctrl.readSystemVolume(), 0);

  calls.length = 0;
  ctrl.writeSystemVolume(0);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(calls, [['/usr/bin/osascript', '-e', 'set volume output volume 0 with output muted']]);

  calls.length = 0;
  ctrl.writeSystemVolume(0.8);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(calls, [['/usr/bin/osascript', '-e', 'set volume output volume 80 without output muted']]);
});
