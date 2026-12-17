/**
 * LyricsFlow - Apple Music synced lyrics client.
 *
 * @license MIT
 * @copyright 2026 Nurislam Aibekuly, Yaseen Abou'asy & LyricsFlow™.
 */
import { nativeTheme } from 'electron';
import os from 'os';
const isWin = process.platform === 'win32';
export const winBuild = isWin ? (Number(String(os.release()).split('.').pop()) || 0) : 0;
export const useDwmBackdrop = isWin && winBuild >= 22621;
const ACCENT_ACRYLIC = 4;
const ACCENT_BLURBEHIND = 3;
const WCA_ACCENT_POLICY = 19;
let koffi = null;
let setCompositionAttribute = null;
let getExStyle = null;
let setExStyle = null;
let extendFrame = null;
const GWL_EXSTYLE = -20;
const WS_EX_NOREDIRECTIONBITMAP = 0x00200000;
async function loadKoffi() {
    if (koffi)
        return;
    const mod = await import('koffi');
    koffi = mod.default;
    const AccentPolicy = koffi.struct('AccentPolicy', {
        nAccentState: 'int',
        nFlags: 'int',
        nColor: 'uint32',
        nAnimationId: 'int'
    });
    const WCAData = koffi.struct('WCAData', {
        nAttribute: 'int',
        pvData: koffi.pointer('pvData', AccentPolicy),
        cbData: 'int'
    });
    const Margins = koffi.struct('Margins', {
        leftWidth: 'int',
        rightWidth: 'int',
        topHeight: 'int',
        bottomHeight: 'int'
    });
    const user32 = koffi.load('user32.dll');
    const dwmapi = koffi.load('dwmapi.dll');
    setCompositionAttribute = user32.func('bool SetWindowCompositionAttribute(void *hwnd, WCAData *data)');
    getExStyle = user32.func('int64 GetWindowLongPtrW(void *hwnd, int nIndex)');
    setExStyle = user32.func('int64 SetWindowLongPtrW(void *hwnd, int nIndex, int64 value)');
    extendFrame = dwmapi.func('long DwmExtendFrameIntoClientArea(void *hwnd, Margins *pMargins)');
}
const noRedirectionApplied = new WeakSet();
function ensureNoRedirection(hwnd) {
    if (noRedirectionApplied.has(hwnd))
        return;
    const cur = Number(getExStyle(hwnd, GWL_EXSTYLE));
    const updated = setExStyle(hwnd, GWL_EXSTYLE, BigInt(cur | WS_EX_NOREDIRECTIONBITMAP));
    if (Number(updated) !== 0)
        noRedirectionApplied.add(hwnd);
}
function tintFor(dark) {
    return dark ? 0xAA1E1E1E >>> 0 : 0xCCF7F7F7 >>> 0;
}
async function applyWcaBlur(win, dark, state) {
    try {
        await loadKoffi();
        const hwnd = win.getNativeWindowHandle().readUInt32LE();
        ensureNoRedirection(hwnd);
        extendFrame(hwnd, { leftWidth: -1, rightWidth: -1, topHeight: -1, bottomHeight: -1 });
        const data = {
            nAttribute: WCA_ACCENT_POLICY,
            pvData: {
                nAccentState: state === ACCENT_BLURBEHIND ? ACCENT_BLURBEHIND : ACCENT_ACRYLIC,
                nFlags: 0,
                nColor: tintFor(dark),
                nAnimationId: 0
            },
            cbData: 16
        };
        const ok = setCompositionAttribute(hwnd, data);
        if (!ok)
            console.warn('[acrylic] SetWindowCompositionAttribute returned false');
    }
    catch (err) {
        console.warn('[acrylic]', err.message);
    }
}
export function applyAcrylic(win) {
    if (!isWin || win.isDestroyed())
        return;
    if (useDwmBackdrop) {
        win.setBackgroundMaterial('mica');
    }
    else {
        applyWcaBlur(win, nativeTheme.shouldUseDarkColors, ACCENT_ACRYLIC);
    }
}
export function watchAcrylic(win) {
    if (!isWin || useDwmBackdrop)
        return;
    let stableTimer = null;
    let moving = false;
    const setState = (state) => {
        if (!win.isDestroyed())
            applyWcaBlur(win, nativeTheme.shouldUseDarkColors, state);
    };
    const harden = () => {
        if (stableTimer)
            clearTimeout(stableTimer);
        stableTimer = null;
        moving = false;
        setState(ACCENT_ACRYLIC);
    };
    const onMotion = () => {
        if (!moving) {
            moving = true;
            setState(ACCENT_BLURBEHIND);
        }
        if (stableTimer)
            clearTimeout(stableTimer);
        stableTimer = setTimeout(harden, 150);
    };
    nativeTheme.on('updated', harden);
    win.on('show', harden);
    win.on('maximize', harden);
    win.on('unmaximize', harden);
    win.on('restore', harden);
    win.on('move', onMotion);
    win.on('resize', onMotion);
}
