const { execFile: defaultExecFile } = require('node:child_process');
const { existsSync: defaultExistsSync } = require('node:fs');
const path = require('node:path');

function defaultResolveWinHelperPath() {
  let electronApp = null;
  try {
    ({ app: electronApp } = require('electron'));
  } catch {}
  if (electronApp?.isPackaged) {
    return path.join(process.resourcesPath, 'vendor', 'windows-loudness', 'loudness-tap.exe');
  }
  return path.join(__dirname, '../../../vendor/windows-loudness/build/loudness-tap.exe');
}

function clampFraction(value) {
  return Math.min(1, Math.max(0, value));
}

function createSystemVolumeController(deps = {}) {
  const platform = deps.platform ?? process.platform;
  const execFile = deps.execFile ?? defaultExecFile;
  const existsSync = deps.existsSync ?? defaultExistsSync;
  const resolveWinHelperPath = deps.resolveWinHelperPath ?? defaultResolveWinHelperPath;

  let linuxBackend = null;
  let pendingVolumePercent = null;
  let volumeWriteInFlight = false;
  let flushQueued = false;

  function execText(cmd, args) {
    return new Promise((resolve) => {
      execFile(cmd, args, { timeout: 1500, windowsHide: true }, (err, stdout) => {
        resolve({
          ok: !err,
          stdout: typeof stdout === 'string' ? stdout : String(stdout || ''),
          err: err || null,
        });
      });
    });
  }

  function linuxCandidateOrder() {
    const all = ['wpctl', 'pactl', 'amixer'];
    if (!linuxBackend) return all;
    return [linuxBackend, ...all.filter((name) => name !== linuxBackend)];
  }

  async function readLinuxVolume() {
    for (const backend of linuxCandidateOrder()) {
      if (backend === 'wpctl') {
        const res = await execText('wpctl', ['get-volume', '@DEFAULT_AUDIO_SINK@']);
        if (res.ok) {
          if (/\[MUTED\]/i.test(res.stdout)) {
            linuxBackend = 'wpctl';
            return 0;
          }
          const match = res.stdout.match(/Volume:\s*([0-9]+(?:\.[0-9]+)?)/i);
          if (match) {
            const num = Number(match[1]);
            if (Number.isFinite(num)) {
              linuxBackend = 'wpctl';
              return clampFraction(num);
            }
          }
        }
      } else if (backend === 'pactl') {
        const muteRes = await execText('pactl', ['get-sink-mute', '@DEFAULT_SINK@']);
        if (muteRes.ok && /yes/i.test(muteRes.stdout)) {
          linuxBackend = 'pactl';
          return 0;
        }
        const volRes = await execText('pactl', ['get-sink-volume', '@DEFAULT_SINK@']);
        if (volRes.ok) {
          const match = volRes.stdout.match(/(\d+)%/);
          if (match) {
            const num = Number(match[1]);
            if (Number.isFinite(num)) {
              linuxBackend = 'pactl';
              return clampFraction(num / 100);
            }
          }
        }
      } else if (backend === 'amixer') {
        const res = await execText('amixer', ['sget', 'Master']);
        if (res.ok) {
          if (/\[off\]/i.test(res.stdout)) {
            linuxBackend = 'amixer';
            return 0;
          }
          const match = res.stdout.match(/\[(\d+)%\]/);
          if (match) {
            const num = Number(match[1]);
            if (Number.isFinite(num)) {
              linuxBackend = 'amixer';
              return clampFraction(num / 100);
            }
          }
        }
      }
      if (linuxBackend === backend) {
        linuxBackend = null;
      }
    }
    return null;
  }

  async function writeLinuxVolume(percent) {
    for (const backend of linuxCandidateOrder()) {
      if (backend === 'wpctl') {
        if (percent <= 0) {
          const volRes = await execText('wpctl', ['set-volume', '@DEFAULT_AUDIO_SINK@', '0']);
          const muteRes = volRes.ok ? await execText('wpctl', ['set-mute', '@DEFAULT_AUDIO_SINK@', '1']) : volRes;
          if (volRes.ok && muteRes.ok) {
            linuxBackend = 'wpctl';
            return;
          }
        } else {
          const muteRes = await execText('wpctl', ['set-mute', '@DEFAULT_AUDIO_SINK@', '0']);
          const volRes = muteRes.ok
            ? await execText('wpctl', ['set-volume', '-l', '1.0', '@DEFAULT_AUDIO_SINK@', (percent / 100).toFixed(2)])
            : muteRes;
          if (muteRes.ok && volRes.ok) {
            linuxBackend = 'wpctl';
            return;
          }
        }
      } else if (backend === 'pactl') {
        if (percent <= 0) {
          const volRes = await execText('pactl', ['set-sink-volume', '@DEFAULT_SINK@', '0%']);
          const muteRes = volRes.ok ? await execText('pactl', ['set-sink-mute', '@DEFAULT_SINK@', '1']) : volRes;
          if (volRes.ok && muteRes.ok) {
            linuxBackend = 'pactl';
            return;
          }
        } else {
          const muteRes = await execText('pactl', ['set-sink-mute', '@DEFAULT_SINK@', '0']);
          const volRes = muteRes.ok
            ? await execText('pactl', ['set-sink-volume', '@DEFAULT_SINK@', `${percent}%`])
            : muteRes;
          if (muteRes.ok && volRes.ok) {
            linuxBackend = 'pactl';
            return;
          }
        }
      } else if (backend === 'amixer') {
        const res = percent <= 0
          ? await execText('amixer', ['sset', 'Master', '0%', 'mute'])
          : await execText('amixer', ['sset', 'Master', `${percent}%`, 'unmute']);
        if (res.ok) {
          linuxBackend = 'amixer';
          return;
        }
      }
      if (linuxBackend === backend) {
        linuxBackend = null;
      }
    }
  }

  async function readSystemVolume() {
    if (volumeWriteInFlight || pendingVolumePercent !== null) {
      return null;
    }
    if (platform === 'win32') {
      const helper = resolveWinHelperPath();
      if (!helper || !existsSync(helper)) return null;
      const res = await execText(helper, ['--get-volume']);
      if (!res.ok || !res.stdout) return null;
      try {
        const data = JSON.parse(res.stdout.trim());
        if (data?.muted === true) return 0;
        const vol = Number(data?.volume);
        return Number.isFinite(vol) ? clampFraction(vol) : null;
      } catch {
        return null;
      }
    }
    if (platform === 'darwin') {
      const res = await execText('/usr/bin/osascript', ['-e', 'get volume settings']);
      if (!res.ok || !res.stdout) return null;
      if (/output muted\s*:\s*true/i.test(res.stdout)) return 0;
      const match = res.stdout.match(/output volume\s*:\s*(\d+)/i);
      if (!match) return null;
      const num = Number(match[1]);
      return Number.isFinite(num) ? clampFraction(num / 100) : null;
    }
    if (platform === 'linux') {
      return readLinuxVolume();
    }
    return null;
  }

  async function performWrite(percent) {
    if (platform === 'win32') {
      const helper = resolveWinHelperPath();
      if (helper && existsSync(helper)) {
        await execText(helper, ['--set-volume', (percent / 100).toFixed(2)]);
      }
      return;
    }
    if (platform === 'darwin') {
      const script = percent <= 0
        ? 'set volume output volume 0 with output muted'
        : `set volume output volume ${percent} without output muted`;
      await execText('/usr/bin/osascript', ['-e', script]);
      return;
    }
    if (platform === 'linux') {
      await writeLinuxVolume(percent);
    }
  }

  function flushSystemVolumeWrite() {
    if (volumeWriteInFlight || pendingVolumePercent === null) return;
    const percent = pendingVolumePercent;
    pendingVolumePercent = null;
    volumeWriteInFlight = true;
    performWrite(percent).finally(() => {
      volumeWriteInFlight = false;
      if (pendingVolumePercent !== null) {
        flushSystemVolumeWrite();
      }
    });
  }

  function writeSystemVolume(fraction) {
    const num = Number(fraction);
    if (!Number.isFinite(num)) return;
    pendingVolumePercent = Math.round(clampFraction(num) * 100);
    if (flushQueued) return;
    if (!volumeWriteInFlight) {
      flushQueued = true;
      queueMicrotask(() => {
        flushQueued = false;
        flushSystemVolumeWrite();
      });
    }
  }

  return { readSystemVolume, writeSystemVolume };
}

const defaultController = createSystemVolumeController();

module.exports = {
  createSystemVolumeController,
  readSystemVolume: defaultController.readSystemVolume,
  writeSystemVolume: defaultController.writeSystemVolume,
};
