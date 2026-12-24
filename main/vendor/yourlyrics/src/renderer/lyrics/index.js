import { groupBackgroundLines } from './parsers.js';

const CJK_SCRIPT_RE = /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F\u3040-\u309F\u30A0-\u30FF\u31F0-\u31FF\u4E00-\u9FFF\u3400-\u4DBF]/;
const AUTO_PRON_STAR_ICON = '<svg class="lyrics-auto-pron-icon" viewBox="0 0 57.822 71.260" fill="currentColor" aria-hidden="true"><path d="M27.126 15.214C27.535 15.214 27.760 14.957 27.832 14.605C28.757 9.541 28.691 9.301 34.107 8.337C34.491 8.265 34.749 8.026 34.749 7.623C34.749 7.221 34.491 6.989 34.107 6.916C28.691 5.945 28.757 5.713 27.832 0.642C27.760 0.265 27.535 0.000 27.126 0.000C26.749 0.000 26.531 0.265 26.451 0.642C25.502 5.713 25.600 5.945 20.176 6.916C19.792 6.989 19.542 7.221 19.542 7.623C19.542 8.026 19.792 8.265 20.176 8.337C25.600 9.301 25.502 9.541 26.451 14.605C26.531 14.957 26.749 15.214 27.126 15.214ZM12.049 36.706C12.614 36.706 13.002 36.326 13.082 35.760C14.209 27.412 14.481 27.437 23.112 25.755C23.645 25.683 24.065 25.295 24.065 24.722C24.065 24.124 23.645 23.744 23.112 23.671C14.481 22.446 14.177 22.178 13.082 13.699C13.002 13.094 12.614 12.706 12.049 12.706C11.451 12.706 11.063 13.094 10.991 13.732C9.961 22.073 9.508 22.022 0.953 23.671C0.428 23.777 0.000 24.124 0.000 24.722C0.000 25.328 0.428 25.683 1.091 25.755C9.573 27.137 9.961 27.354 10.991 35.695C11.063 36.326 11.451 36.706 12.049 36.706ZM33.230 71.260C34.024 71.260 34.636 70.698 34.774 69.861C36.992 52.754 39.414 50.126 56.332 48.245C57.209 48.172 57.822 47.520 57.822 46.708C57.822 45.864 57.209 45.258 56.332 45.153C39.414 43.265 36.992 40.670 34.774 23.555C34.636 22.693 34.024 22.138 33.230 22.138C32.411 22.138 31.791 22.693 31.686 23.555C29.442 40.670 27.014 43.265 10.095 45.153C9.218 45.258 8.638 45.864 8.638 46.708C8.638 47.520 9.218 48.172 10.095 48.245C26.966 50.471 29.326 52.761 31.686 69.861C31.791 70.698 32.411 71.260 33.230 71.260Z"/></svg>';
export { parseTtml, parseQrc, parseLyrics, parseLrc } from './parsers.js';

function firstNonEmptyClientRect(element) {
  const rects = element.getClientRects();
  for (let i = 0; i < rects.length; i += 1) {
    if (rects[i].width > 0.01 && rects[i].height > 0.5) {
      return rects[i];
    }
  }
  const box = element.getBoundingClientRect();
  return box.height > 0.5 ? box : null;
}

function measureElementVisualRows(elements) {
  const rows = [];
  for (let i = 0; i < elements.length; i += 1) {
    const rect = firstNonEmptyClientRect(elements[i]);
    if (!rect) {
      if (rows.length > 0) {
        rows[rows.length - 1].indices.push(i);
      } else {
        rows.push({ center: 0, height: 0, indices: [i] });
      }
      continue;
    }
    const center = (rect.top + rect.bottom) / 2;
    const last = rows[rows.length - 1];
    if (!last || last.height === 0) {
      if (last && last.height === 0) {
        last.center = center;
        last.height = rect.height;
        last.indices.push(i);
      } else {
        rows.push({ center, height: rect.height, indices: [i] });
      }
      continue;
    }
    if (Math.abs(last.center - center) >= Math.min(last.height, rect.height) * 0.45) {
      rows.push({ center, height: rect.height, indices: [i] });
    } else {
      last.indices.push(i);
    }
  }
  return rows.map((row) => row.indices);
}

function tokenizeTextOffsets(text) {
  const tokens = [];
  const regex = /\S+/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const token = match[0];
    const base = match.index;
    if (CJK_SCRIPT_RE.test(token)) {
      let offset = 0;
      for (const char of Array.from(token)) {
        const len = char.length;
        tokens.push({ start: base + offset, end: base + offset + len });
        offset += len;
      }
    } else {
      tokens.push({ start: base, end: base + token.length });
    }
  }
  return tokens;
}

function measureTextNodeVisualRows(container, text) {
  const node = container?.firstChild;
  if (!node || node.nodeType !== 3 || !text) {
    return text ? [{ text: text.trim(), weight: text.replace(/\s+/g, '').length }] : [];
  }
  const tokens = tokenizeTextOffsets(text);
  if (!tokens.length) return [];
  const range = document.createRange();
  const rows = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    range.setStart(node, token.start);
    range.setEnd(node, token.end);
    const rects = range.getClientRects();
    let rect = null;
    for (let r = 0; r < rects.length; r += 1) {
      if (rects[r].width > 0.01 && rects[r].height > 0.5) {
        rect = rects[r];
        break;
      }
    }
    if (!rect) continue;
    const center = (rect.top + rect.bottom) / 2;
    const last = rows[rows.length - 1];
    if (!last || Math.abs(last.center - center) >= Math.min(last.height, rect.height) * 0.45) {
      rows.push({ center, height: rect.height, start: token.start, end: token.end });
    } else {
      last.end = token.end;
    }
  }
  range.detach?.();
  return rows.map((row) => {
    const slice = text.slice(row.start, row.end).trim();
    return { text: slice, weight: slice.replace(/\s+/g, '').length };
  }).filter((row) => row.text.length > 0);
}

function partitionItemsForRows(primaryRows, secondaryItems) {
  const rowCount = primaryRows.length;
  const buckets = Array.from({ length: rowCount }, () => []);
  if (!rowCount || !secondaryItems.length) {
    return buckets;
  }
  if (rowCount === 1) {
    buckets[0] = secondaryItems.slice();
    return buckets;
  }

  // 1) Exact chunk index alignment (e.g., per-chunk local/API romanization).
  const hasChunkMap = primaryRows.every((row) => Array.isArray(row.chunkIndices)) &&
    secondaryItems.every((item) => Number.isInteger(item.chunkIndex));
  if (hasChunkMap) {
    const rowByChunk = new Map();
    for (let r = 0; r < rowCount; r += 1) {
      for (const idx of primaryRows[r].chunkIndices) {
        rowByChunk.set(idx, r);
      }
    }
    for (const item of secondaryItems) {
      const r = rowByChunk.get(item.chunkIndex);
      buckets[r !== undefined ? r : rowCount - 1].push(item);
    }
    return buckets;
  }

  // 2) Timestamp overlap alignment (e.g., TTML transliteration with word timings).
  const primaryTimed = primaryRows.every(
    (row) => Number.isFinite(row.startTime) && Number.isFinite(row.endTime)
  );
  const distinctRowTimes = primaryTimed &&
    primaryRows.some((row, idx) =>
      idx > 0 && (row.startTime !== primaryRows[0].startTime || row.endTime !== primaryRows[0].endTime)
    );
  const secondaryTimed = secondaryItems.some((item) => Number.isFinite(item.time));
  if (distinctRowTimes && secondaryTimed) {
    let minRow = 0;
    for (const item of secondaryItems) {
      if (!Number.isFinite(item.time)) {
        buckets[minRow].push(item);
        continue;
      }
      const start = item.time;
      const end = Number.isFinite(item.end) && item.end > start ? item.end : start;
      const mid = (start + end) / 2;
      let bestRow = minRow;
      let bestOverlap = -1;
      let bestDist = Infinity;
      for (let r = minRow; r < rowCount; r += 1) {
        const row = primaryRows[r];
        const overlap = Math.min(end, row.endTime) - Math.max(start, row.startTime);
        const dist = mid < row.startTime
          ? row.startTime - mid
          : mid > row.endTime
            ? mid - row.endTime
            : 0;
        if (overlap > bestOverlap + 1e-6 || (Math.abs(overlap - bestOverlap) <= 1e-6 && dist < bestDist)) {
          bestOverlap = overlap;
          bestDist = dist;
          bestRow = r;
        }
      }
      minRow = bestRow;
      buckets[bestRow].push(item);
    }
    return buckets;
  }

  // 3) Proportional cumulative length alignment (untimed strings / LRC fallback).
  const primaryWeights = primaryRows.map((row) => Math.max(1, row.weight || 1));
  const totalPrimary = primaryWeights.reduce((sum, w) => sum + w, 0);
  const itemWeights = secondaryItems.map((item) => Math.max(1, (item.text || '').replace(/\s+/g, '').length));
  const totalSecondary = itemWeights.reduce((sum, w) => sum + w, 0);

  const cumSecondary = [];
  let runningSec = 0;
  for (let i = 0; i < itemWeights.length; i += 1) {
    runningSec += itemWeights[i];
    cumSecondary.push(runningSec / totalSecondary);
  }

  let cursor = 0;
  let runningPrimary = 0;
  for (let r = 0; r < rowCount; r += 1) {
    if (r === rowCount - 1) {
      while (cursor < secondaryItems.length) {
        buckets[r].push(secondaryItems[cursor]);
        cursor += 1;
      }
      break;
    }
    runningPrimary += primaryWeights[r];
    const targetFrac = runningPrimary / totalPrimary;
    const remainingRows = rowCount - 1 - r;
    const maxEnd = secondaryItems.length >= rowCount
      ? secondaryItems.length - remainingRows
      : secondaryItems.length;
    const minEnd = secondaryItems.length >= rowCount ? Math.min(cursor + 1, maxEnd) : cursor;

    let bestEnd = minEnd;
    let bestErr = Infinity;
    for (let end = minEnd; end <= maxEnd; end += 1) {
      const frac = end > 0 ? cumSecondary[end - 1] : 0;
      const err = Math.abs(frac - targetFrac);
      if (err < bestErr) {
        bestErr = err;
        bestEnd = end;
      }
    }
    for (let i = cursor; i < bestEnd; i += 1) {
      buckets[r].push(secondaryItems[i]);
    }
    cursor = bestEnd;
  }
  return buckets;
}

// Row and progress timing constants matching Apple Music (LyricsX.LyricsSpecs).
const lineDelay = 0.05;               // LyricsSpecs.lineDelay (+0xb8): 50 ms per visible line
const maxEndTimeOffset = 0.5;         // LyricsSpecs.maxEndTimeOffset (+0xc0): row-handoff end offset
const animationHeadstart = 0.1;       // LyricsSpecs.animationHeadstart (+0x220): 100 ms progress headstart
const fillAccelerationDuration = 0.25; // LyricsSpecs.lineFinishProgressAnimationDuration (+0x2e8)
const minInterludeGap = 7;            // instrumentalBreakVisualizationMinSeconds
const interludeTail = 0.5;            // dots clear half a second before the next line

function findInterludeGaps(lines) {
  const gaps = [];
  let maxEnd = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.isCredit) continue;
    if (index === 0 || maxEnd > 0) {
      if (line.time - maxEnd >= minInterludeGap) {
        gaps.push({
          before: index,
          start: maxEnd,
          // The next line starts focusing at line.time - 1, so clear the
          // dots then instead of leaving them under the incoming line.
          end: line.time - interludeTail
        });
      }
    }

    if (Number.isFinite(line.end) && line.end > line.time) {
      maxEnd = Math.max(maxEnd, line.end);
    }
  }

  return gaps;
}

function clamp01(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function easeOutExpo(value) {
  return value === 1 ? 1 : 1 - 2 ** (-10 * value);
}

function easeInOutBack(value) {
  const c1 = 1.70158;
  const c2 = c1 * 1.525;
  return value < 0.5
    ? ((2 * value) ** 2 * ((c2 + 1) * 2 * value - c2)) / 2
    : ((2 * value - 2) ** 2 * ((c2 + 1) * (value * 2 - 2) + c2) + 2) / 2;
}

function setStyleIfChanged(element, property, value) {
  if (element.style[property] !== value) {
    element.style[property] = value;
  }
}

function createInterludeElement() {
  const element = document.createElement('div');
  element.className = 'lyrics-interlude';
  element.setAttribute('aria-hidden', 'true');

  const group = document.createElement('div');
  group.className = 'lyrics-interlude-dots';
  const dots = [];
  for (let index = 0; index < 3; index += 1) {
    const dot = document.createElement('span');
    dot.className = 'lyrics-interlude-dot';
    group.append(dot);
    dots.push(dot);
  }
  element.append(group);

  return { element, group, dots };
}

// The last word's vocal end bounds the row handoff when a line has trailing
// silence. The highlight's final soft edge can finish on its own clock.
function lineFillDone(line, fallback) {
  let done = -Infinity;
  for (const word of line.words ?? []) {
    if (Number.isFinite(word.end)) {
      done = Math.max(done, word.end);
    }
  }
  return Number.isFinite(done) ? Math.max(done, line.time) : fallback;
}

function effectiveStartAt(lines, index, endOffset) {
  if (lines[index].isCredit) return lines[index].time;
  const line = lines[index];
  if (index <= 0) {
    return line.time;
  }
  const previous = lines[index - 1];
  if (!(Number.isFinite(previous.end) && previous.end > previous.time)) {
    return line.time;
  }
  const gap = line.time - previous.end;
  if (gap >= 1) {
    return line.time - 1;
  }
  if (gap > 0) {
    // Begin moving shortly before the outgoing vocal ends (maxEndTimeOffset = 0.5s).
    // Short lines get a smaller lead so they still have time in focus.
    const lead = Math.min(
      endOffset,
      (previous.end - previous.time) / 2
    );
    return Math.max(
      line.time - 1,
      Math.min(
        previous.end - lead,
        lineFillDone(previous, previous.end)
      )
    );
  }
  return line.time;
}

function effectiveStartsFor(lines, endOffset = maxEndTimeOffset) {
  return lines.map((_, index) => effectiveStartAt(lines, index, endOffset));
}

// Focus follows the row handoff, while karaoke fill has a separate clock.
// Overlapping vocals keep both rows selected until their own boundaries.
function focusEndsFor(lines, boundaryEnds, starts) {
  return lines.map((line, index) => {
    const next = lines[index + 1];
    const moveAt = starts[index + 1];
    if (next && Number.isFinite(moveAt) && moveAt < next.time) {
      return Math.min(boundaryEnds[index], moveAt);
    }
    return boundaryEnds[index];
  });
}

// The end of a line's selection window: an explicit `end` wins, otherwise the
  // next line's own start time bounds it. That is the raw timestamp, not the
// leaded effective start — a line change that begins early (the 1s scroll lead)
// must not truncate the outgoing line's fill. Never capped: the line must stay
// selected until its replacement arrives, or the gap would dim with nothing lit.
function boundaryEndsFor(lines) {
  return lines.map((line, index) => {
    if (Number.isFinite(line.end) && line.end > line.time) {
      return line.end;
    }
    const next = lines[index + 1];
    return next ? Math.max(next.time, line.time) : Infinity;
  });
}

// The moment a line stops being sung. An explicit `end` wins. An inferred end
// is bounded by the next line and by Specs.maxEndTimeOffset (0.5s): without
// word timings there is nothing to pace, so a line must not keep singing
// through a long gap. Word-timed lines keep the full boundary — their words
// already say when they stop.
function sungEndsFor(lines, boundaries) {
  return lines.map((line, index) => {
    const boundary = boundaries[index];
    if (Number.isFinite(line.end) && line.end > line.time) {
      return line.end;
    }
    if (line.words?.length) {
      return boundary;
    }
    return Math.min(boundary, line.time + maxEndTimeOffset);
  });
}

// Keep the newest line and its most recent still-sounding partner selected.
// Long overlapping end times must not accumulate an ever-growing set of
// bright, unblurred rows as playback advances through the next phrases.
function activeIndicesAt(starts, ends, position) {
  const last = activeIndexAt(starts, position);
  if (last < 0) {
    return [];
  }

  const indices = [last];
  for (let index = last - 1; index >= 0 && indices.length < 2; index -= 1) {
    // An intervening line may end before an older backing phrase or duet.
    // Its end cannot be used to stop looking for still-sounding earlier rows.
    if (ends[index] > position) {
      indices.unshift(index);
    }
  }
  return indices;
}

function activeIndexAt(starts, position) {
  let low = 0;
  let high = starts.length - 1;
  let active = -1;

  while (low <= high) {
    const middle = (low + high) >> 1;
    if (starts[middle] <= position) {
      active = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }

  return active;
}

function primaryLyricIndex(lines, indices, position) {
  let latestLead = indices[indices.length - 1] ?? -1;
  for (const index of indices) {
    const line = lines[index];
    if (!line || line.isBackground) {
      continue;
    }
    latestLead = index;
    let wordEnd = -Infinity;
    for (const word of line.words ?? []) {
      if (Number.isFinite(word.end)) {
        wordEnd = Math.max(wordEnd, word.end);
      }
    }
    // The paragraph/group end includes backing vocals. Only the lead's own
    // word timings (or original end) may hold the scroll on an earlier row.
    const leadEnd = Number.isFinite(wordEnd)
      ? wordEnd
      : line.leadEnd ?? line.end;
    if (!Number.isFinite(leadEnd) || position < leadEnd) {
      return index;
    }
  }
  return latestLead;
}

// Backing phrases attach directly to their lead row instead of taking a separate track slot.
// folds one `x-bg` paragraph into the preceding lyric and promotes any leading

// Apple Music line switch spring:
// Inter-line gap (current.startTime - prev.endTime) is mapped over [0.2s, 0.75s]:
//   t        = clamp01((gapSec - 0.2) / 0.55)
//   response = 0.48 + 0.27 * t          (0.48s -> 0.75s)
//   zeta     = 0.90 - 0.12 * t          (0.90  -> 0.78)
//   omega    = 2 * Math.PI / response
//   stiffness = omega * omega           (171.347 -> 70.1839)
//   damping   = 2 * zeta * omega        (23.5619 -> 13.069)
const snapGapMs = 200;
const longGapMs = 750;
const seekSpring = { stiffness: 100, damping: 18, mass: 1 };
const activeScaleSpring = { stiffness: 30, damping: 9, mass: 1 };
const inactiveScaleResponse = 0.55;
const inactiveScaleOmega = (2 * Math.PI) / inactiveScaleResponse;
const inactiveScaleSpring = {
  stiffness: inactiveScaleOmega * inactiveScaleOmega,
  damping: 2 * inactiveScaleOmega,
  mass: 1
};
// emergence on the next activation).
const backgroundInactiveScale = 0.9;
const backgroundVisibilityCutoff = 2 / 255;

function backgroundHiddenOffset(isBefore, bgHeight, parentHeight) {
  if (isBefore) {
    return bgHeight > 0 ? bgHeight * 0.55 : 44;
  }
  const basis = parentHeight > 0 ? parentHeight : bgHeight;
  return basis > 0 ? -basis * 0.5 : -44;
}

function backgroundAppearOffset(isBefore, bgHeight, parentHeight) {
  const leadHeight = parentHeight > 0 ? parentHeight : bgHeight;
  const backingHeight = bgHeight > 0 ? bgHeight : parentHeight;
  const distance = leadHeight * 0.5 + backingHeight * 0.5;
  if (distance <= 0) {
    return isBefore ? 44 : -44;
  }
  return isBefore ? distance : -distance;
}
// Bright and dim text have independent alpha springs. The 0.3-second
// critically damped response is reserved for an imminent line ending;
// ordinary alpha changes use the default spring, clamped when painted.
const opacitySpring = { stiffness: 100, damping: 10, mass: 1 };
const opacityResponse = 0.3;
const opacityOmega = 4.605170185988091 / opacityResponse;
const urgentOpacitySpring = {
  stiffness: opacityOmega * opacityOmega,
  damping: 2 * opacityOmega,
  mass: 1
};
// Pointer feedback has its own clock so it also settles while playback is paused.
const hoverSpring = { stiffness: 100, damping: 10, mass: 1 };
const pressSpring = { stiffness: 322, damping: 24, mass: 1 };
const releaseSpring = { stiffness: 300, damping: 50, mass: 2 };
// Music 1.7.2 (arm64e) LyricsSpecs player overrides: _selectedTextColor
// at 0x1010daba4 is unattenuated; _selectedUpcomingTextColor at 0x1010dac70
// uses 0.5; _deselectedTextColor at 0x1010dad44..0x1010dad7c uses 0.4.
// Its base/sidebar palette differs. Preserve our previous palette as an option.
const musicLineAlpha = { active: 1, inactive: 0.4, upcoming: 0.5 };
const enhancedLineAlpha = { active: 0.85, inactive: 0.175, upcoming: 0.3 };
const hoverOpacity = 0.35;
// Container hover brightens inactive text and clears distance blur in 30ms.
const hoverTransitionDuration = 0.03;
const blurDuration = 0.12;
const slowSpring = lineSpringParams(longGapMs);
const lineMoveSpring = slowSpring;
const maxFrameDelta = 1 / 30;
// Manual scroll tracks the wheel tightly (critically damped, no overshoot) and
// hands control back to the playing line after this much wheel silence.
const scrollSpring = { stiffness: 300, damping: 2 * Math.sqrt(300), mass: 1 };
const scrollReturnMs = 3000;

const urgentSettleThreshold = 0.8;
const urgentSettleOffset = 0.45;
const urgentSettleMin = 0.2;
const urgentSettleSlack = 0.05;
const settleLog1Percent = 4.605170185988091;

function compressSpringParams(params, timeLeft) {
  if (!Number.isFinite(timeLeft) || timeLeft >= urgentSettleThreshold) {
    return params;
  }
  const mass = params.mass;
  const omega = Math.sqrt(params.stiffness / mass);
  const zeta = Math.min(
    Math.max(params.damping / (2 * Math.sqrt(params.stiffness * mass)), 0.1),
    1
  );
  const settleTime = settleLog1Percent / (zeta * omega);
  if (settleTime - timeLeft < -urgentSettleSlack) {
    return params;
  }
  const duration = Math.max(0.01, Math.max(urgentSettleMin, timeLeft - urgentSettleOffset));
  const compressedOmega = settleLog1Percent / duration;
  const stiffness = mass * compressedOmega * compressedOmega;
  const damping = 2 * Math.sqrt(stiffness * mass);
  return { stiffness, damping, mass };
}

function lineEndTime(line, fallback) {
  if (!line) {
    return fallback;
  }
  if (Number.isFinite(line.end) && line.end > line.time) {
    return line.end;
  }
  if (line.words?.length) {
    return line.words[line.words.length - 1].end;
  }
  return fallback;
}

function lineSpringParams(intervalMs) {
  const gapMs = Number.isFinite(intervalMs) ? intervalMs : 0;
  const blend = clamp01((gapMs - snapGapMs) / (longGapMs - snapGapMs));
  const response = 0.48 + 0.27 * blend;
  const omega = (2 * Math.PI) / response;
  const stiffness = omega * omega;
  const damping = omega * (1.8 - 0.24 * blend);
  return { stiffness, damping, mass: 1 };
}

// The next row needs its full spring settling time, in addition to the fill
// sweep, before its vocal starts. The envelope uses a 0.1% settling threshold.
// Using only the spring response would start the fill preparation too late.
function lineSpringSettleTime(intervalMs) {
  const { stiffness, damping, mass } = lineSpringParams(intervalMs);
  const omega = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * mass * omega);
  return Math.log(1000 + 1000 * zeta / Math.sqrt(1 - zeta * zeta)) / (zeta * omega);
}

class SpringValue {
  constructor(value = 0, precision = 0.01) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
    this.precision = precision;
    this.mass = slowSpring.mass;
    this.stiffness = slowSpring.stiffness;
    this.damping = slowSpring.damping;
    this.queuedTarget = null;
    this.queuedDelay = 0;
    this.elapsed = 0;
    this.delta = 0;
    this.leftover = 0;
    this.underdamped = false;
    this.omega = 0;
    this.frequency = 0;
    this.decay = 0;
    this.resetSolver();
  }

  resetSolver() {
    const delta = this.target - this.value;
    const velocity = this.velocity;
    const ratio =
      this.damping / (2 * Math.sqrt(this.stiffness * this.mass));

    this.delta = delta;
    this.elapsed = 0;

    if (ratio >= 1) {
      this.underdamped = false;
      this.omega = -Math.sqrt(this.stiffness / this.mass);
      this.leftover = -this.omega * delta - velocity;
      return;
    }

    const frequency = Math.sqrt(
      4 * this.mass * this.stiffness - this.damping * this.damping
    );

    this.underdamped = true;
    this.frequency = frequency / (2 * this.mass);
    this.decay = -this.damping / (2 * this.mass);
    this.leftover =
      (this.damping * delta - 2 * this.mass * velocity) / frequency;
  }

  configure(stiffness, damping, mass = this.mass) {
    if (
      stiffness === this.stiffness &&
      damping === this.damping &&
      mass === this.mass
    ) {
      return;
    }

    this.stiffness = stiffness;
    this.damping = damping;
    this.mass = mass;
    this.resetSolver();
  }

  jump(value) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
    this.queuedTarget = null;
    this.queuedDelay = 0;
    this.resetSolver();
  }

  // Change coordinate origin without restarting motion or a pending stagger.
  shiftBy(delta) {
    this.value += delta;
    this.target += delta;
    if (this.queuedTarget !== null) {
      this.queuedTarget += delta;
    }
    this.resetSolver();
  }

  moveTo(value, delay = 0) {
    if (delay > 0) {
      this.queuedTarget = value;
      this.queuedDelay = delay;
      return;
    }

    this.queuedTarget = null;
    this.queuedDelay = 0;
    if (Math.abs(this.target - value) < 0.001) {
      return;
    }

    this.target = value;
    this.resetSolver();
  }

  // Re-aims a line without disturbing a stagger already in flight. A layout
  // reflow — a window resize, or the track changing height because an
  // interlude just collapsed — must not flatten a cascade into one
  // simultaneous jump, so a pending delay keeps counting down toward the
  // new target instead of being dropped.
  retarget(value) {
    if (this.queuedTarget !== null) {
      this.queuedTarget = value;
      return;
    }

    if (Math.abs(this.target - value) < 0.001) {
      return;
    }

    this.target = value;
    this.resetSolver();
  }

  advance(delta) {
    this.elapsed += delta;
    const time = this.elapsed;

    if (!this.underdamped) {
      const decay = Math.exp(this.omega * time);
      this.value =
        this.target - (this.delta + time * this.leftover) * decay;
      this.velocity =
        -decay * (this.leftover + this.omega *
          (this.delta + time * this.leftover));
      return;
    }

    const decay = Math.exp(this.decay * time);
    const angle = this.frequency * time;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    this.value =
      this.target -
      decay * (this.delta * cosine + this.leftover * sine);
    this.velocity =
      -decay * (
        (this.decay * this.delta + this.frequency * this.leftover) * cosine +
        (this.decay * this.leftover - this.frequency * this.delta) * sine
      );
  }

  update(delta) {
    if (this.queuedTarget === null && this.value === this.target && this.velocity === 0) {
      return;
    }
    let step = Math.min(Math.max(delta, 0), maxFrameDelta);
    if (step <= 0) {
      return;
    }

    if (this.queuedTarget !== null) {
      // Keep the old motion running while the stagger is still counting
      // down, then spend the remainder of this frame on the new target.
      // The native code does the same, so a delay that expires mid-frame
      // does not lose up to one frame of movement.
      const waiting = Math.min(step, this.queuedDelay);
      if (waiting > 0) {
        this.advance(waiting);
        this.queuedDelay -= waiting;
        step -= waiting;
      }

      if (this.queuedDelay <= 0) {
        const target = this.queuedTarget;
        this.queuedTarget = null;
        this.queuedDelay = 0;
        if (Math.abs(this.target - target) >= 0.001) {
          this.target = target;
          this.resetSolver();
        }
        if (step > 0) {
          this.advance(step);
        }
      }
    } else {
      this.advance(step);
    }

    if (
      this.queuedTarget === null &&
      Math.abs(this.target - this.value) < this.precision &&
      Math.abs(this.velocity) < this.precision
    ) {
      this.value = this.target;
      this.velocity = 0;
    }
  }
}

// Pointer springs stop once their small residual motion has entered the
// resting window. Keeping the row solver's much tighter text precision here
// would leave a long, barely visible tail after releasing a lyric.
class PointerSpring extends SpringValue {
  constructor(value = 0) {
    super(value, 0);
    this.configure(hoverSpring.stiffness, hoverSpring.damping, hoverSpring.mass);
  }

  update(delta) {
    super.update(delta);
    const drag = this.underdamped ? this.damping / this.mass : -2 * this.omega;
    const acceleration = (this.target - this.value) * this.stiffness / this.mass - drag * this.velocity;
    if (Math.abs(this.target - this.value) < 0.01 && this.velocity < 0.01 && acceleration < 0.01) {
      this.jump(this.target);
    }
  }
}

// Blur is a short tween with cubic-bezier(0.33, 0, 0.2, 0.1), independent of
// row movement. Retarget from the displayed radius so an interrupted change
// cannot jump or carry spring velocity into the next focus change.
class BlurValue {
  constructor(value = 0, duration = blurDuration) {
    this.duration = duration;
    this.jump(value);
  }

  jump(value) {
    this.value = value;
    this.from = value;
    this.target = value;
    this.elapsed = this.duration;
  }

  moveTo(value) {
    if (Math.abs(this.target - value) <= 0.01) return;
    this.from = this.value;
    this.target = value;
    this.elapsed = 0;
  }

  retarget(value) {
    this.moveTo(value);
  }

  update(delta) {
    if (this.value === this.target) return;
    this.elapsed += Math.min(Math.max(delta, 0), maxFrameDelta);
    if (this.elapsed >= this.duration) {
      this.value = this.target;
      return;
    }
    const progress = this.elapsed / this.duration;
    // Solve the curve's x coordinate before evaluating y. Treating the
    // elapsed fraction as the curve parameter changes the blur's timing.
    let low = 0;
    let high = 1;
    for (let iteration = 0; iteration < 24; iteration += 1) {
      const t = (low + high) / 2;
      const x = 3 * (1 - t) ** 2 * t * 0.33 + 3 * (1 - t) * t * t * 0.2 + t ** 3;
      if (x < progress) low = t;
      else high = t;
    }
    const t = (low + high) / 2;
    const eased = 3 * (1 - t) * t * t * 0.1 + t ** 3;
    this.value = this.from + (this.target - this.from) * eased;
  }
}

// The soft bright→dim edge is a constant fraction of the
// word's measured height (not a % of its width), so the fade band stays the
// same physical size across every word. JS writes a per-word `--fill` (band
// position in px, measured inside that word's own box); the mask gradient
// itself stays on timed rows during deactivation, while bright and dim alpha
// converge. Removing it at the class change would flash unsung words bright.
const wordFadeWidth = 0.4;

// Keep a separate mask coordinate system for each visual row. A wrapped word
// can contribute glyphs to several rows, so its bounding box alone cannot
// identify either the row widths or the glyph's position within a row.
function measureFillGeometry(lineElement, elements, plans = []) {
  const targets = [...elements];
  for (const plan of plans) {
    for (const char of plan?.chars ?? []) targets.push(char.motion);
  }
  const transforms = targets.map(element => element.style.transform);
  targets.forEach(element => { element.style.transform = ''; });
  try {
    const layoutWidth = Number.parseFloat(getComputedStyle(lineElement).width);
    const scale = layoutWidth > 0 ? lineElement.getBoundingClientRect().width / layoutWidth : 1;
    const widths = [], prefix = [], charLefts = [], charWidths = [];
    const runs = [], wordRuns = [], wordFragments = [], charRuns = [];
    let total = 0;
    let fadeWidth = 1;
    for (let i = 0; i < elements.length; i += 1) {
      const element = elements[i];
      const rtl = element.classList.contains('is-rtl');
      const rects = [...element.getClientRects()].filter(rect => rect.width > 0.01);
      if (!rects.length) rects.push(element.getBoundingClientRect());
      const fragments = [];
      let width = 0;
      prefix.push(total);
      for (const rect of rects) {
        const center = (rect.top + rect.bottom) / 2;
        let runIndex = runs.findIndex(run =>
          Math.abs(run.center - center) < Math.min(run.height, rect.height) * 0.45);
        if (runIndex < 0) {
          runIndex = runs.length;
          runs.push({ center, height: rect.height, start: total + width, total: 0 });
        }
        const run = runs[runIndex];
        const fragmentWidth = Math.max(0.01, rect.width / scale);
        fragments.push({ rect, start: width, runIndex, offset: run.total, width: fragmentWidth });
        run.total += fragmentWidth;
        width += fragmentWidth;
        fadeWidth = Math.max(fadeWidth, rect.height / scale * wordFadeWidth);
      }
      widths.push(width);
      total += width;
      wordRuns.push({ runIndex: fragments[0].runIndex, offset: fragments[0].offset });
      wordFragments.push(fragments.map(fragment => ({
        runIndex: fragment.runIndex,
        offset: fragment.offset,
        width: fragment.width
      })));
      const chars = plans[i]?.chars;
      if (!chars?.length) {
        charLefts.push(null);
        charWidths.push(null);
        charRuns.push(null);
        continue;
      }
      const lefts = [], glyphWidths = [], glyphRuns = [];
      for (const char of chars) {
        const rect = char.motion.getBoundingClientRect();
        const center = (rect.top + rect.bottom) / 2;
        const fragment = fragments.reduce((closest, candidate) =>
          Math.abs((candidate.rect.top + candidate.rect.bottom) / 2 - center) <
          Math.abs((closest.rect.top + closest.rect.bottom) / 2 - center) ? candidate : closest);
        const offset = (rtl ? fragment.rect.right - rect.right : rect.left - fragment.rect.left) / scale;
        lefts.push(fragment.start + offset);
        glyphWidths.push(Math.max(0.01, rect.width / scale));
        glyphRuns.push({ runIndex: fragment.runIndex, offset: fragment.offset + offset });
      }
      charLefts.push(lefts);
      charWidths.push(glyphWidths);
      charRuns.push(glyphRuns);
    }
    return { widths, prefix, total, fadeWidth, charLefts, charWidths, runs, wordRuns, wordFragments, charRuns };
  } finally {
    targets.forEach((element, index) => { element.style.transform = transforms[index]; });
  }
}

// Word lift: as a word starts it rises a few px along Apple Music's
// native spring — sampled from RVA 0x2f4efd as mass 1, stiffness 14, damping 7
// — then holds that lift for the rest of the line. Evaluate the analytical
// spring directly at the frame's exact timestamp instead of stepping through a
// 64-entry (32 FPS) lookup table, so a 2-second rise stays continuous at 60+ Hz.
const wordRisePeak = -3;
const backgroundWordRisePeak = -3;
const wordRiseDurationMs = 2000;
const wordRiseFrequency = Math.sqrt(14);

function springPosition(time, frequency, damping) {
  const omega = Math.sqrt(frequency * frequency - damping * damping);
  const decay = Math.exp(-damping * time);
  return decay * (
    Math.cos(omega * time) + (damping / omega) * Math.sin(omega * time)
  );
}

function wordRiseOffset(elapsedMs) {
  if (elapsedMs <= 0) {
    return 0;
  }
  if (elapsedMs >= wordRiseDurationMs) {
    return wordRisePeak;
  }
  const rise = 1 - springPosition(elapsedMs / 1000, wordRiseFrequency, 3.5);
  return wordRisePeak * rise;
}

// Character motion, ported from Apple Music. A word picks one of three modes
// from its text and its sung duration (`characterMotionMode`, mirroring the
// native draw gate at RVA 0x2f483c and 0x2f662f):
//
//   none      short word -> the whole word takes the 2s spring above
//   rise      CJK, 2+ glyphs -> every glyph springs up on its own clock
//   emphasis  latin, >=1s and <=7 glyphs -> glyphs stagger outward, lift and
//             flash a glow, which is the sustained-note flourish
//
// Emphasis is a unit-mass critically damped spring (native constructor RVA
// the same closed form Apple Music uses so no frame integration is
// needed.
// Apple Music LyricsX SpringAnimationParameters (0x10107300c) with
// dampingRatio = 1.0 (critically damped): 1 - (1 + ωt)e^{-ωt}, ω = 2π / response.
// Playback deglow (0x10109b698 -> 0x10109b8a8..0x10109b8c4) fires at t = duration
// on the syllable spring (mass = 1, stiffness = 14, damping = 7).
const charFrameCount = 60;

function springProgress(time, response) {
  if (time <= 0) {
    return 0;
  }
  const phase = (2 * Math.PI * time) / Math.max(0.001, response);
  return 1 - (1 + phase) * Math.exp(-phase);
}

function syllableSpringProgress(time) {
  if (time <= 0) {
    return 0;
  }
  if (time >= wordRiseDurationMs / 1000) {
    return 1;
  }
  return 1 - springPosition(time, wordRiseFrequency, 3.5);
}

const cjkPattern = /[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/;
// Matches LyricsBlossom's CJK range check (0x1001b7820): Han + Kana, excluding Hangul
// so space-delimited Korean syllables still group into whole words for emphasis.
const hanKanaPattern = /[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff]/;

// Right-to-left scripts: Hebrew through Arabic, plus the presentation forms a
// shaped run is drawn from. A lyric is laid out in the script it is written in
// rather than the app's language, so every line and word decides its own
// direction — a track can mix Arabic verses with an English hook.
const rtlScriptPattern = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const rtlLetterPattern = /[\u0590-\u08ff]/g;
const latinLetterPattern = /[A-Za-z\u00c0-\u024f]/g;
// Arabic proper, which is the script SF Arabic is drawn for. Hebrew shares the
// right-to-left layout but not this face.
const arabicScriptPattern =
  /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufefc]/;
const ZWJ = '\u200d';
const arabicTransparentPattern =
  /[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06dc\u06df-\u06e4\u06e7-\u06e8\u06ea-\u06ed\u08d3-\u08e1\u08e3-\u08ff\ufe00-\ufe0f]/;
const arabicJoinCausingPattern = /[\u0640\u200d]/;
const arabicRightJoiningPattern =
  /[\u0622-\u0625\u0627\u0629\u062f-\u0632\u0648\u0671-\u0673\u0675-\u0677\u0688-\u0699\u06c0\u06c3-\u06cb\u06cd\u06cf\u06d2-\u06d3\u06d5\u06ee-\u06ef]/;
const arabicDualJoiningPattern =
  /[\u0620\u0626\u0628\u062a-\u062e\u0633-\u063f\u0641-\u0647\u0649-\u064a\u066e-\u066f\u0678-\u0687\u069a-\u06bf\u06c1-\u06c2\u06cc\u06ce\u06d0-\u06d1\u06fa-\u06fc\u06ff]/;

function arabicJoiningType(char) {
  if (!char) return 'U';
  if (arabicJoinCausingPattern.test(char)) return 'C';
  if (arabicDualJoiningPattern.test(char)) return 'D';
  if (arabicRightJoiningPattern.test(char)) return 'R';
  return 'U';
}

function boundaryArabicJoiningType(text, fromEnd) {
  const chars = Array.from(text);
  if (fromEnd) {
    for (let i = chars.length - 1; i >= 0; i -= 1) {
      if (!arabicTransparentPattern.test(chars[i])) {
        return arabicJoiningType(chars[i]);
      }
    }
    return 'U';
  }
  for (let i = 0; i < chars.length; i += 1) {
    if (!arabicTransparentPattern.test(chars[i])) {
      return arabicJoiningType(chars[i]);
    }
  }
  return 'U';
}

function shouldJoinArabicBoundary(prev, next) {
  const prevType = boundaryArabicJoiningType(prev, true);
  if (prevType !== 'D' && prevType !== 'C') {
    return false;
  }
  const nextType = boundaryArabicJoiningType(next, false);
  return nextType === 'D' || nextType === 'R' || nextType === 'C';
}

// Separate inline-block syllable spans break HarfBuzz cursive shaping in Arabic.
// Wrap only genuinely joinable boundaries with ZWJ so each span keeps its own
// karaoke fill mask while rendering connected glyphs; right-joining-only letters,
// standalone hamza, whitespace, and explicit ZWNJ stay unjoined.
function shapeArabicSyllables(texts, hasGapAfter = null) {
  if (texts.length < 2) return texts;
  const result = texts.slice();
  for (let i = 0; i < texts.length - 1; i += 1) {
    if (hasGapAfter?.(i)) continue;
    const prev = texts[i];
    const next = texts[i + 1];
    if (!prev || !next || /\s$/.test(prev) || /^\s/.test(next)) continue;
    if (!shouldJoinArabicBoundary(prev, next)) continue;
    if (!prev.endsWith(ZWJ)) result[i] = `${result[i]}${ZWJ}`;
    if (!next.startsWith(ZWJ)) result[i + 1] = `${ZWJ}${result[i + 1]}`;
  }
  return result;
}

// The script carrying most of a line's letters decides its direction, so a
// line that opens with "I love you" and turns Arabic is not flipped around one
// word, and a line that quotes a single English word stays right-to-left.
function lyricDirection(text) {
  const value = typeof text === 'string' ? text : '';
  const rtl = value.match(rtlLetterPattern)?.length ?? 0;
  if (rtl === 0) {
    return 'ltr';
  }
  const latin = value.match(latinLetterPattern)?.length ?? 0;
  return rtl >= latin ? 'rtl' : 'ltr';
}

// CJK is animated glyph by glyph with its own spring, so it opts out of the
// emphasis chunks; those exist to bind Latin word fragments back together.
function characterMotionMode(text) {
  if (rtlScriptPattern.test(text)) {
    return 'none';
  }
  const count = Array.from(text.trim()).length;
  if (!count) {
    return 'none';
  }
  if (cjkPattern.test(text)) {
    return count > 1 ? 'rise' : 'none';
  }
  return 'none';
}

// Long words and CJK are allowed to break across rows, which forces them back
// to `display: inline`; everything else is an atomic box so it can carry a
// compositor transform.
function wordAllowsBreak(text) {
  // A cursive word must stay one text run: splitting Arabic or Hebrew into
  // glyph boxes would break its joining forms, so those wrap at spaces only.
  if (rtlScriptPattern.test(text)) {
    return false;
  }
  return text.trim().length >= 16 || cjkPattern.test(text);
}

// Port of chunkAndSplitLyricWords: fragments of the same word are one emphasis
// unit, whole words are not. TTML folds the gap between words into the next
// word's text ("papa", " razzi"), so a leading space is the word boundary —
// "pa" "pa" "razzi" reassemble into one unit, "papa" " razzi" stay two.
// Whitespace-only words and CJK break the run on their own.
function chunkLyricWords(words) {
  const chunks = [];
  let group = [];

  const flush = () => {
    if (group.length > 0) {
      chunks.push(group);
      group = [];
    }
  };

  for (const word of words) {
    const text = word.text ?? '';
    const blank = text.trim().length === 0;
    const cjk = hanKanaPattern.test(text);

    if (blank || cjk || /^\s/.test(text)) {
      flush();
    }
    if (blank || cjk) {
      chunks.push([word]);
      continue;
    }

    group.push(word);
    if (/\s$/.test(text)) {
      flush();
    }
  }
  flush();
  return chunks;
}

function mergeChunk(words) {
  let time = Infinity;
  let end = -Infinity;
  let text = '';
  for (const word of words) {
    time = Math.min(time, word.time);
    end = Math.max(end, word.end);
    text += word.text ?? '';
  }
  return { time, end, text };
}

// A unit is emphasised only when it is at least a second long and short enough
// to read as one accent. One rule for every script: duration >= 1s and a
// trimmed length of 2..7 characters.
function shouldEmphasize(word) {
  const text = (word.text ?? '').trim();
  const durationMs = (word.end - word.time) * 1000;
  if (text.length === 0 || text.length > 7 || durationMs < 1000) {
    return false;
  }
  return durationMs >= 1000 || text.length < 5;
}

export class LyricsView {
  constructor(element, onSeek = null, { onLineHold = null, onCreditClick = null } = {}) {
    this.element = element;
    this.track = element.querySelector('.lyrics-track');
    this.onSeek = typeof onSeek === 'function' ? onSeek : null;
    this.onLineHold = typeof onLineHold === 'function' ? onLineHold : null;
    this.onCreditClick = typeof onCreditClick === 'function' ? onCreditClick : null;
    this.hoverIndex = -1;
    this.hoverElement = document.createElement('div');
    this.hoverElement.className = 'lyrics-line-hover';
    this.hoverElement.setAttribute('aria-hidden', 'true');
    this.hoverElement.hidden = true;
    this.readability = new BlurValue(0, hoverTransitionDuration);
    this.interactionRaf = 0;
    this.lastInteractionTime = 0;
    this.pressedIndex = -1;
    this.pressedPointer = null;
    this.holdTimer = 0;
    this.holdStartX = 0;
    this.holdStartY = 0;
    this.cancelledClickIndex = -1;
    this.lines = [];
    this.hasWordTiming = false;
    this.lineElements = [];
    this.wordElements = [];
    this.wordMotions = [];
    this.backgroundWordElements = [];
    this.backgroundWordMotions = [];
    this.backgroundStates = [];
    this.lineStates = [];
    this.interludes = [];
    this.interludeStates = [];
    this.activeIndex = -1;
    this.activeIndices = [];
    this.activeKey = '';
    this.interludeIndex = -1;
    this.anchorIndex = -1;
    this.duration = 0;
    this.playing = false;
    this.lastPosition = null;
    this.lastMotionTime = 0;
    this.effectiveStarts = [];
    this.fillAccelerations = [];
    this.boundaryEnds = [];
    this.sungEnds = [];
    this.focusEnds = [];
    this.fillTails = new Map();
    this.fillGeos = new Map();
    this.backgroundFillGeos = new Map();
    this.pronunciationFillGeos = new Map();
    this.lineWordChunks = [];
    this.linePronunciationWords = [];
    this.pronunciationLineData = [];
    this.currentShowPronunciation = false;
    this.currentSwapPronunciation = false;
    this.lastPronLayoutWidth = 0;
    this.pronunciationResizePending = false;
    this.metricsGen = 0;
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.interactionEnabled = true;
    this.scrollOffset = 0;
    this.scrollTimer = 0;
    this.accelerateFill = true;
    this.fadeCompleted = false;
    this.lineFadeTransition = true;
    this.enhancedLineContrast = true;
    this.lineScale = false;
    this.completedIndices = new Set();
    this.completedFades = new Map();
    this.completedPosition = null;
    this.completedAnchor = -1;
    this.positionRaf = 0;

    element.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'touch') this.setReadability(true);
    });
    element.addEventListener('pointerleave', () => {
      this.setReadability(false);
      this.setLineHover(-1);
      this.releaseLinePress(true);
    });
    window.addEventListener('pointermove', event => {
      if (this.holdTimer && event.pointerId === this.pressedPointer) {
        if (Math.hypot(event.clientX - this.holdStartX, event.clientY - this.holdStartY) > 10) {
          clearTimeout(this.holdTimer);
          this.holdTimer = 0;
        }
      }
    });
    window.addEventListener('pointerup', event => this.releaseLinePress(false, event));
    window.addEventListener('pointercancel', event => this.releaseLinePress(true, event));
    window.addEventListener('blur', () => {
      this.setReadability(false);
      this.setLineHover(-1);
      this.releaseLinePress(true);
    });
    this.reduceMotion.addEventListener('change', () => this.stepInteractionMotion(performance.now()));

    element.addEventListener('wheel', (event) => this.onWheel(event), {
      passive: false
    });

    // Line spacing and font metrics change the track height. Observe the
    // track so a CSS/layout change immediately re-anchors the current line.
    this.schedulePositionTrack = () => {
      if (this.positionRaf) return;
      this.positionRaf = requestAnimationFrame(() => {
        this.positionRaf = 0;
        if (this.pronunciationResizePending) {
          this.pronunciationResizePending = false;
          this.maybeRelayoutWrappedPronunciation();
        }
        this.positionTrack();
      });
    };
    this.resizeObserver = new ResizeObserver(() => {
      this.metricsGen += 1;
      this.pronunciationResizePending = true;
      this.schedulePositionTrack();
    });
    this.resizeObserver.observe(this.track);
    window.addEventListener('resize', () => {
      this.metricsGen += 1;
      this.pronunciationResizePending = true;
      this.schedulePositionTrack();
    });
    this.clear();
  }

  setInteractionEnabled(enabled) {
    this.interactionEnabled = enabled;
    if (!enabled) {
      this.releaseLinePress(true, null, true);
      this.setReadability(false, true);
      this.setLineHover(-1, true);
      for (const state of this.lineStates) {
        state.press.jump(1);
        this.renderLinePosition(state);
      }
    }
  }

  setReadability(hovered, immediate = false) {
    this.readability.moveTo(hovered && this.interactionEnabled ? 1 : 0);
    if (immediate || this.reduceMotion.matches) this.readability.jump(this.readability.target);
    // Container hover clears every row together, including the gaps between
    // seek targets. Its short blur tween stays independent of text opacity.
    for (const state of this.lineStates) {
      state.hoverBlur.moveTo(this.readability.target);
      if (immediate || this.reduceMotion.matches) state.hoverBlur.jump(state.hoverBlur.target);
    }
    this.scheduleInteractionMotion();
  }

  canHoverLine(index) {
    const row = this.lineElements[index];
    return this.interactionEnabled && Boolean(row) &&
      !(this.fadeCompleted && row.classList.contains('is-completed') &&
        !this.element.classList.contains('is-scrolling'));
  }

  canSeekLine(index) {
    const line = this.lines[index];
    return this.canHoverLine(index) && this.onSeek && !line.isCredit && Number.isFinite(line.time);
  }

  setLineHover(index, immediate = false) {
    this.hoverIndex = this.canHoverLine(index) ? index : -1;
    for (let i = 0; i < this.lineStates.length; i += 1) {
      const state = this.lineStates[i];
      const hovered = i === this.hoverIndex;
      const showPlate = hovered && Boolean(this.canSeekLine(i));
      state.element.classList.toggle('is-hovered', hovered);
      state.hover.moveTo(showPlate ? 1 : 0);
      if (immediate || this.reduceMotion.matches) {
        state.hover.jump(state.hover.target);
      }
      state.hoverPlate.classList.toggle('is-visible', showPlate);
    }
    if (this.hoverIndex >= 0) {
      this.hoverElement = this.lineStates[this.hoverIndex].hoverPlate;
      this.measureLineHover();
    }
    this.scheduleInteractionMotion();
  }

  pressLine(index, event) {
    if (event.button !== 0 || event.isPrimary === false || !this.canSeekLine(index)) return;
    this.releaseLinePress(true);
    this.cancelledClickIndex = -1;
    this.pressedIndex = index;
    this.pressedPointer = event.pointerId;
    this.pressedPointerType = event.pointerType;
    this.holdStartX = event.clientX;
    this.holdStartY = event.clientY;
    if (this.onLineHold) {
      this.holdTimer = window.setTimeout(() => {
        this.holdTimer = 0;
        if (this.pressedIndex !== index) return;
        this.cancelledClickIndex = index;
        this.releaseLinePress(true);
        this.onLineHold(index, this.lines[index], this.lineElements[index]);
      }, 420);
    }
    this.setLineHover(index);
    const spring = this.lineStates[index].press;
    spring.configure(pressSpring.stiffness, pressSpring.damping, pressSpring.mass);
    spring.moveTo(0.95);
    if (this.reduceMotion.matches) spring.jump(1);
    this.scheduleInteractionMotion();
  }

  releaseLinePress(cancelled = false, event = null, immediate = false) {
    if (this.holdTimer && (!event || event.pointerId === this.pressedPointer)) {
      clearTimeout(this.holdTimer);
      this.holdTimer = 0;
    }
    if (this.pressedIndex < 0 || (event && event.pointerId !== this.pressedPointer)) return;
    const index = this.pressedIndex;
    this.pressedIndex = -1;
    this.pressedPointer = null;
    if (cancelled) this.cancelledClickIndex = index;
    const spring = this.lineStates[index]?.press;
    if (spring) {
      spring.configure(releaseSpring.stiffness, releaseSpring.damping, releaseSpring.mass);
      spring.moveTo(1);
      if (immediate || this.reduceMotion.matches) spring.jump(1);
    }
    if (this.pressedPointerType === 'touch') this.setLineHover(-1, immediate);
    this.scheduleInteractionMotion();
  }

  scheduleInteractionMotion() {
    if (this.interactionRaf) return;
    this.lastInteractionTime = performance.now();
    this.interactionRaf = requestAnimationFrame(now => this.stepInteractionMotion(now));
  }

  stepInteractionMotion(now) {
    cancelAnimationFrame(this.interactionRaf);
    this.interactionRaf = 0;
    const delta = Math.max(0, (now - this.lastInteractionTime) / 1000);
    this.lastInteractionTime = now;
    const springs = [this.readability];
    for (const state of this.lineStates) springs.push(state.hover, state.hoverBlur, state.press);
    let moving = false;
    for (const spring of springs) {
      if (this.reduceMotion.matches) spring.jump(spring === this.lineStates[this.pressedIndex]?.press ? 1 : spring.target);
      else spring.update(delta);
      moving ||= spring.value !== spring.target || Boolean(spring.velocity);
    }
    // Only pointer effects advance here. Playback, word fill and row stagger
    // keep their existing clock and cannot run twice in the same frame.
    for (const state of this.lineStates) this.renderLinePosition(state);
    if (moving) this.interactionRaf = requestAnimationFrame(time => this.stepInteractionMotion(time));
  }

  measureLineHover() {
    for (const state of this.lineStates) {
      const row = state.element;
      const plate = state.hoverPlate;
      // The highlight is a sibling of the text, so inactive opacity and blur
      // cannot dim or smear it. Copy layout dimensions without adding padding to
      // the lyric itself, which would otherwise change wrapping and scroll aims.
      const style = getComputedStyle(row);
      Object.assign(plate.style, {
        top: `${row.offsetTop}px`, left: `${row.offsetLeft}px`,
        width: `${row.offsetWidth}px`, height: `${row.offsetHeight}px`,
        fontSize: style.fontSize, transformOrigin: style.transformOrigin
      });
    }
  }

  renderLineHover(state) {
    const plate = state.hoverPlate;
    plate.hidden = state.hover.value <= 0.001 && state.hover.target === 0;
    const opacity = String(clamp01(state.hover.value));
    if (plate.style.opacity !== opacity) plate.style.opacity = opacity;
    if (plate.style.transform !== state.element.style.transform) {
      plate.style.transform = state.element.style.transform;
    }
  }

  clear() {
    this.releaseLinePress(true, null, true);
    this.setReadability(false, true);
    this.setLineHover(-1, true);
    cancelAnimationFrame(this.interactionRaf);
    this.interactionRaf = 0;
    this.cancelledClickIndex = -1;
    this.element.classList.remove('has-pronunciation', 'has-translation', 'swap-pronunciation');
    if (this.pronunciationShowTimer) {
      clearTimeout(this.pronunciationShowTimer);
      this.pronunciationShowTimer = 0;
    }
    if (this.pronunciationHideTimer) {
      clearTimeout(this.pronunciationHideTimer);
      this.pronunciationHideTimer = 0;
    }
    if (this.pronunciationTrackRaf) {
      cancelAnimationFrame(this.pronunciationTrackRaf);
      this.pronunciationTrackRaf = 0;
    }
    this.pronunciationChunks = [];
    this.lineWordChunks = [];
    this.linePronunciationWords = [];
    this.pronunciationLineData = [];
    this.currentShowPronunciation = false;
    this.currentSwapPronunciation = false;
    this.lastPronLayoutWidth = 0;
    this.pronunciationResizePending = false;
    this.pronunciationFillGeos?.clear();
    this.completedIndices.clear();
    this.completedFades.clear();
    this.completedPosition = null;
    this.completedAnchor = -1;
    clearTimeout(this.scrollTimer);
    this.scrollTimer = 0;
    this.scrollOffset = 0;
    this.element.classList.remove('is-scrolling');
    this.lines = [];
    this.hasWordTiming = false;
    this.lineElements = [];
    this.wordElements = [];
    this.wordMotions = [];
    this.backgroundWordElements = [];
    this.backgroundWordMotions = [];
    this.backgroundStates = [];
    this.lineStates = [];
    this.interludes = [];
    this.interludeStates = [];
    this.activeIndex = -1;
    this.activeIndices = [];
    this.activeKey = '';
    this.interludeIndex = -1;
    this.anchorIndex = -1;
    this.duration = 0;
    this.lastPosition = null;
    this.lastMotionTime = 0;
    this.effectiveStarts = [];
    this.fillAccelerations = [];
    this.boundaryEnds = [];
    this.sungEnds = [];
    this.focusEnds = [];
    this.fillTails.clear();
    this.fillGeos.clear();
    this.backgroundFillGeos.clear();
    this.track.replaceChildren(this.hoverElement);
    this.element.classList.remove('is-playing');
    this.element.classList.add('is-empty');
  }

  // Rebuild both clocks together so an accelerated fill hands focus to the
  // next row when its sweep finishes, without waiting for the original end.
  rebuildTimeline() {
    this.timelineReducedMotion = this.reduceMotion.matches;
    this.boundaryEnds = boundaryEndsFor(this.lines);
    this.sungEnds = sungEndsFor(this.lines, this.boundaryEnds);
    this.effectiveStarts = effectiveStartsFor(this.lines);
    this.fillAccelerations = this.lines.map((line, index) => {
      if (!this.accelerateFill || this.timelineReducedMotion || !line.words?.length) return null;
      const window = this.fillAccelerationWindowFor(index, line.words);
      if (!window || lineFillDone(line, 0) <= window.start ||
          window.end >= (this.lines[index + 1]?.time ?? Infinity)) return null;
      return window;
    });
    for (let index = 0; index < this.fillAccelerations.length; index += 1) {
      const window = this.fillAccelerations[index];
      if (window) this.effectiveStarts[index + 1] = window.end;
    }
    this.focusEnds = focusEndsFor(this.lines, this.boundaryEnds, this.effectiveStarts);
  }

  setAccelerateFill(enabled) {
    this.accelerateFill = Boolean(enabled);
    this.rebuildTimeline();
    this.completedPosition = null;
    this.update(this.lastPosition ?? 0, this.duration, this.playing);
  }

  setEnhancedLineContrast(enabled) {
    this.enhancedLineContrast = Boolean(enabled);
    // A palette change updates text without disturbing scrolling/interlude motion.
    for (let index = 0; index < this.lineStates.length; index += 1) {
      const state = this.lineStates[index];
      state.opacity.jump(this.targetOpacityForLine(index));
      state.wordOpacity.jump(this.targetWordOpacityForLine(index));
      state.opacityFrom = state.opacity.target;
      state.wordOpacityFrom = state.wordOpacity.target;
      this.renderLinePosition(state);
    }
  }

  setLineFadeTransition(enabled) {
    this.lineFadeTransition = Boolean(enabled);
    if (this.lineFadeTransition) return;
    // Switching off mid-fade settles both absolute alpha channels together.
    for (let index = 0; index < this.lineStates.length; index += 1) {
      const state = this.lineStates[index];
      state.opacity.jump(this.targetOpacityForLine(index));
      state.wordOpacity.jump(this.targetWordOpacityForLine(index));
      state.opacityFrom = state.opacity.target;
      state.wordOpacityFrom = state.wordOpacity.target;
      this.renderLinePosition(state);
    }
  }

  setFadeCompleted(enabled) {
    this.fadeCompleted = Boolean(enabled);
    this.element.classList.toggle('is-fade-completed', this.fadeCompleted);
    this.completedPosition = null;
    this.syncCompletedLines(this.lastPosition ?? 0);
  }

  targetScaleForLine(index) {
    if (!this.lineScale || this.reduceMotion.matches || this.lines[index]?.isCredit) {
      return 1;
    }
    const isActive = this.lineElements[index]?.classList.contains('is-active');
    if (this.lines[index]?.isBackground) {
      return isActive ? 0.7 : 0.63;
    }
    return isActive ? 1 : 0.98;
  }

  targetOpacityForLine(index) {
    const line = this.lines[index];
    const alpha = this.enhancedLineContrast ? enhancedLineAlpha : musicLineAlpha;
    const isActive = Boolean(this.lineElements[index]?.classList.contains('is-active'));
    if (this.element.classList.contains('is-scrolling')) {
      return isActive ? alpha.active : 0.5;
    }
    if (line?.isBackground) {
      return isActive ? 0.3 : 0.175;
    }
    if (line?.isCredit) {
      return isActive ? alpha.active : 0.55;
    }
    // Completed lines fade via --completed-opacity on .lyrics-line; holding
    // the active alpha avoids a simultaneous fast drop to inactive alpha.
    if (this.fadeCompleted && this.completedIndices.has(index)) {
      return alpha.active;
    }
    return isActive ? alpha.active : alpha.inactive;
  }

  targetWordOpacityForLine(index) {
    const opacity = this.targetOpacityForLine(index);
    return this.lines[index]?.words?.length &&
      this.lineElements[index]?.classList.contains('is-active')
      ? Math.min(opacity, (this.enhancedLineContrast ? enhancedLineAlpha : musicLineAlpha).upcoming)
      : opacity;
  }

  targetBlurForLine(index) {
    if (this.element.classList.contains('is-scrolling')) {
      return 0;
    }
    return this.targetBlurs?.[index] ?? 0;
  }

  dynamicLineSpring(activeIndex = this.anchorIndex, interludeIndex = this.interludeIndex, seek = false) {
    if (seek || interludeIndex >= 0 || !this.hasWordTiming) {
      return seekSpring;
    }
    const current = this.lines[activeIndex];
    const previous = this.lines[activeIndex - 1];
    const prevEnd = previous
      ? (lineEndTime(previous, this.sungEnds[activeIndex - 1]) ?? previous.time)
      : null;
    const interval = current && Number.isFinite(prevEnd)
      ? (current.time - prevEnd) * 1000
      : 0;
    return lineSpringParams(interval);
  }

  syncLineScales(instant = false) {
    const params = this.dynamicLineSpring();
    for (let index = 0; index < this.lineStates.length; index += 1) {
      const state = this.lineStates[index];
      const target = this.targetScaleForLine(index);
      if (instant) {
        state.scale.configure(params.stiffness, params.damping, params.mass);
        state.scale.jump(target);
        continue;
      }
      const pendingTarget = state.scale.queuedTarget ?? state.scale.target;
      if (Math.abs(pendingTarget - target) <= 0.01) {
        continue;
      }
      const scaleParams = this.lines[index]?.isBackground
        ? (this.lineElements[index]?.classList.contains('is-active')
            ? activeScaleSpring
            : inactiveScaleSpring)
        : params;
      state.scale.configure(scaleParams.stiffness, scaleParams.damping, scaleParams.mass);
      state.scale.moveTo(target);
    }
  }

  setLineScale(enabled) {
    this.lineScale = Boolean(enabled);
    this.element.classList.toggle('is-line-scale', this.lineScale);
    this.syncLineScales(this.reduceMotion.matches);
    this.stepMotion(performance.now(), true);
  }

  syncCompletedLines(position, animate = true) {
    if (!this.fadeCompleted && this.completedIndices.size === 0) return;
    if (position === this.completedPosition && this.anchorIndex === this.completedAnchor) return;
    this.completedPosition = position;
    this.completedAnchor = this.anchorIndex;
    for (let index = 0; index < this.lines.length; index += 1) {
      // Keep overlapping vocals and backing tails visible until their audio
      // ends. Credits and the current scroll anchor are never hidden.
      const finishAt = Math.max(this.sungEnds[index], this.fillTails.get(index) ?? 0);
      const completed = this.fadeCompleted && !this.lines[index].isCredit &&
        index < this.anchorIndex && position >= finishAt;
      if (completed === this.completedIndices.has(index)) continue;
      const element = this.lineElements[index];
      if (completed) {
        const from = animate ? Number(getComputedStyle(element).opacity) : 0;
        element.style.setProperty('--completed-opacity', String(from));
        if (from > 0) {
          this.completedFades.set(index, { from, opacity: from, startY: null, targetY: null, progress: 0 });
          this.bindCompletedFade(index);
        }
      } else {
        this.completedFades.delete(index);
        element.style.removeProperty('--completed-opacity');
      }
      element.classList.toggle('is-completed', completed);
      if (completed) {
        this.completedIndices.add(index);
        element.classList.remove('is-hovered');
        if (index === this.hoverIndex) this.setLineHover(-1, true);
      } else {
        this.completedIndices.delete(index);
      }
    }
  }

  bindCompletedFade(index) {
    const fade = this.completedFades.get(index);
    if (!fade) return;
    const spring = this.lineStates[index].y;
    const target = spring.queuedTarget ?? spring.target;
    if (fade.targetY === target) return;
    // Re-layout and retargeting preserve the opacity already on screen, then
    // map the remaining fade onto this row's remaining spring displacement.
    fade.from = fade.opacity;
    fade.startY = spring.value;
    fade.targetY = target;
    fade.progress = 0;
  }

  stepCompletedFades() {
    for (const [index, fade] of this.completedFades) {
      const spring = this.lineStates[index].y;
      const distance = fade.targetY - fade.startY;
      const progress = Math.abs(distance) < 0.001 ? 1
        : clamp01((spring.value - fade.startY) / distance);
      // A spring's overshoot must not bring a vanished line back on rebound.
      fade.progress = Math.max(fade.progress, progress);
      fade.opacity = fade.from * (1 - fade.progress);
      this.lineElements[index].style.setProperty('--completed-opacity', fade.opacity.toFixed(4));
      if (fade.progress === 1) this.completedFades.delete(index);
    }
  }

  // Text metrics changed (font family, weight or size). Fill geometry is keyed
  // on a line's box width, and a font swap keeps that width while changing
  // every word in it, so the cache has to be dropped explicitly. The next
  // frame measures again; the tracked row height re-anchors via the observer.
  refreshMetrics() {
    this.metricsGen += 1;
    this.fillGeos.clear();
    this.backgroundFillGeos.clear();
    this.pronunciationFillGeos?.clear();
    for (const row of this.wordElements) {
      for (const element of row) element.__fill = undefined;
    }
    for (const row of this.backgroundWordElements) {
      for (const element of row) element.__fill = undefined;
    }
    for (const row of this.linePronunciationWords ?? []) {
      for (const item of row) item.element.__fill = undefined;
    }
    for (const row of [...this.wordMotions, ...this.backgroundWordMotions]) {
      for (const plan of row) {
        for (const char of plan?.chars ?? []) char.lastFill = Number.NaN;
      }
    }
    if (this.currentShowPronunciation) {
      this.relayoutWrappedPronunciation({ animate: false });
    }
    this.positionTrack();
  }

  interludeAt(position) {
    for (let index = 0; index < this.interludes.length; index += 1) {
      const interlude = this.interludes[index];
      if (position >= interlude.start && position < interlude.end) {
        return index;
      }
    }
    return -1;
  }

  hideInterlude(interlude, position) {
    interlude.active = false;
    interlude.anchor = null;
    interlude.lastPosition = position;
    setStyleIfChanged(interlude.group, 'opacity', '0');
    setStyleIfChanged(interlude.group, 'transform', 'scale(0)');
    for (const dot of interlude.dots) {
      setStyleIfChanged(dot, 'opacity', '0');
    }
  }

  shiftLinesFrom(index, delta) {
    for (
      let lineIndex = index;
      lineIndex < this.lineStates.length;
      lineIndex += 1
    ) {
      const y = this.lineStates[lineIndex].y;
      y.shiftBy(delta);
    }
  }

  setInterludeActive(index, active) {
    if (index < 0 || index >= this.interludes.length) {
      return;
    }

    const interlude = this.interludes[index];
    const element = interlude.element;
    const wasActive = element.classList.contains('is-active');
    if (wasActive === active) {
      return;
    }

    // Adding/removing the dots row also adds/removes a flex gap. Compensate
    // the full layout change so the existing springs move following lines
    // smoothly instead of letting that gap jump them by one row spacing.
    const nextLine = this.lineElements[interlude.before];
    const previousTop = nextLine?.offsetTop ?? 0;
    element.classList.toggle('is-active', active);
    if (nextLine) {
      this.shiftLinesFrom(interlude.before, previousTop - nextLine.offsetTop);
    }
  }

  updateInterludeDots(position) {
    for (let index = 0; index < this.interludes.length; index += 1) {
      const interlude = this.interludes[index];
      if (
        index !== this.interludeIndex ||
        position < interlude.start ||
        position >= interlude.end
      ) {
        this.hideInterlude(interlude, position);
        continue;
      }

      const wasActive = interlude.active === true;
      const lastPosition = interlude.lastPosition;
      interlude.active = true;

      const seek =
        lastPosition !== undefined &&
        Math.abs(position - lastPosition) > 0.6;
      if (!wasActive || interlude.anchor === null || seek) {
        interlude.anchor = position;
      }
      interlude.lastPosition = position;

      const anchor = interlude.anchor;
      const duration = interlude.end - anchor;
      const elapsed = position - anchor;
      if (elapsed > duration) {
        this.hideInterlude(interlude, position);
        continue;
      }

      const breatheDuration =
        duration / Math.max(1, Math.ceil(duration / 4.5));
      let scale =
        Math.sin(1.5 * Math.PI - (elapsed / breatheDuration) * 2 * Math.PI) /
          20 +
        1;
      let opacity = 1;

      if (elapsed < 2) {
        scale *= easeOutExpo(elapsed / 2);
      }
      if (elapsed < 0.5) {
        opacity = 0;
      } else if (elapsed < 1) {
        opacity *= (elapsed - 0.5) / 0.5;
      }

      const remaining = duration - elapsed;
      if (remaining < 0.75) {
        scale *= 1 - easeInOutBack((0.75 - remaining) / 0.75 / 2);
      }
      if (remaining < 0.375) {
        opacity *= clamp01(remaining / 0.375);
      }

      const dotsDuration = Math.max(0, duration - 0.75);
      scale = Math.max(0, scale) * 0.95;
      setStyleIfChanged(
        interlude.group,
        'transform',
        `scale(${scale.toFixed(4)})`
      );
      setStyleIfChanged(
        interlude.group,
        'opacity',
        opacity.toFixed(3)
      );

      for (let dotIndex = 0; dotIndex < interlude.dots.length; dotIndex += 1) {
        const fraction = dotsDuration > 0
          ? ((elapsed - (dotsDuration / 3) * dotIndex) * 3) /
            dotsDuration *
            0.75
          : 0.25;
        const dotOpacity = dotsDuration > 0
          ? Math.min(1, Math.max(0.25, fraction))
          : 0.25;
        setStyleIfChanged(
          interlude.dots[dotIndex],
          'opacity',
          clamp01(opacity * dotOpacity).toFixed(3)
        );
      }
    }
  }

  // Builds one karaoke word and its motion plan. Words taking character motion
  // (or needing to break across rows) get each glyph wrapped in a
  // `.lyrics-char-motion` box with whitespace left as a bare text node — the
  // same markup Apple Music uses, which is what keeps the text metrics and the
  // wrapping identical to plain text. Everything else stays a single text node.
  //
  // `chunk` is the emphasis unit this word belongs to. When the unit is
  // emphasised every word in it shares one set of animation parameters and one
  // continuous character stagger, so the phrase moves as a single gesture.
  createWord(word, chunk = null) {
    const element = document.createElement('span');
    element.className = 'lyrics-word';
    const text = word.text ?? '';
    // The karaoke band is measured from the word's own start, which is its
    // right edge for an RTL word — even when that word sits inside an English
    // line — so the mask has to sweep from that side.
    if (rtlScriptPattern.test(text)) {
      element.classList.add('is-rtl');
    }
    const durationMs = Math.max(0, (word.end - word.time) * 1000);
    const mode = chunk?.simpleMotion ? 'none' : characterMotionMode(text);
    const cjk = mode === 'rise';
    const emphasize = Boolean(chunk?.emphasize);
    const allowBreak = wordAllowsBreak(text);
    const plan = {
      element,
      mode,
      start: word.time,
      chars: null,
      targets: [element],
      params: null,
      last: Number.NaN
    };

    if (!emphasize && mode === 'none' && !allowBreak) {
      element.textContent = chunk?.displayText ?? text;
      return plan;
    }

    if (allowBreak) {
      element.classList.add('allow-break');
    }
    element.classList.add('has-chars');

    const count = Array.from(text).filter((char) => !/\s/.test(char)).length;
    const duration = durationMs / 1000;
    let delayBase = 0;
    let delayStep = 0;

    if (emphasize && chunk?.params) {
      // One cascade for the whole unit: every character is offset from the
      // unit's own start, de + du / 2.5 / anchorCharCount * i.
      plan.params = chunk.params;
      delayBase = (chunk.start - word.time) * 1000;
      delayStep = chunk.staggerMs;
    } else if (mode !== 'none' && count > 0) {
      // A lone CJK word keeps its own spring and its own stagger.
      const staggerMs = (durationMs / count) * (cjk ? 0.4 : 0.35);
      delayStep = cjk
        ? Math.min(staggerMs, 50, 200 / count)
        : Math.min(staggerMs, 350);
      delayBase = delayStep;
      const hold = (2 * duration) / count;
      const response = Math.min(3, duration);
      const spanDuration = Math.max(hold + response * 2, cjk ? 3 : 0);
      if (spanDuration > 0) {
        plan.params = {
          cjk,
          emphasis: 0,
          glow: 0,
          spanDuration,
          hold,
          response,
          response2: Math.max(1.25 * response, 0.001)
        };
      }
    }
    plan.chars = [];

    const charOffset = chunk?.charOffset ?? 0;
    const charTotal = chunk?.charTotal || count;
    let index = 0;
    for (const char of Array.from(text)) {
      if (/\s/.test(char)) {
        element.append(document.createTextNode(char));
        continue;
      }
      const motion = document.createElement('span');
      motion.className = 'lyrics-char-motion';
      const glyph = document.createElement('span');
      glyph.className = 'lyrics-char';
      glyph.textContent = char;
      motion.append(glyph);
      const charIndex = charOffset + index;
      let glowElement = null;
      if (plan.params && plan.params.glow > 0) {
        glowElement = document.createElement('span');
        glowElement.className = 'lyrics-char-glow';
        glowElement.setAttribute('aria-hidden', 'true');
        // The glyph is drawn by `::before { content: attr(data-glyph) }`, so the
        // glow never adds a second copy of the text to the DOM: `textContent`
        // and text selection stay exactly the lyric.
        glowElement.dataset.glyph = char;
        motion.append(glowElement);
      }
      element.append(motion);
      plan.chars.push({
        motion,
        glyph,
        glow: glowElement,
        offset: (charIndex - (charTotal - 1) / 2) * 0.5,
        // Apple Music Word emphasis (0x101098e68 + 0x1010990b0) increments the
        // glyph index before multiplying by perGlyphDelay, so glyph i starts at
        // (i + 1) * perGlyphDelay.
        delayMs: plan.params
          ? delayBase + (emphasize ? charIndex + 1 : charIndex) * delayStep
          : 0,
        lastTransform: '',
        lastOpacity: Number.NaN
      });
      index += 1;
    }

    // Breaking words stay `display: inline` so the row can wrap, which means
    // the whole-word spring has to be applied per glyph box instead.
    if (allowBreak && mode === 'none') {
      plan.targets = plan.chars.map((char) => char.motion);
    }
    return plan;
  }

  // One emphasis unit: adjacent words that share a single character cascade.
  // Bind timed syllables into a single wrapping unit without merging their clocks.
  buildChunk(words, { simpleMotion = false } = {}) {
    const merged = mergeChunk(words);
    const cjk = cjkPattern.test(merged.text);
    let charTotal = 0;
    for (const word of words) {
      charTotal += Array.from(word.text ?? '')
        .filter((char) => !/\s/.test(char)).length;
    }
    // Judge the reassembled word, never its fragments: "super" + "powers" is
    // ten characters, so it must not emphasise just because each half fits.
    // The character flourish is a Latin gesture anyway: splitting a cursive
    // word into glyph boxes would break its joins and reverse its letters.
    const emphasize = !simpleMotion && !rtlScriptPattern.test(merged.text) &&
      shouldEmphasize(merged);

    let params = null;
    let staggerMs = 0;

    if (emphasize) {
      const anchor = Math.max(1, charTotal);
      const duration = Math.max(0, merged.end - merged.time);
      // Apple Music LyricsX Word emphasis (0x101098ce0..0x101098dc8,
      // 0x1010cd198..0x1010cdf3c, 0x10109b698..0x10109ba70):
      //   factor        = min(2.0, max(1.0, duration)) - 1.0
      //   perGlyphDelay = min(0.4, (duration / glyphCount) * 0.4)
      //   response      = min(3.0, duration), dampingRatio = 1.0
      //   hold          = (2.0 * duration) / glyphCount
      //   deglow delay  = duration (on mass=1, stiffness=14, damping=7 spring)
      const response = Math.min(3, Math.max(0.001, duration));
      const perCharDelay = Math.min(0.4, (0.4 * duration) / anchor);
      const hold = (2 * duration) / anchor;
      const ramp = Math.min(2, Math.max(1, duration)) - 1;
      params = {
        cjk,
        emphasis: 1,
        start: merged.time,
        scaleDelta: 0.14 * ramp,
        liftExtra: 1.5 * ramp,
        glow: 0.4 * ramp,
        glowOff: duration,
        spanDuration: Math.max(hold + response * 2, cjk ? 2.5 : 0),
        hold,
        response,
        response2: response
      };
      staggerMs = perCharDelay * 1000;
    }

    const wrapper = document.createElement('span');
    wrapper.className = 'lyrics-emphasis';
    wrapper.dataset.start = String(merged.time);
    wrapper.dataset.end = String(merged.end);
    if (!wordAllowsBreak(merged.text)) {
      wrapper.classList.add('is-unbreakable');
    }
    if (!simpleMotion) {
      wrapper.dataset.wordText = (merged.text ?? '').trim();
    }
    const row = simpleMotion ? wrapper : document.createElement('span');
    if (!simpleMotion) {
      row.className = 'lyrics-emphasis-row';
      wrapper.append(row);
    }
    const plans = [];
    const displayTexts = words.length > 1 && arabicScriptPattern.test(merged.text)
      ? shapeArabicSyllables(words.map((word) => word.text ?? ''))
      : null;
    let charOffset = 0;
    for (let wordIndex = 0; wordIndex < words.length; wordIndex += 1) {
      const word = words[wordIndex];
      const plan = this.createWord(word, {
        simpleMotion,
        emphasize,
        params,
        staggerMs,
        charOffset,
        charTotal,
        start: merged.time,
        displayText: displayTexts ? displayTexts[wordIndex] : null
      });
      row.append(plan.element);
      plans.push(plan);
      charOffset += Array.from(word.text ?? '')
        .filter((char) => !/\s/.test(char)).length;
    }
    if (!simpleMotion) {
      const wordPron = document.createElement('span');
      wordPron.className = 'lyrics-word-pronunciation';
      wordPron.dataset.start = String(merged.time);
      wordPron.dataset.end = String(merged.end);
      wrapper.append(wordPron);
    }

    return { wrapper, plans };
  }

  setLyrics(lines, position = 0, duration = 0, playing = this.playing, _internalSwap = false) {
    this.clear();
    const normalizedInput = Array.isArray(lines) ? lines.map((line) => {
      if (!line || !Array.isArray(line.words) || line.words.length === 0) {
        return line;
      }
      const needsSpaces =
        line.words.length > 1 &&
        typeof line.text === 'string' &&
        line.words.every((w) => typeof w?.text === 'string' && !/\s/.test(w.text)) &&
        line.text.trim() === line.words.map((w) => w.text).join(' ');
      const needsStart = line.words.some(
        (w) => !Number.isFinite(w?.time) && Number.isFinite(w?.start)
      );
      const words = needsSpaces || needsStart
        ? line.words.map((word, idx) => ({
            ...word,
            time: Number.isFinite(word.time) ? word.time : word.start,
            text: needsSpaces && idx < line.words.length - 1 ? `${word.text} ` : word.text
          }))
        : line.words;
      const time = Number.isFinite(line.time) ? line.time : words[0]?.time ?? 0;
      const end = Number.isFinite(line.end)
        ? line.end
        : words[words.length - 1]?.end ?? time;
      return words !== line.words || time !== line.time || end !== line.end
        ? { ...line, time, end, words }
        : line;
    }) : [];
    if (lines?.credits) normalizedInput.credits = lines.credits;
    this.lines = groupBackgroundLines(normalizedInput);
    if (lines?.ttmlMeta) this.lines.ttmlMeta = lines.ttmlMeta;
    if (!_internalSwap) {
      const snapshot = this.lines.slice();
      if (lines?.credits) snapshot.credits = lines.credits;
      if (lines?.ttmlMeta) snapshot.ttmlMeta = lines.ttmlMeta;
      this.originalLines = snapshot;
      this.isDataSwapped = false;
    }
    this.hasWordTiming = this.lines.some(line => !line.isCredit && line.words?.length > 0);
    if (this.lines.length && lines.credits) {
      const time = Math.max(...this.lines.map(line =>
        Number.isFinite(line.end) ? line.end : line.time + 5
      )) + 0.001;
      for (const [label, names, creditUrl] of [
        ['Written by:', lines.credits.writers, ''],
        ['Lyrics from:', lines.credits.providers, lines.credits.providerUrl || ''],
        ['Synced by:', lines.credits.syncers, lines.credits.syncerUrl || ''],
        ['Uploaded by:', lines.credits.uploaders, lines.credits.uploaderUrl || '']
      ]) {
        if (names?.length) this.lines.push({
          time, text: names.join(', '), creditLabel: label, isCredit: true, creditUrl
        });
      }
    }
    this.duration = duration;
    this.playing = Boolean(playing);
    this.element.classList.toggle('is-playing', this.playing);
    if (this.lines.length === 0) {
      return;
    }

    const gaps = findInterludeGaps(this.lines);
    const gapByBefore = new Map();
    for (const gap of gaps) {
      gapByBefore.set(gap.before, gap);
    }

    const fragment = document.createDocumentFragment();
    this.wordMotions = [];
    for (let index = 0; index < this.lines.length; index += 1) {
      const gap = gapByBefore.get(index);
      if (gap) {
        const interlude = createInterludeElement();
        fragment.append(interlude.element);
        this.interludes.push({
          ...gap,
          ...interlude,
          active: false,
          anchor: null,
          lastPosition: undefined
        });
      }
      const line = this.lines[index];
      const motions = [];
      const element = document.createElement('p');
      element.className = 'lyrics-line is-far';
      // The row follows its own script, not the app's language: Arabic and
      // Hebrew lines read from the right, and an Arabic line takes SF Arabic
      // for its Arabic runs. Credits are labels, not sung text, so they keep
      // the app's direction.
      if (!line.isCredit) {
        const script = [line.text, line.backgroundText]
          .filter(Boolean)
          .join(' ');
        if (lyricDirection(script) === 'rtl') {
          element.dir = 'rtl';
        }
        if (arabicScriptPattern.test(script)) {
          element.classList.add('is-arabic');
        }
      }
      const main = document.createElement('span');
      main.className = 'lyrics-main-text';
      element.append(main);
      if (line.isBackground) {
        element.classList.add('is-background');
      }
      element.addEventListener('click', event => {
        if (this.cancelledClickIndex === index && event.detail !== 0) {
          this.cancelledClickIndex = -1;
          return;
        }
        if (line.isCredit && line.creditUrl && this.onCreditClick) {
          this.onCreditClick(line.creditUrl);
          return;
        }
        if (this.canSeekLine(index)) {
          this.endManualScroll();
          this.onSeek(line.time);
        }
      });
      element.addEventListener('pointerenter', event => {
        if (event.pointerType === 'touch') return;
        this.setReadability(true);
        this.setLineHover(index);
      });
      element.addEventListener('pointerleave', () => {
        if (this.hoverIndex === index) this.setLineHover(-1);
        if (this.pressedIndex === index) this.releaseLinePress(true);
      });
      element.addEventListener('pointerdown', event => this.pressLine(index, event));
      element.addEventListener('pointercancel', event => {
        this.releaseLinePress(true, event);
        if (this.hoverIndex === index) this.setLineHover(-1);
      });
      if (line.isCredit) {
        element.classList.add('is-credit');
        if (line.creditUrl) {
          element.style.cursor = 'pointer';
          element.tabIndex = 0;
          element.setAttribute('role', 'link');
          element.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              this.onCreditClick?.(line.creditUrl);
            }
          });
        }
        const label = document.createElement('strong');
        label.textContent = line.creditLabel;
        main.append(label, document.createTextNode(` ${line.text}`));
      } else if (line.words?.length) {
        element.classList.add('has-words');
        const chunks = chunkLyricWords(line.words);
        for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex += 1) {
          const built = this.buildChunk(chunks[chunkIndex]);
          main.append(built.wrapper);
          motions.push(...built.plans);
        }
      } else if (line.isBackground && line.backgroundWords?.length) {
        for (const chunk of chunkLyricWords(line.backgroundWords)) {
          const built = this.buildChunk(chunk, { simpleMotion: true });
          main.append(built.wrapper);
          for (const plan of built.plans) plan.element.classList.add('lyrics-background-word');
          motions.push(...built.plans);
        }
      } else {
        main.textContent = line.text;
      }
      const backgroundWordElements = [];
      const backgroundMotions = [];
      if (!line.isBackground &&
          (line.backgroundText || line.backgroundWords?.length)) {
        const backgroundSlot = document.createElement('span');
        backgroundSlot.className = 'lyrics-background-slot';
        const background = document.createElement('span');
        background.className = 'lyrics-background-text';
        const backgroundInner = document.createElement('span');
        backgroundInner.className = 'lyrics-background-inner';
        if (line.backgroundWords?.length) {
          background.classList.add('has-background-words');
          for (const chunk of chunkLyricWords(line.backgroundWords)) {
            // Backing words keep timed fill and a small lift, without the
            // lead vocal's character cascade, scale pulse or glow.
            const built = this.buildChunk(chunk, { simpleMotion: true });
            backgroundInner.append(built.wrapper);
            for (const plan of built.plans) {
              plan.element.classList.add('lyrics-background-word');
              backgroundWordElements.push(plan.element);
              backgroundMotions.push(plan);
            }
          }
        } else {
          backgroundInner.textContent = line.backgroundText ?? '';
        }
        background.append(backgroundInner);
        backgroundSlot.append(background);
        if (line.backgroundBefore) {
          background.classList.add('is-before');
          element.insertBefore(backgroundSlot, main);
        } else {
          element.append(backgroundSlot);
        }
        element.classList.add('has-background');
      }
      if (!line.isCredit) {
        const pronunciation = document.createElement('div');
        pronunciation.className = 'lyrics-line-pronunciation';
        pronunciation.hidden = true;
        const translation = document.createElement('div');
        translation.className = 'lyrics-line-translation';
        translation.hidden = true;
        element.append(pronunciation, translation);
      }
      fragment.append(element);
      this.wordMotions.push(motions);
      this.backgroundWordMotions.push(backgroundMotions);
      if (line.isBackground) {
        this.backgroundWordElements.push(
          Array.from(element.querySelectorAll('.lyrics-background-word'))
        );
      } else {
        this.backgroundWordElements.push(backgroundWordElements);
      }
    }
    this.track.append(fragment);

    this.lineElements = Array.from(
      this.track.querySelectorAll('.lyrics-line')
    );
    this.pronunciationChunks = this.lineElements.map((element) =>
      Array.from(element.querySelectorAll('.lyrics-word-pronunciation')).map((node) => ({
        element: node,
        start: Number(node.dataset.start) || 0,
        end: Number(node.dataset.end) || 0
      }))
    );
    this.lineWordChunks = this.lineElements.map((element) =>
      Array.from(element.querySelectorAll('.lyrics-main-text > .lyrics-emphasis'))
    );
    this.linePronunciationWords = this.lineElements.map(() => []);
    this.pronunciationLineData = this.lineElements.map(() => null);
    this.wordElements = this.lineElements.map((element) =>
      Array.from(element.querySelectorAll('.lyrics-main-text .lyrics-word'))
    );
    this.backgroundStates = this.lineElements.map((element, index) => {
      const background = element.querySelector('.lyrics-background-text');
      if (!background) {
        return null;
      }
      const main = element.querySelector('.lyrics-main-text');
      const inner = background.querySelector('.lyrics-background-inner');
      const slot = background.parentElement;
      const isBefore = background.classList.contains('is-before');
      const height = inner ? Number.parseFloat(getComputedStyle(inner).height) || 0 : 0;
      const parentHeight = main ? Number.parseFloat(getComputedStyle(main).height) || 0 : 0;
      const hiddenTarget = backgroundHiddenOffset(isBefore, height, parentHeight);
      return {
        index,
        element: background,
        main,
        inner,
        slot,
        layoutHeight: 0,
        layoutDirty: false,
        lastLayoutHeight: Number.NaN,
        slide: new SpringValue(0),
        scale: new SpringValue(backgroundInactiveScale, 0.0001),
        opacity: new SpringValue(0, 0.0001),
        hiddenTarget,
        travelRef: hiddenTarget,
        isBefore,
        isActive: false,
        height,
        parentHeight,
        lastSlide: Number.NaN,
        lastScale: Number.NaN,
        lastOpacity: Number.NaN,
        lastHidden: null
      };
    });
    this.element.classList.remove('is-empty');
    this.rebuildTimeline();
    this.applyDuetAlignment();
    this.interludeIndex = this.interludeAt(position);
    this.activeIndices = this.interludeIndex >= 0
      ? []
      : activeIndicesAt(this.effectiveStarts, this.focusEnds, position);
    this.activeIndex = this.activeIndices.length
      ? this.activeIndices[this.activeIndices.length - 1]
      : -1;
    this.activeKey = this.activeIndices.join(',');
    this.anchorIndex = this.activeIndices.length
      ? primaryLyricIndex(this.lines, this.activeIndices, position)
      : this.interludeIndex >= 0
        ? Math.max(0, this.interludes[this.interludeIndex].before - 1)
        : 0;
    this.applyClasses(this.activeIndices);
    this.setInterludeActive(this.interludeIndex, true);

    this.lineStates = this.lineElements.map((element, index) => {
      const hoverPlate = index === 0 ? this.hoverElement : this.hoverElement.cloneNode(false);
      hoverPlate.classList.remove('is-visible');
      hoverPlate.hidden = true;
      hoverPlate.style.opacity = '0';
      this.track.prepend(hoverPlate);
      return {
        element,
        y: new SpringValue(0),
        scale: new SpringValue(1, 0.0001),
        opacity: new SpringValue(0.175, 0.0001),
        wordOpacity: new SpringValue(0.175, 0.0001),
        opacityFrom: 0.175,
        wordOpacityFrom: 0.175,
        blur: new BlurValue(0),
        hover: new PointerSpring(0),
        hoverBlur: new BlurValue(0, hoverTransitionDuration),
        press: new PointerSpring(1),
        hoverPlate,
        backgroundTargetHeight: 0,
        backgroundOffset: 0,
        lastY: Number.NaN,
        lastScale: Number.NaN,
        lastOpacity: Number.NaN,
        lastDarkAlpha: Number.NaN,
        lastBlur: Number.NaN
      };
    });
    for (const state of this.lineStates) {
      for (const alpha of [state.opacity, state.wordOpacity]) {
        alpha.configure(opacitySpring.stiffness, opacitySpring.damping, opacitySpring.mass);
      }
    }
    this.interludeStates = this.interludes.map(({ element }) => {
      return {
        element,
        y: new SpringValue(0),
        backgroundTargetHeight: 0,
        backgroundOffset: 0,
        lastY: Number.NaN
      };
    });

    this.lastPosition = position;
    this.lastMotionTime = performance.now();
    const initialBackgroundSlideParams = this.dynamicLineSpring(
      this.anchorIndex,
      this.interludeIndex,
      true
    );
    for (let index = 0; index < this.backgroundStates.length; index += 1) {
      const state = this.backgroundStates[index];
      if (!state) {
        continue;
      }
      const active = index === this.anchorIndex && this.activeIndices.includes(index);
      const scaleOpacityParams = active ? activeScaleSpring : inactiveScaleSpring;
      state.isActive = active;
      state.element.classList.toggle('is-background-active', active);
      state.travelRef = state.hiddenTarget;
      state.slide.configure(
        initialBackgroundSlideParams.stiffness,
        initialBackgroundSlideParams.damping,
        initialBackgroundSlideParams.mass
      );
      state.slide.jump(active ? 0 : state.hiddenTarget);
      state.scale.configure(
        scaleOpacityParams.stiffness,
        scaleOpacityParams.damping,
        scaleOpacityParams.mass
      );
      state.scale.jump(active ? 1 : backgroundInactiveScale);
      state.opacity.configure(
        scaleOpacityParams.stiffness,
        scaleOpacityParams.damping,
        scaleOpacityParams.mass
      );
      state.opacity.jump(active ? 0.3 : 0);
      this.renderBackgroundState(state, true);
    }
    this.updateTargets(this.anchorIndex, {
      initial: true,
      interlude: this.interludeIndex
    });
    for (const state of this.lineStates) {
      state.y.jump(state.y.target);
    }
    for (const state of this.interludeStates) {
      state.y.jump(state.y.target);
    }
    this.syncLineScales(true);
    for (let index = 0; index < this.lineStates.length; index += 1) {
      this.lineStates[index].opacity.jump(this.targetOpacityForLine(index));
      this.lineStates[index].opacityFrom = this.targetOpacityForLine(index);
      this.lineStates[index].wordOpacity.jump(this.targetWordOpacityForLine(index));
      this.lineStates[index].wordOpacityFrom = this.targetWordOpacityForLine(index);
      this.lineStates[index].blur.jump(this.targetBlurForLine(index));
    }
    this.stepMotion(this.lastMotionTime, true);
    this.syncCompletedLines(position, false);
    const sounding = activeIndicesAt(
      this.effectiveStarts,
      this.sungEnds,
      position
    );
    this.updateFill(position, sounding);
    this.updateWordMotion(position, this.activeIndices);
    this.updateBackgroundWordMotion(position, this.activeIndices);
    this.updateInterludeDots(position);
  }

  measurePronunciationLayoutWidth() {
    for (let i = 0; i < this.lineElements.length; i += 1) {
      if (!this.lines[i]?.isCredit) {
        const w = this.lineElements[i]?.clientWidth || 0;
        if (w > 0) return w;
      }
    }
    return this.track?.clientWidth || 0;
  }

  appendPronunciationItems(container, items, createdSpans = null) {
    container.textContent = '';
    const displayTexts = shapeArabicSyllables(
      items.map((item) => item.text ?? ''),
      (idx) => Boolean(items[idx].trailingSpace)
    );
    for (let idx = 0; idx < items.length; idx += 1) {
      const item = items[idx];
      if (idx > 0 && items[idx - 1].trailingSpace) {
        container.append(document.createTextNode(' '));
      }
      if (createdSpans && item.element) {
        container.append(item.element);
      } else if (Number.isFinite(item.time)) {
        const span = document.createElement('span');
        span.className = 'lyrics-pron-word';
        if (rtlScriptPattern.test(item.text)) {
          span.classList.add('is-rtl');
        }
        span.textContent = displayTexts[idx];
        container.append(span);
        if (createdSpans) {
          createdSpans.push({
            element: span,
            time: item.time,
            end: item.end,
            text: item.text,
            chunkIndex: item.chunkIndex,
            trailingSpace: item.trailingSpace,
          });
        }
      } else {
        container.append(document.createTextNode(displayTexts[idx]));
      }
    }
  }

  unwrapLinePronunciationRows(index) {
    const line = this.lines[index];
    const element = this.lineElements[index];
    if (!line || !element || line.isCredit) return;
    const mainEl = element.querySelector('.lyrics-main-text');
    const pronEl = element.querySelector('.lyrics-line-pronunciation');
    const wrapped = mainEl?.querySelector('.lyrics-wrapped-rows');
    if (wrapped && mainEl) {
      const chunks = this.lineWordChunks[index] || [];
      if (chunks.length) {
        mainEl.replaceChildren(...chunks);
      } else {
        mainEl.textContent = line.text || '';
      }
    }
    element.classList.remove('has-wrapped-pronunciation');
    if (pronEl) {
      pronEl.style.display = '';
    }
  }

  layoutLinePronunciationRows(index, { animate = false } = {}) {
    const line = this.lines[index];
    const element = this.lineElements[index];
    const data = this.pronunciationLineData[index];
    if (!line || !element || line.isCredit || !data || data.mode !== 'line') {
      return;
    }
    const mainEl = element.querySelector('.lyrics-main-text');
    const pronEl = element.querySelector('.lyrics-line-pronunciation');
    if (!mainEl || !pronEl) return;

    this.unwrapLinePronunciationRows(index);

    const show = this.currentShowPronunciation;
    const swap = Boolean(this.currentSwapPronunciation && show);
    const wordChunks = this.lineWordChunks[index] || [];

    const hasTimedItems = Array.isArray(data.items) && data.items.length > 0;
    const pronText = typeof data.text === 'string' ? data.text.trim() : '';
    if (!hasTimedItems && !pronText) {
      pronEl.textContent = '';
      pronEl.hidden = true;
      pronEl.classList.remove('is-visible');
      this.linePronunciationWords[index] = [];
      element.classList.remove('has-timed-pronunciation');
      return;
    }

    const createdSpans = [];
    if (hasTimedItems) {
      this.appendPronunciationItems(pronEl, data.items, createdSpans);
    } else {
      pronEl.textContent = pronText;
    }

    if (!show) {
      pronEl.classList.remove('is-visible');
      this.linePronunciationWords[index] = [];
      element.classList.remove('has-timed-pronunciation');
      return;
    }

    const pronDirection = lyricDirection(pronText || data.items?.map((w) => w.text).join(' ') || '');
    const setPronDirection = (node) => {
      node.dir = pronDirection;
    };
    setPronDirection(pronEl);

    const secondaryPronItems = hasTimedItems
      ? createdSpans
      : pronText.split(/\s+/).filter(Boolean).map((token) => ({
          text: token,
          trailingSpace: true,
        }));

    let wrapped = false;

    if (!swap) {
      if (wordChunks.length > 0) {
        const chunkRows = measureElementVisualRows(wordChunks);
        if (chunkRows.length >= 2) {
          const primaryRows = chunkRows.map((indices) => {
            let startTime = Infinity;
            let endTime = -Infinity;
            let weight = 0;
            for (const idx of indices) {
              const chunk = wordChunks[idx];
              const s = Number(chunk.dataset.start);
              const e = Number(chunk.dataset.end);
              if (Number.isFinite(s)) startTime = Math.min(startTime, s);
              if (Number.isFinite(e)) endTime = Math.max(endTime, e);
              weight += (chunk.dataset.wordText || chunk.textContent || '').replace(/\s+/g, '').length;
            }
            return {
              chunkIndices: indices,
              startTime: Number.isFinite(startTime) ? startTime : null,
              endTime: Number.isFinite(endTime) ? endTime : null,
              weight: Math.max(1, weight),
            };
          });
          const buckets = partitionItemsForRows(primaryRows, secondaryPronItems);
          const container = document.createElement('div');
          container.className = 'lyrics-wrapped-rows';
          for (let r = 0; r < primaryRows.length; r += 1) {
            const rowWrap = document.createElement('div');
            rowWrap.className = 'lyrics-wrapped-row';
            const rowMain = document.createElement('div');
            rowMain.className = 'lyrics-wrapped-main';
            for (const idx of primaryRows[r].chunkIndices) {
              rowMain.append(wordChunks[idx]);
            }
            const rowPron = document.createElement('div');
            rowPron.className = 'lyrics-wrapped-pron';
            setPronDirection(rowPron);
            if (buckets[r].length) {
              this.appendPronunciationItems(rowPron, buckets[r], hasTimedItems ? createdSpans : null);
            }
            rowWrap.append(rowMain, rowPron);
            container.append(rowWrap);
          }
          mainEl.replaceChildren(container);
          wrapped = true;
        }
      } else {
        const textRows = measureTextNodeVisualRows(mainEl, line.text || '');
        if (textRows.length >= 2) {
          const buckets = partitionItemsForRows(textRows, secondaryPronItems);
          const container = document.createElement('div');
          container.className = 'lyrics-wrapped-rows';
          for (let r = 0; r < textRows.length; r += 1) {
            const rowWrap = document.createElement('div');
            rowWrap.className = 'lyrics-wrapped-row';
            const rowMain = document.createElement('div');
            rowMain.className = 'lyrics-wrapped-main';
            rowMain.textContent = textRows[r].text;
            const rowPron = document.createElement('div');
            rowPron.className = 'lyrics-wrapped-pron';
            setPronDirection(rowPron);
            if (buckets[r].length) {
              this.appendPronunciationItems(rowPron, buckets[r], hasTimedItems ? createdSpans : null);
            }
            rowWrap.append(rowMain, rowPron);
            container.append(rowWrap);
          }
          mainEl.replaceChildren(container);
          wrapped = true;
        }
      }
    } else {
      // Swapped mode: pronunciation is 1em on top, original text is 0.52em below.
      // Measure natural wrapping of the 1em pronunciation first.
      pronEl.hidden = false;
      pronEl.style.transition = 'none';
      pronEl.style.maxHeight = 'none';
      pronEl.classList.add('is-visible');
      void pronEl.offsetHeight;

      let pronRows = [];
      if (hasTimedItems) {
        const spanRows = measureElementVisualRows(createdSpans.map((entry) => entry.element));
        pronRows = spanRows.map((indices) => {
          let startTime = Infinity;
          let endTime = -Infinity;
          let weight = 0;
          const chunkIndices = [];
          for (const idx of indices) {
            const entry = createdSpans[idx];
            if (Number.isFinite(entry.time)) startTime = Math.min(startTime, entry.time);
            if (Number.isFinite(entry.end)) endTime = Math.max(endTime, entry.end);
            if (Number.isInteger(entry.chunkIndex)) chunkIndices.push(entry.chunkIndex);
            weight += (entry.text || '').replace(/\s+/g, '').length;
          }
          return {
            spanIndices: indices,
            chunkIndices: chunkIndices.length ? chunkIndices : null,
            startTime: Number.isFinite(startTime) ? startTime : null,
            endTime: Number.isFinite(endTime) ? endTime : null,
            weight: Math.max(1, weight),
          };
        });
      } else {
        pronRows = measureTextNodeVisualRows(pronEl, pronText);
      }

      pronEl.classList.remove('is-visible');
      pronEl.style.maxHeight = '';
      pronEl.style.transition = '';

      if (pronRows.length >= 2) {
        const origItems = wordChunks.length > 0
          ? wordChunks.map((chunk, idx) => ({
              chunk,
              chunkIndex: idx,
              time: Number(chunk.dataset.start),
              end: Number(chunk.dataset.end),
              text: chunk.dataset.wordText || chunk.textContent || '',
            }))
          : (line.text || '').trim().split(/\s+/).filter(Boolean).map((token) => ({ text: token }));
        const origBuckets = partitionItemsForRows(pronRows, origItems);
        const container = document.createElement('div');
        container.className = 'lyrics-wrapped-rows';
        for (let r = 0; r < pronRows.length; r += 1) {
          const rowWrap = document.createElement('div');
          rowWrap.className = 'lyrics-wrapped-row';
          const rowMain = document.createElement('div');
          rowMain.className = 'lyrics-wrapped-main';
          if (wordChunks.length > 0) {
            for (const item of origBuckets[r]) {
              rowMain.append(item.chunk);
            }
          } else {
            rowMain.textContent = origBuckets[r].map((item) => item.text).join(' ');
          }
          const rowPron = document.createElement('div');
          rowPron.className = 'lyrics-wrapped-pron';
          setPronDirection(rowPron);
          if (hasTimedItems) {
            const rowSpanItems = pronRows[r].spanIndices.map((idx) => createdSpans[idx]);
            this.appendPronunciationItems(rowPron, rowSpanItems, createdSpans);
          } else {
            rowPron.textContent = pronRows[r].text;
          }
          rowWrap.append(rowMain, rowPron);
          container.append(rowWrap);
        }
        mainEl.replaceChildren(container);
        wrapped = true;
      }
    }

    if (wrapped) {
      pronEl.hidden = true;
      pronEl.classList.remove('is-visible');
      element.classList.add('has-wrapped-pronunciation');
      const wrappedProns = Array.from(mainEl.querySelectorAll('.lyrics-wrapped-pron'));
      for (const rowPron of wrappedProns) {
        if (!rowPron.textContent) continue;
        rowPron.style.maxHeight = 'none';
        const ph = Math.ceil(rowPron.scrollHeight) + 2;
        rowPron.style.maxHeight = '';
        rowPron.style.setProperty('--pron-line-h', `${ph}px`);
      }
      if (!animate) {
        for (const rowPron of wrappedProns) {
          if (!rowPron.textContent) continue;
          rowPron.style.transition = 'none';
          rowPron.classList.add('is-visible');
        }
        void mainEl.offsetHeight;
        for (const rowPron of wrappedProns) {
          rowPron.style.transition = '';
        }
      } else {
        void mainEl.offsetHeight;
        for (const rowPron of wrappedProns) {
          if (rowPron.textContent) {
            rowPron.classList.add('is-visible');
          }
        }
      }
    } else {
      pronEl.hidden = false;
      pronEl.style.maxHeight = 'none';
      const ph = Math.ceil(pronEl.scrollHeight) + 2;
      pronEl.style.maxHeight = '';
      pronEl.style.setProperty('--pron-line-h', `${ph}px`);
      if (!animate) {
        pronEl.style.transition = 'none';
        pronEl.classList.add('is-visible');
        void pronEl.offsetHeight;
        pronEl.style.transition = '';
      } else {
        void pronEl.offsetHeight;
        pronEl.classList.add('is-visible');
      }
    }

    const timedWords = createdSpans.filter(
      (entry) => entry.element.isConnected && Number.isFinite(entry.time) && Number.isFinite(entry.end)
    );
    this.linePronunciationWords[index] = timedWords;
    element.classList.toggle('has-timed-pronunciation', timedWords.length > 0);
  }

  relayoutWrappedPronunciation({ animate = false } = {}) {
    if (!this.lineElements.length) return;
    this.lastPronLayoutWidth = this.measurePronunciationLayoutWidth();
    let changed = false;
    for (let i = 0; i < this.lineElements.length; i += 1) {
      if (this.pronunciationLineData[i]?.mode === 'line') {
        this.layoutLinePronunciationRows(i, { animate });
        changed = true;
      }
    }
    if (changed) {
      this.metricsGen += 1;
      this.fillGeos.clear();
      this.backgroundFillGeos.clear();
      this.pronunciationFillGeos?.clear();
      for (const active of this.activeIndices) {
        this.updateLineFill(active, this.lastPosition ?? 0);
      }
    }
  }

  maybeRelayoutWrappedPronunciation() {
    if (!this.currentShowPronunciation) return;
    const width = this.measurePronunciationLayoutWidth();
    if (!(width > 0) || Math.abs(width - this.lastPronLayoutWidth) < 0.5) {
      return;
    }
    this.relayoutWrappedPronunciation({ animate: false });
  }

  buildPronunciationDataForLine(index, line, wordChunks, annotations, rawIndex) {
    const pronTextRaw = typeof annotations.pronunciations?.[rawIndex] === 'string'
      ? annotations.pronunciations[rawIndex].trim()
      : '';
    const lineTextTrim = (line.text || '').trim();
    const pronText = pronTextRaw && pronTextRaw.toLowerCase() === lineTextTrim.toLowerCase()
      ? ''
      : pronTextRaw;
    const ttmlWordsList = Array.isArray(annotations.pronunciationWords?.[rawIndex]) &&
      annotations.pronunciationWords[rawIndex].length
      ? annotations.pronunciationWords[rawIndex]
      : null;
    const wordProns = Array.isArray(annotations.wordPronunciations?.[rawIndex])
      ? annotations.wordPronunciations[rawIndex]
      : null;

    const isArabicLine = Boolean(
      arabicScriptPattern.test(line.text || '') ||
      arabicScriptPattern.test(pronText) ||
      this.lineElements[index]?.classList.contains('is-arabic')
    );
    const isRtlLine = Boolean(
      this.lineElements[index]?.dir === 'rtl' ||
      rtlScriptPattern.test(line.text || '') ||
      rtlScriptPattern.test(pronText)
    );

    // Put each romanized word directly underneath its original word (v0.5.0 ruby
    // layout) for all non-Arabic / non-RTL word-timed lines. Arabic / RTL lines
    // (whether normal or swapped) stay on per-visual-line interleaved layout.
    if (!isArabicLine && !isRtlLine && wordChunks.length > 0) {
      let alignedWordProns = null;
      if (!ttmlWordsList && wordProns && wordProns.some(Boolean)) {
        alignedWordProns = wordProns;
      } else if (ttmlWordsList) {
        if (ttmlWordsList.length === wordChunks.length) {
          alignedWordProns = ttmlWordsList.map((w) => (typeof w?.text === 'string' ? w.text.trim() : ''));
        } else {
          // Align TTML pronunciation tokens to original word chunks by timestamp midpoint.
          const hasEmbeddedSpaces = ttmlWordsList.some((w) => typeof w?.text === 'string' && /\s/.test(w.text));
          const chunkWindows = wordChunks.map((chunk) => ({
            start: Number(chunk.dataset.start),
            end: Number(chunk.dataset.end),
          }));
          const hasChunkTimes = chunkWindows.every((cw) => Number.isFinite(cw.start) && Number.isFinite(cw.end));
          const hasTokenTimes = ttmlWordsList.some((w) => Number.isFinite(w?.time));
          if (hasChunkTimes && hasTokenTimes) {
            const buckets = Array.from({ length: wordChunks.length }, () => []);
            let lastBucket = 0;
            for (let idx = 0; idx < ttmlWordsList.length; idx += 1) {
              const w = ttmlWordsList[idx];
              const raw = typeof w?.text === 'string' ? w.text : '';
              const text = raw.trim();
              if (!text) continue;
              const trailingSpace = hasEmbeddedSpaces
                ? (/\s$/.test(raw) || (idx + 1 < ttmlWordsList.length && /^\s/.test(ttmlWordsList[idx + 1]?.text || '')))
                : idx < ttmlWordsList.length - 1;
              let target = lastBucket;
              if (Number.isFinite(w.time)) {
                const tEnd = Number.isFinite(w.end) && w.end > w.time ? w.end : w.time;
                const mid = (w.time + tEnd) * 0.5;
                let bestDist = Infinity;
                for (let c = 0; c < chunkWindows.length; c += 1) {
                  const cw = chunkWindows[c];
                  const dist = mid < cw.start ? cw.start - mid : mid > cw.end ? mid - cw.end : 0;
                  if (dist < bestDist) {
                    bestDist = dist;
                    target = c;
                  }
                }
              }
              lastBucket = target;
              buckets[target].push({ text, trailingSpace });
            }
            const joined = buckets.map((items) =>
              items.map((item, idx) => (idx > 0 && items[idx - 1].trailingSpace ? ' ' : '') + item.text).join('').trim()
            );
            if (joined.some(Boolean)) {
              alignedWordProns = joined;
            }
          }
        }
      }

      if (alignedWordProns && alignedWordProns.some(Boolean)) {
        return { mode: 'word', text: pronText, wordProns: alignedWordProns, items: null };
      }
    }

    // Build timed pronunciation items for line / per-visual-row rendering.
    let items = null;
    if (ttmlWordsList) {
      const hasEmbeddedSpaces = ttmlWordsList.some((w) => typeof w?.text === 'string' && /\s/.test(w.text));
      const mapped = [];
      for (let idx = 0; idx < ttmlWordsList.length; idx += 1) {
        const w = ttmlWordsList[idx];
        const raw = typeof w?.text === 'string' ? w.text : '';
        const text = raw.trim();
        if (!text) continue;
        const trailingSpace = hasEmbeddedSpaces
          ? (/\s$/.test(raw) || (idx + 1 < ttmlWordsList.length && /^\s/.test(ttmlWordsList[idx + 1]?.text || '')))
          : idx < ttmlWordsList.length - 1;
        const time = Number.isFinite(w.time) ? w.time : null;
        const end = Number.isFinite(w.end) ? w.end : null;
        mapped.push({ text, time, end, trailingSpace });
      }
      if (mapped.length) {
        const fullFromItems = mapped.map((m, idx) =>
          (idx > 0 && mapped[idx - 1].trailingSpace ? ' ' : '') + m.text
        ).join('').trim();
        if (fullFromItems.toLowerCase() !== lineTextTrim.toLowerCase()) {
          items = mapped;
        }
      }
    } else if (wordChunks.length > 0 && wordProns && wordProns.some(Boolean)) {
      const mapped = [];
      for (let w = 0; w < wordChunks.length; w += 1) {
        const rawPron = typeof wordProns[w] === 'string' ? wordProns[w].trim() : '';
        if (!rawPron) continue;
        const chunk = wordChunks[w];
        const start = Number(chunk.dataset.start);
        const end = Number(chunk.dataset.end);
        const subTokens = rawPron.split(/\s+/).filter(Boolean);
        for (let s = 0; s < subTokens.length; s += 1) {
          mapped.push({
            text: subTokens[s],
            time: Number.isFinite(start) ? start : null,
            end: Number.isFinite(end) ? end : null,
            chunkIndex: w,
            trailingSpace: true,
          });
        }
      }
      if (mapped.length) {
        mapped[mapped.length - 1].trailingSpace = false;
        items = mapped;
      }
    }

    const fallbackText = pronText || (items
      ? items.map((m, idx) => (idx > 0 && items[idx - 1].trailingSpace ? ' ' : '') + m.text).join('').trim()
      : '');
    if (!items && !fallbackText) {
      return { mode: 'none', text: '', wordProns: null, items: null };
    }
    return { mode: 'line', text: fallbackText, wordProns: null, items };
  }

  setAnnotations(annotations = null, { showPronunciation = false, showTranslation = false, swapPronunciation = false } = {}) {
    if (this.pronunciationShowTimer) {
      clearTimeout(this.pronunciationShowTimer);
      this.pronunciationShowTimer = 0;
    }
    if (this.pronunciationHideTimer) {
      clearTimeout(this.pronunciationHideTimer);
      this.pronunciationHideTimer = 0;
    }

    const baseLines = Array.isArray(this.originalLines) ? this.originalLines : this.lines;
    const hasAnyPron = Boolean(
      annotations?.pronunciations?.some(Boolean) ||
      annotations?.wordPronunciations?.some((words) => Array.isArray(words) && words.some(Boolean)) ||
      (Array.isArray(baseLines) && baseLines.some((line) => line && !line.isCredit && line.ttmlPronunciation))
    );
    const shouldDataSwap = Boolean(swapPronunciation && showPronunciation && hasAnyPron && Array.isArray(this.originalLines));

    if (shouldDataSwap !== Boolean(this.isDataSwapped) && Array.isArray(this.originalLines)) {
      const savedPos = Number.isFinite(this.lastPosition) ? this.lastPosition : 0;
      const savedDur = Number.isFinite(this.duration) ? this.duration : 0;
      const savedPlaying = this.playing;
      if (shouldDataSwap) {
        let rawIdx = 0;
        const swappedLines = this.originalLines.map((line) => {
          if (!line || line.isCredit) return line;
          const idx = rawIdx;
          rawIdx += 1;
          const lineWordProns = Array.isArray(annotations?.wordPronunciations?.[idx])
            ? annotations.wordPronunciations[idx]
            : null;
          const pronText = (
            (typeof annotations?.pronunciations?.[idx] === 'string' && annotations.pronunciations[idx].trim()) ||
            (typeof line.ttmlPronunciation === 'string' ? line.ttmlPronunciation.trim() : '') ||
            (lineWordProns ? lineWordProns.filter(Boolean).join(' ').trim() : '')
          );
          if (!pronText) return line;
          const resolveWordBounds = (arr, wi) => {
            const w = arr[wi];
            const start = Number.isFinite(w.time) ? w.time : (Number.isFinite(w.start) ? w.start : line.time);
            const nextStart = wi < arr.length - 1
              ? (Number.isFinite(arr[wi + 1].time) ? arr[wi + 1].time : arr[wi + 1].start)
              : line.end;
            const end = Number.isFinite(w.end)
              ? w.end
              : (Number.isFinite(nextStart) && nextStart > start ? nextStart : start + 0.35);
            return { start, end };
          };
          const origAsPronWords = Array.isArray(line.words) && line.words.length
            ? line.words.map((w, wi, arr) => {
                const { start, end } = resolveWordBounds(arr, wi);
                return {
                  time: start,
                  end,
                  text: (w.text || '').trim(),
                  trailingSpace: true,
                };
              }).filter((w) => w.text)
            : null;
          const hasTtmlPronWords = Array.isArray(line.ttmlPronunciationWords) && line.ttmlPronunciationWords.length > 0;
          let pronWords;
          let swappedOrigWordProns = null;
          if (hasTtmlPronWords) {
            const hasPronSpaces = line.ttmlPronunciationWords.some((w) => typeof w?.text === 'string' && /\s/.test(w.text));
            pronWords = line.ttmlPronunciationWords.map((w, wi, arr) => {
              const { start, end } = resolveWordBounds(arr, wi);
              const rawText = w.text || '';
              const text = !hasPronSpaces && wi < arr.length - 1 && !/\s$/.test(rawText)
                ? `${rawText} `
                : rawText;
              return { time: start, end, text };
            });
          } else if (lineWordProns && lineWordProns.some(Boolean) && Array.isArray(line.words) && line.words.length) {
            const chunks = chunkLyricWords(line.words);
            const builtWords = [];
            const builtOrig = [];
            for (let c = 0; c < chunks.length; c += 1) {
              const merged = mergeChunk(chunks[c]);
              const origText = (merged.text || '').trim();
              if (!origText) continue;
              const pronChunk = typeof lineWordProns[c] === 'string' ? lineWordProns[c].trim() : '';
              const primary = pronChunk || origText;
              builtWords.push({
                time: merged.time,
                end: merged.end,
                text: c < chunks.length - 1 ? `${primary} ` : primary,
              });
              builtOrig.push(origText);
            }
            if (builtWords.length) {
              pronWords = builtWords;
              swappedOrigWordProns = builtOrig;
            }
          }
          return {
            ...line,
            text: pronText,
            words: pronWords,
            ttmlPronunciation: line.text,
            ttmlPronunciationWords: origAsPronWords && origAsPronWords.length ? origAsPronWords : null,
            swappedOrigWordProns,
          };
        });
        if (this.originalLines.credits) swappedLines.credits = this.originalLines.credits;
        if (this.originalLines.ttmlMeta) swappedLines.ttmlMeta = this.originalLines.ttmlMeta;
        this.isDataSwapped = true;
        this.setLyrics(swappedLines, savedPos, savedDur, savedPlaying, true);
      } else {
        this.isDataSwapped = false;
        this.setLyrics(this.originalLines, savedPos, savedDur, savedPlaying, true);
      }
    }

    if (this.isDataSwapped) {
      const origProns = [];
      const origPronWords = [];
      const origWordProns = [];
      for (const line of this.lines) {
        if (!line || line.isCredit) continue;
        origProns.push(typeof line.ttmlPronunciation === 'string' ? line.ttmlPronunciation : '');
        const hasSwappedWordProns = Array.isArray(line.swappedOrigWordProns) && line.swappedOrigWordProns.length > 0;
        const isOrigArabicOrRtl = arabicScriptPattern.test(line.ttmlPronunciation || '') ||
          rtlScriptPattern.test(line.ttmlPronunciation || '');
        origPronWords.push(
          (!hasSwappedWordProns || isOrigArabicOrRtl) && Array.isArray(line.ttmlPronunciationWords)
            ? line.ttmlPronunciationWords
            : []
        );
        origWordProns.push(hasSwappedWordProns && !isOrigArabicOrRtl ? line.swappedOrigWordProns : []);
      }
      annotations = {
        ...(annotations || {}),
        pronunciations: origProns,
        pronunciationWords: origPronWords,
        wordPronunciations: origWordProns,
        hasPronunciation: origProns.some(Boolean),
      };
    }

    const effectiveSwap = this.isDataSwapped ? false : Boolean(swapPronunciation && showPronunciation);
    const prevShowPronunciation = this.currentShowPronunciation;
    const prevSwapPronunciation = this.currentSwapPronunciation;
    this.currentShowPronunciation = Boolean(showPronunciation);
    this.currentSwapPronunciation = effectiveSwap;
    this.element.classList.toggle('has-pronunciation', this.currentShowPronunciation);
    this.element.classList.toggle('has-translation', Boolean(showTranslation));
    this.element.classList.toggle('swap-pronunciation', this.currentSwapPronunciation);

    const showAutoPronCredit = Boolean(
      showPronunciation &&
      annotations?.fromTtmlPronunciation &&
      annotations?.ttmlMeta?.transliterationAuto
    );
    let autoPronEl = this.element.querySelector('.lyrics-auto-pronunciation');
    if (showAutoPronCredit) {
      const creditEls = this.element.querySelectorAll('.lyrics-line.is-credit');
      const creditEl = creditEls[creditEls.length - 1] || null;
      if (creditEl) {
        if (!autoPronEl) {
          autoPronEl = document.createElement('div');
          autoPronEl.className = 'lyrics-auto-pronunciation';
          autoPronEl.innerHTML = `${AUTO_PRON_STAR_ICON}<span>Automatically created pronunciation</span>`;
          creditEl.append(autoPronEl);
        }
        autoPronEl.hidden = false;
      }
    } else if (autoPronEl) {
      autoPronEl.hidden = true;
    }

    const animateReveal = this.currentShowPronunciation && (!prevShowPronunciation || prevSwapPronunciation !== this.currentSwapPronunciation);

    let rawIndex = 0;
    const showingElements = [];
    const hidingElements = [];
    const hidingWrappedIndices = [];
    for (let i = 0; i < this.lineElements.length; i += 1) {
      const line = this.lines[i];
      const element = this.lineElements[i];
      if (!line || line.isCredit) continue;
      const pronEl = element.querySelector('.lyrics-line-pronunciation');
      const transEl = element.querySelector('.lyrics-line-translation');
      const wordChunks = this.lineWordChunks[i] || [];

      if (annotations) {
        const transText = typeof annotations.translations?.[rawIndex] === 'string'
          ? annotations.translations[rawIndex].trim()
          : '';
        if (transEl) transEl.textContent = transText;

        const data = this.buildPronunciationDataForLine(i, line, wordChunks, annotations, rawIndex);
        this.pronunciationLineData[i] = data;

        if (data.mode === 'word' && Array.isArray(data.wordProns) && wordChunks.length) {
          for (let w = 0; w < wordChunks.length; w += 1) {
            const wp = wordChunks[w].querySelector('.lyrics-word-pronunciation');
            if (wp) {
              const rawPron = typeof data.wordProns[w] === 'string' ? data.wordProns[w].trim() : '';
              const origWord = (wordChunks[w].dataset.wordText || '').trim();
              const sameAsOrig = rawPron && origWord && rawPron.toLowerCase() === origWord.toLowerCase();
              wp.textContent = sameAsOrig ? '' : rawPron;
            }
          }
        }
      }

      const data = this.pronunciationLineData[i];
      let hasWordPron = false;
      if (this.currentShowPronunciation && data?.mode === 'word' && wordChunks.length) {
        this.unwrapLinePronunciationRows(i);
        this.linePronunciationWords[i] = [];
        element.classList.remove('has-timed-pronunciation');
        for (const chunk of wordChunks) {
          const wp = chunk.querySelector('.lyrics-word-pronunciation');
          if (wp && wp.textContent) {
            hasWordPron = true;
          }
        }
        element.classList.toggle('has-word-pronunciation', hasWordPron);
        if (hasWordPron) {
          const wordWidths = [];
          const targetWidths = [];
          for (const chunk of wordChunks) {
            chunk.style.width = '';
            const row = chunk.querySelector('.lyrics-emphasis-row');
            const wp = chunk.querySelector('.lyrics-word-pronunciation');
            const baseW = Math.ceil((row || chunk).offsetWidth);
            wordWidths.push(baseW);
            chunk.dataset.baseWidth = String(baseW);
            if (!wp || !wp.textContent) {
              targetWidths.push(baseW);
            } else {
              wp.style.maxHeight = 'none';
              const pw = Math.ceil(wp.scrollWidth);
              const ph = Math.ceil(wp.scrollHeight) + 2;
              wp.style.maxHeight = '';
              wp.style.setProperty('--pron-h', `${ph}px`);
              targetWidths.push(Math.max(baseW, pw));
            }
          }
          for (let idx = 0; idx < wordChunks.length; idx += 1) {
            wordChunks[idx].style.width = `${wordWidths[idx]}px`;
          }
          // Force reflow from base word width so width + translateY + opacity all ease over 700ms.
          void element.offsetWidth;
          for (let idx = 0; idx < wordChunks.length; idx += 1) {
            const chunk = wordChunks[idx];
            chunk.style.marginInlineEnd = '';
            chunk.style.width = `${targetWidths[idx]}px`;
            const wp = chunk.querySelector('.lyrics-word-pronunciation');
            if (wp) wp.classList.toggle('is-visible', Boolean(wp.textContent));
          }
          showingElements.push(element);
        }
      } else {
        const wasVisible = element.classList.contains('has-word-pronunciation');
        if (wasVisible) {
          for (const chunk of wordChunks) {
            chunk.style.width = `${Math.ceil(chunk.offsetWidth)}px`;
          }
          void element.offsetWidth;
          for (const chunk of wordChunks) {
            const row = chunk.querySelector('.lyrics-emphasis-row');
            const rowW = row ? Math.ceil(row.offsetWidth) : 0;
            const baseW = rowW || Number(chunk.dataset.baseWidth) || 0;
            if (baseW > 0) {
              chunk.style.width = `${baseW}px`;
              chunk.style.marginInlineEnd = '0px';
            }
            const wp = chunk.querySelector('.lyrics-word-pronunciation');
            if (wp) wp.classList.remove('is-visible');
          }
          hidingElements.push(element);
        } else {
          for (const chunk of wordChunks) {
            chunk.style.width = '';
            chunk.style.marginInlineEnd = '';
            const wp = chunk.querySelector('.lyrics-word-pronunciation');
            if (wp) wp.classList.remove('is-visible');
          }
          element.classList.remove('has-word-pronunciation');
        }
      }

      if (this.currentShowPronunciation && !hasWordPron && data?.mode === 'line') {
        this.layoutLinePronunciationRows(i, { animate: animateReveal });
      } else if (!this.currentShowPronunciation) {
        if (element.classList.contains('has-wrapped-pronunciation')) {
          for (const rowPron of element.querySelectorAll('.lyrics-wrapped-pron')) {
            rowPron.classList.remove('is-visible');
          }
          hidingWrappedIndices.push(i);
        }
        if (pronEl) {
          pronEl.classList.remove('is-visible');
        }
        this.linePronunciationWords[i] = [];
        element.classList.remove('has-timed-pronunciation');
      } else if (pronEl) {
        this.unwrapLinePronunciationRows(i);
        pronEl.classList.remove('is-visible');
        if (!hasWordPron) {
          this.linePronunciationWords[i] = [];
          element.classList.remove('has-timed-pronunciation');
        }
      }

      if (transEl) {
        const showTransLine = Boolean(showTranslation && transEl.textContent);
        if (showTransLine) {
          transEl.hidden = false;
          transEl.style.maxHeight = 'none';
          const th = Math.ceil(transEl.scrollHeight) + 2;
          transEl.style.maxHeight = '';
          transEl.style.setProperty('--trans-line-h', `${th}px`);
          void transEl.offsetHeight;
        }
        transEl.classList.toggle('is-visible', showTransLine);
      }
      rawIndex += 1;
    }

    this.lastPronLayoutWidth = this.measurePronunciationLayoutWidth();

    if (showingElements.length) {
      this.pronunciationShowTimer = setTimeout(() => {
        this.pronunciationShowTimer = 0;
        for (const el of showingElements) {
          for (const chunk of el.querySelectorAll('.lyrics-main-text > .lyrics-emphasis')) {
            chunk.style.width = '';
          }
        }
      }, 710);
    }
    if (hidingElements.length || hidingWrappedIndices.length) {
      this.pronunciationHideTimer = setTimeout(() => {
        this.pronunciationHideTimer = 0;
        for (const el of hidingElements) {
          el.classList.remove('has-word-pronunciation');
          for (const chunk of el.querySelectorAll('.lyrics-main-text > .lyrics-emphasis')) {
            chunk.style.width = '';
            chunk.style.marginInlineEnd = '';
          }
        }
        for (const idx of hidingWrappedIndices) {
          this.unwrapLinePronunciationRows(idx);
        }
        this.metricsGen += 1;
        this.fillGeos.clear();
        this.backgroundFillGeos.clear();
        this.pronunciationFillGeos?.clear();
        this.updateTargets(this.anchorIndex, { interlude: this.interludeIndex });
        this.schedulePositionTrack();
      }, 710);
    }
    this.fillGeos.clear();
    this.backgroundFillGeos.clear();
    this.pronunciationFillGeos?.clear();
    const syncLockedLayout = () => {
      this.metricsGen += 1;
      this.updateTargets(this.anchorIndex, {
        stagger: false,
        preserveDelay: true,
        interlude: this.interludeIndex
      });
      for (const state of this.lineStates) {
        state.y.jump(state.y.target);
        this.renderLinePosition(state);
      }
      for (const state of this.interludeStates) {
        state.y.jump(state.y.target);
        this.renderLinePosition(state);
      }
    };

    for (const active of this.activeIndices) {
      this.updateLineFill(active, this.lastPosition ?? 0);
    }
    syncLockedLayout();

    if (this.pronunciationTrackRaf) {
      cancelAnimationFrame(this.pronunciationTrackRaf);
      this.pronunciationTrackRaf = 0;
    }
    const trackUntil = performance.now() + 740;
    const trackFrame = () => {
      syncLockedLayout();
      if (performance.now() < trackUntil) {
        this.pronunciationTrackRaf = requestAnimationFrame(trackFrame);
      } else {
        this.pronunciationTrackRaf = 0;
      }
    };
    this.pronunciationTrackRaf = requestAnimationFrame(trackFrame);
  }

  ensurePronunciationFillGeometry(index) {
    const lineElement = this.lineElements[index];
    if (!lineElement) return null;

    if (lineElement.classList.contains('has-word-pronunciation')) {
      const chunks = this.pronunciationChunks?.[index];
      if (!chunks?.length) return null;
      const activeChunks = chunks.filter(c => c.element.classList.contains('is-visible') && c.element.textContent);
      if (!activeChunks.length) return null;
      const elements = activeChunks.map(c => c.element);
      const cached = this.pronunciationFillGeos.get(index);
      if (cached && cached.gen === this.metricsGen && cached.count === elements.length && cached.kind === 'word') {
        return { geo: cached, words: cached.words, elements };
      }
      const words = activeChunks.map(c => ({
        time: c.start,
        end: c.end,
        text: c.element.textContent || ''
      }));
      const geo = {
        index,
        kind: 'word',
        gen: this.metricsGen,
        count: elements.length,
        words,
        ...measureFillGeometry(lineElement, elements, [])
      };
      this.pronunciationFillGeos.set(index, geo);
      for (const el of elements) {
        el.__fill = undefined;
        el.__fadeWidth = undefined;
      }
      return { geo, words, elements };
    }

    const pronWords = this.linePronunciationWords?.[index];
    if (!pronWords?.length) return null;
    const elements = pronWords.map(w => w.element);
    const cached = this.pronunciationFillGeos.get(index);
    if (cached && cached.gen === this.metricsGen && cached.count === elements.length && cached.kind === 'pron') {
      return { geo: cached, words: cached.words, elements };
    }
    const words = pronWords.map(w => ({
      time: w.time,
      end: w.end,
      text: w.trailingSpace ? `${w.text || ''} ` : (w.text || '')
    }));
    const geo = {
      index,
      kind: 'pron',
      gen: this.metricsGen,
      count: elements.length,
      words,
      ...measureFillGeometry(lineElement, elements, [])
    };
    this.pronunciationFillGeos.set(index, geo);
    for (const el of elements) {
      el.__fill = undefined;
      el.__fadeWidth = undefined;
    }
    return { geo, words, elements };
  }

  updateLinePronunciationFill(active, position) {
    if (!this.element.classList.contains('has-pronunciation')) return;
    const info = this.ensurePronunciationFillGeometry(active);
    if (!info) return;
    this.paintLineFill(active, position, info.words, info.elements, [], info.geo);
  }

  update(position, duration = this.duration, playing = this.playing) {
    if (this.lines.length === 0) {
      return;
    }
    this.duration = duration;

    if (this.timelineReducedMotion !== this.reduceMotion.matches) {
      this.rebuildTimeline();
    }

    this.playing = Boolean(playing);
    this.element.classList.toggle('is-playing', this.playing);

    const seek =
      this.lastPosition !== null &&
      Math.abs(position - this.lastPosition) > 1;
    const interlude = this.interludeAt(position);
    const actives = interlude >= 0
      ? []
      : activeIndicesAt(this.effectiveStarts, this.focusEnds, position);
    const sounding = interlude >= 0
      ? []
      : activeIndicesAt(this.effectiveStarts, this.sungEnds, position);
    const active = actives.length ? actives[actives.length - 1] : -1;
    const activeKey = actives.join(',');
    const anchor = actives.length
      ? primaryLyricIndex(this.lines, actives, position)
      : interlude >= 0
        ? Math.max(0, this.interludes[interlude].before - 1)
        : 0;
    const changed =
      activeKey !== this.activeKey ||
      interlude !== this.interludeIndex ||
      anchor !== this.anchorIndex;

    if (changed) {
      // The next voice can already be singing before it owns the scroll.
      // When the earlier voice ends, continue onto that existing partner
      // immediately; only a newly arriving phrase needs the normal cascade.
      const continuingOverlap = !seek && interlude < 0 && this.interludeIndex < 0 &&
        anchor > this.anchorIndex && active === this.activeIndex &&
        this.activeIndices.includes(this.anchorIndex) && this.activeIndices.includes(anchor) &&
        !this.lines[this.anchorIndex]?.isBackground && !this.lines[this.anchorIndex]?.isCredit &&
        !this.lines[anchor]?.isBackground && !this.lines[anchor]?.isCredit;
      const previousInterlude = this.interludeIndex;
      this.setInterludeActive(previousInterlude, false);
      this.setInterludeActive(interlude, true);
      this.activeIndex = active;
      this.activeIndices = actives;
      this.activeKey = activeKey;
      this.interludeIndex = interlude;
      // A backing tail can remain active without owning the scroll anchor.
      // Re-evaluate even when the active set is unchanged at a lead's end.
      this.anchorIndex = anchor;
      this.syncCompletedLines(position, !seek);
      this.applyClasses(actives);
      this.syncBackgroundTargets(actives, { seek, interlude });
      this.updateTargets(this.anchorIndex, {
        seek,
        position,
        interlude,
        holdView: this.element.classList.contains('is-scrolling'),
        stagger: continuingOverlap || this.element.classList.contains('is-scrolling') ? false : undefined
      });
    }

    // Background ownership changes with focus above. Retargeting it on every
    // frame repeats class writes across the entire song while it is unchanged.
    this.syncCompletedLines(position, !seek);
    this.updateFill(position, sounding);
    this.updateWordMotion(position, actives);
    this.updateBackgroundWordMotion(position, actives);
    this.updateInterludeDots(position);
    this.stepMotion();
    this.lastPosition = position;
  }

  // Measure content positions and visual row membership together. Row-local
  // masks let every wrapped row finish concurrently during a handoff. Cache
  // the result until layout changes to avoid measuring during each frame.
  ensureLineFillGeometry(index) {
    const lineElement = this.lineElements[index];
    const words = this.lines[index]?.words;
    const wordElements = this.wordElements[index];
    if (!lineElement || !words?.length ||
        !wordElements?.length || wordElements.length !== words.length) {
      return null;
    }

    const cached = this.fillGeos.get(index);
    if (cached && cached.gen === this.metricsGen && cached.count === words.length) {
      return cached;
    }

    const motions = this.wordMotions[index] ?? [];
    const geo = {
      index, gen: this.metricsGen, count: words.length,
      ...measureFillGeometry(lineElement, wordElements, motions)
    };
    this.fillGeos.set(index, geo);
    // Geometry changed, so drop cached fills to force a rewrite next frame.
    for (const el of wordElements) {
      el.__fill = undefined;
      el.__fadeWidth = undefined;
    }
    for (const plan of motions) {
      for (const char of plan?.chars ?? []) char.lastFill = Number.NaN;
    }
    return geo;
  }

  // One continuous frontier in the running sum of word widths. It advances across
  // each word's box during that word's timing and holds at a word's right edge
  // between words, so the soft band sweeps the whole line and never rewinds at
  // a word boundary. The final word is given one extra fade band of travel so
  // the line actually finishes fully bright.
  computeLineFillFrontier(geo, words, position) {
    let frontier = 0;
    for (let i = 0; i < words.length; i += 1) {
      const word = words[i];
      if (position >= word.end) {
        frontier = i === words.length - 1
          ? geo.prefix[i] + geo.widths[i] + geo.fadeWidth
          : geo.prefix[i] + geo.widths[i];
        continue;
      }
      if (position >= word.time) {
        const duration = word.end - word.time;
        const progress = duration > 0
          ? Math.min(Math.max((position - word.time) / duration, 0), 1)
          : 1;
        const span = i === words.length - 1
          ? geo.widths[i] + geo.fadeWidth
          : geo.widths[i];
        frontier = geo.prefix[i] + span * progress;
      }
      break;
    }
    return frontier;
  }

  // Each syllable retargets the displayed frontier linearly over its own vocal
  // duration (Apple Music LyricsX Line.updateProgress 0x101075668..0x101076278).
  // Cache the retargets in content space so playback, dropped frames and seeks
  // all produce the same position without accumulating frame history.
  acceleratedFillSegments(geo, words) {
    if (geo.fillSegments) return geo.fillSegments;
    // Group adjacent syllables not separated by whitespace to compute each
    // syllable's containing word length (Lyrics.Syllable.wordLength).
    const wordLengths = new Array(words.length);
    let groupStart = 0;
    while (groupStart < words.length) {
      let groupEnd = groupStart;
      let groupLetters = 0;
      while (groupEnd < words.length) {
        const raw = words[groupEnd].text ?? '';
        groupLetters += Array.from(raw).filter(char => !/\s/u.test(char)).length;
        const endsWord = /\s$/u.test(raw) || groupEnd === words.length - 1;
        groupEnd += 1;
        if (endsWord) break;
      }
      for (let k = groupStart; k < groupEnd; k += 1) {
        wordLengths[k] = groupLetters;
      }
      groupStart = groupEnd;
    }

    const checkpoints = [];
    for (let index = 0; index < words.length; index += 1) {
      const word = words[index];
      const endpoint = geo.prefix[index] + geo.widths[index];
      const letters = Array.from(word.text ?? '').filter(char => !/\s/u.test(char)).length;
      const wordLength = wordLengths[index];
      const previous = checkpoints.at(-1);
      // Syllables with the same timing form one target rather than several
      // instantaneous retargets at the same timestamp.
      if (previous && previous.time === word.time && previous.end === word.end) {
        previous.endpoint = endpoint;
        previous.letters += letters;
        previous.wordLength = Math.max(previous.wordLength, wordLength);
      } else {
        checkpoints.push({ time: word.time, end: word.end, endpoint, letters, wordLength });
      }
    }

    const segments = [];
    for (let index = 0; index < checkpoints.length; index += 1) {
      const checkpoint = checkpoints[index];
      const previous = segments.at(-1);
      const from = previous
        ? previous.duration > 0
          ? previous.from + (previous.to - previous.from) *
            clamp01((checkpoint.time - previous.time) / previous.duration)
          : previous.to
        : 0;
      const final = index === checkpoints.length - 1;
      // Apple Music Line.updateProgress feather-band lead (0x101075dd0..0x101075fdc):
      //   1.0  for the last syllable of the visual line
      //   0.5  when the containing word has 1-2 characters (0 < wordLength < 3)
      //   0.25 when the syllable has < 3 characters before a following word/syllable
      //   0.12 otherwise
      const factor = final
        ? 1
        : checkpoint.wordLength > 0 && checkpoint.wordLength < 3
          ? 0.5
          : checkpoint.letters < 3
            ? 0.25
            : 0.12;
      const to = Math.max(from, checkpoint.endpoint + geo.fadeWidth * factor);
      // Every syllable sweeps linearly over its exact vocal duration
      // (syllable.endTime - syllable.startTime, 0x101076250..0x101076254).
      const duration = checkpoint.end - checkpoint.time;
      segments.push({ time: checkpoint.time, from, to, duration: duration > 0 ? duration : 0 });
    }
    geo.fillSegments = segments;
    return segments;
  }

  wordFillFrontierFor(geo, words, position) {
    const segments = this.acceleratedFillSegments(geo, words);
    const last = segments.at(-1);
    geo.fillEnd = last ? last.time + last.duration : 0;
    for (let i = segments.length - 1; i >= 0; i -= 1) {
      const segment = segments[i];
      if (position < segment.time) continue;
      return segment.duration > 0
        ? segment.from + (segment.to - segment.from) *
          clamp01((position - segment.time) / segment.duration)
        : segment.to;
    }
    return 0;
  }

  fillAccelerationWindowFor(index, words) {
    const line = this.lines[index];
    const next = this.lines[index + 1];
    const vocalEnd = Math.max(...words.map(word => word.end));
    if (!line || !next || next.isCredit) return null;
    const end = Math.max(vocalEnd, lineEndTime(line, this.sungEnds[index]));
    const settleTime = lineSpringSettleTime((next.time - end) * 1000);
    // Apple Music SyncedLyricsManager (0x1010df098, 0x1010df63c): trigger
    // finishLine when next.startTime <= elapsed + 0.25 + settlingDuration AND
    // elapsed + 0.25 > min(line.endTime, primaryVocalsEndTime) - 0.5 AND
    // next.startTime >= elapsed + 0.25 (so slight <0.5s overlaps still finish
    // early while true >=0.5s duet overlaps stay unaccelerated).
    const endAnchor = Math.min(end, vocalEnd);
    const start = Math.max(line.time,
      next.time - settleTime - fillAccelerationDuration,
      endAnchor - maxEndTimeOffset - fillAccelerationDuration);
    const finishEnd = start + fillAccelerationDuration;
    if (finishEnd >= next.time) return null;
    return { start, end: finishEnd };
  }

  lineFillFrontierFor(index, geo, words, position, accelerationWindow = undefined) {
    if (!this.accelerateFill || this.reduceMotion.matches) {
      geo.fillEnd = words.at(-1)?.end ?? 0;
      return this.computeLineFillFrontier(geo, words, position);
    }
    // Apple Music SBS_TextContentLayer.TextLayer (0x101079ea0, 0x10107a394)
    // shifts visual line progress forward by LyricsSpecs.animationHeadstart
    // (0.1s), while finishLine sweeps linearly over 0.25s from the displayed
    // edge at raw trigger time `start` to full width.
    const progress = position + animationHeadstart;
    const natural = this.wordFillFrontierFor(geo, words, progress);
    if (geo.fillEnd > 0) {
      geo.fillEnd = Math.max(0, geo.fillEnd - animationHeadstart);
    }
    const window = accelerationWindow === undefined
      ? this.fillAccelerationWindowFor(index, words) : accelerationWindow;
    if (!window) return natural;
    const { start, end } = window;
    const from = this.wordFillFrontierFor(geo, words, start + animationHeadstart);
    const full = geo.total + geo.fadeWidth;
    if (from >= full) return natural;
    geo.fillEnd = end;
    if (position < start) return natural;
    return from + (full - from) * clamp01((position - start) / fillAccelerationDuration);
  }

  lineFillFrontiersFor(index, geo, words, position) {
    if (geo.runs.length < 2 || !this.accelerateFill || this.reduceMotion.matches) {
      const frontier = this.lineFillFrontierFor(index, geo, words, position);
      return geo.runs.map(run => frontier - run.start);
    }
    if (!geo.runGeometries) {
      geo.runGeometries = geo.runs.map(run => ({
        total: run.total, fadeWidth: geo.fadeWidth, prefix: [], widths: [], words: []
      }));
      for (let i = 0; i < words.length; i += 1) {
        for (const fragment of geo.wordFragments[i]) {
          const run = geo.runGeometries[fragment.runIndex];
          run.prefix.push(fragment.offset);
          run.widths.push(fragment.width);
          run.words.push(words[i]);
        }
      }
    }
    // A visual row owns its word retargets even before acceleration begins.
    // Subtracting a row offset from one paragraph-wide frontier loses the
    // upper row's feather tail and changes the lower row's starting speed.
    // Each fragment keeps its source word's clock, including a single word
    // that crosses a wrap. The handoff window still belongs to the whole line.
    const window = this.fillAccelerationWindowFor(index, words);
    const frontiers = geo.runGeometries.map(run =>
      this.lineFillFrontierFor(index, run, run.words, position, window));
    geo.fillEnd = Math.max(...geo.runGeometries.map(run => run.fillEnd));
    return frontiers;
  }

  // Karaoke fill. Each visual row's frontier is converted to the participating
  // word's local `--fill`; the CSS mask gradient draws a constant-px
  // bright→dim band there, so sung text is bright and unsung dim. The band
  // trails one fade width behind the frontier, which is what keeps the edge
  // soft across word boundaries instead of snapping at each word.
  updateFill(position, indices = this.activeIndices) {
    // A final feather can still be moving after focus passes to the next row.
    // Paint it through completion instead of freezing it at the vocal end.
    for (const active of new Set([...indices, ...this.fillTails.keys()])) {
      this.updateLineFill(active, position);
      this.updateBackgroundLineFill(active, position);
      const end = Math.max(
        this.fillGeos.get(active)?.fillEnd ?? 0,
        this.backgroundFillGeos.get(active)?.fillEnd ?? 0,
        this.pronunciationFillGeos.get(active)?.fillEnd ?? 0
      );
      const headstart = this.accelerateFill && !this.reduceMotion.matches ? animationHeadstart : 0;
      if (position < end && position >= this.lines[active].time - headstart) {
        this.fillTails.set(active, end);
      } else {
        this.fillTails.delete(active);
      }
    }
  }

  updateLineFill(active, position) {
    this.updateLinePronunciationFill(active, position);
    const line = this.lines[active];
    const wordElements = this.wordElements[active];
    if (!line.words?.length ||
        wordElements?.length !== line.words.length) {
      return;
    }

    const geo = this.ensureLineFillGeometry(active);
    if (!geo) {
      return;
    }

    this.paintLineFill(active, position, line.words, wordElements, this.wordMotions[active] ?? [], geo);
  }

  // Lead and backing words share a fill painter so glyph motion cannot leave
  // the bright mask behind on a differently composited parent word.
  paintLineFill(active, position, words, wordElements, plans, geo) {
    const frontiers = this.lineFillFrontiersFor(
      active, geo, words, position
    );

    for (let index = 0; index < words.length; index += 1) {
      const wordRun = geo.wordRuns[index];
      const rawFill = frontiers[wordRun.runIndex] - wordRun.offset - geo.fadeWidth;
      const wordWidth = geo.widths[index];
      // Clamp to [-fadeWidth, wordWidth]: outside this window the gradient band
      // is completely clear of the word box, so keeping `--fill` stationary
      // avoids forcing WebKit to re-rasterize CPU gradient masks on every
      // already-sung and not-yet-sung word in the line on every frame.
      const fill = Math.min(wordWidth, Math.max(-geo.fadeWidth, rawFill));
      const el = wordElements[index];
      if (el.__fadeWidth !== geo.fadeWidth) {
        el.__fadeWidth = geo.fadeWidth;
        el.style.setProperty('--fade-width', `${geo.fadeWidth.toFixed(2)}px`);
      }

      // Words that own glyph boxes have to be filled per glyph, because a
      // composited glyph no longer receives an ancestor's clipped background.
      const plan = plans[index];
      if (plan?.chars?.length) {
        const glyphWidths = geo.charWidths?.[index];
        for (let c = 0; c < plan.chars.length; c += 1) {
          const char = plan.chars[c];
          const charRun = geo.charRuns[index][c];
          const rawLocal = frontiers[charRun.runIndex] - charRun.offset - geo.fadeWidth;
          const charWidth = glyphWidths ? glyphWidths[c] : wordWidth;
          const local = Math.min(charWidth, Math.max(-geo.fadeWidth, rawLocal));
          if (char.lastFill !== local) {
            char.lastFill = local;
            (char.glyph ?? char.motion).style.setProperty(
              '--char-fill', `${local.toFixed(3)}px`
            );
          }
        }
        continue;
      }

      if (el.__fill !== fill) {
        el.__fill = fill;
        el.style.setProperty('--fill', `${fill.toFixed(3)}px`);
      }
    }
  }

  // Same constant-px frontier as the lead line, but measured across the
  // background block's words. The block is hidden with a transform while a
  // line is out of focus, so its geometry is measured with animations at rest —
  // a scaled bounding box would bake the entrance zoom into the fill widths.
  ensureBackgroundFillGeometry(index) {
    const lineElement = this.lineElements[index];
    const words = this.lines[index]?.backgroundWords;
    const wordElements = this.backgroundWordElements[index];
    if (!lineElement || !words?.length ||
        !wordElements?.length || wordElements.length !== words.length) {
      return null;
    }

    const cached = this.backgroundFillGeos.get(index);
    if (cached && cached.gen === this.metricsGen && cached.count === words.length) {
      return cached;
    }

    const background = this.backgroundStates[index]?.element;
    const savedBlockTransform = background?.style.transform;
    if (background) {
      background.style.transform = '';
    }

    let geometry;
    try {
      geometry = measureFillGeometry(lineElement, wordElements, this.backgroundWordMotions[index]);
    } finally {
      if (background) background.style.transform = savedBlockTransform ?? '';
    }
    const geo = { index, gen: this.metricsGen, count: words.length, ...geometry };
    this.backgroundFillGeos.set(index, geo);
    for (const el of wordElements) {
      el.__fill = undefined;
    }
    for (const plan of this.backgroundWordMotions[index] ?? []) {
      for (const char of plan.chars ?? []) char.lastFill = Number.NaN;
    }
    return geo;
  }

  updateBackgroundLineFill(active, position) {
    const words = this.lines[active]?.backgroundWords;
    const elements = this.backgroundWordElements[active];
    if (!words?.length || elements?.length !== words.length) {
      return;
    }

    const geo = this.ensureBackgroundFillGeometry(active);
    if (!geo) {
      return;
    }

    this.paintLineFill(active, position, words, elements, this.backgroundWordMotions[active] ?? [], geo);
  }

  // Backing words follow their own clocks with a small whole-word lift.
  // Sustained notes keep this simple motion instead of adding emphasis.
  updateBackgroundWordMotion(position, indices = this.activeIndices) {
    if (this.reduceMotion.matches) {
      for (let index = 0; index < this.backgroundWordMotions.length; index += 1) {
        this.resetBackgroundWordMotion(index);
      }
      return;
    }

    for (const active of indices) {
      if (this.backgroundStates[active] && !this.backgroundStates[active].isActive) {
        continue;
      }
      this.updateWordPlans(this.backgroundWordMotions[active], position, backgroundWordRisePeak);
    }
  }

  resetBackgroundWordMotion(index) {
    for (const word of this.backgroundWordMotions[index] ?? []) {
      word.last = Number.NaN;
      for (const target of word.targets) target.style.transform = '';
      for (const char of word.chars ?? []) {
        char.lastTransform = '';
        char.motion.style.transform = '';
        if (char.glow) {
          char.lastOpacity = 0;
          char.glow.style.opacity = '0';
        }
      }
    }
  }
  // on the critically damped 0.55s spring. Fresh appearances start centered
  // behind the lead line; interrupted exits reverse smoothly from their current
  // pose and velocity.
  syncBackgroundTargets(actives, options = {}) {
    const owner = actives.includes(this.anchorIndex) ? this.anchorIndex : -1;
    const interlude = Number.isInteger(options.interlude)
      ? options.interlude
      : this.interludeIndex;
    const slideParams = this.dynamicLineSpring(
      this.anchorIndex,
      interlude,
      Boolean(options.seek)
    );
    for (let index = 0; index < this.backgroundStates.length; index += 1) {
      const state = this.backgroundStates[index];
      if (!state) {
        continue;
      }
      const wasActive = state.isActive;
      state.isActive = index === owner;
      if (state.isActive === wasActive) continue;
      state.element.classList.toggle('is-background-active', state.isActive);
      const scaleOpacityParams = state.isActive ? activeScaleSpring : inactiveScaleSpring;
      state.slide.configure(slideParams.stiffness, slideParams.damping, slideParams.mass);
      state.scale.configure(
        scaleOpacityParams.stiffness,
        scaleOpacityParams.damping,
        scaleOpacityParams.mass
      );
      state.opacity.configure(
        scaleOpacityParams.stiffness,
        scaleOpacityParams.damping,
        scaleOpacityParams.mass
      );
      if (state.isActive) {
        const justAppearing = !this.reduceMotion.matches &&
          state.opacity.value < backgroundVisibilityCutoff;
        if (justAppearing) {
          const appearOffset = backgroundAppearOffset(
            state.isBefore,
            state.height,
            state.parentHeight
          );
          state.slide.jump(appearOffset);
          state.travelRef = appearOffset;
        }
        state.slide.moveTo(0);
        state.scale.moveTo(1);
        state.opacity.moveTo(0.3);
        state.lastHidden = false;
        state.element.classList.remove('is-background-hidden');
      } else {
        state.travelRef = state.hiddenTarget;
        state.slide.moveTo(state.hiddenTarget);
        state.scale.moveTo(backgroundInactiveScale);
        state.opacity.moveTo(0);
      }
    }
  }

  // Row springs operate in the final background layout. Cancel the transient
  // slot heights at render time so a backing spring cannot add a second
  // positional animation on top of a row's own scroll/collapse spring.
  syncBackgroundLayout(retarget = false) {
    for (const state of this.backgroundStates) {
      if (!state?.layoutDirty) {
        continue;
      }
      state.layoutHeight = state.slot.getBoundingClientRect().height;
      state.layoutDirty = false;
    }

    const currentHeights = [0];
    const targetHeights = [0];
    for (let index = 0; index < this.lineStates.length; index += 1) {
      const background = this.backgroundStates[index];
      const current = background?.layoutHeight ?? 0;
      const target = background?.isActive ? background.height : 0;
      this.syncLineBackgroundLayout(
        this.lineStates[index],
        currentHeights[index] + (background?.isBefore ? current : 0),
        targetHeights[index] + (background?.isBefore ? target : 0),
        retarget
      );
      currentHeights.push(currentHeights[index] + current);
      targetHeights.push(targetHeights[index] + target);
    }
    for (let index = 0; index < this.interludeStates.length; index += 1) {
      const before = this.interludes[index].before;
      this.syncLineBackgroundLayout(
        this.interludeStates[index], currentHeights[before], targetHeights[before], retarget
      );
    }
  }

  syncLineBackgroundLayout(state, currentHeight, targetHeight, retarget) {
    if (retarget) {
      // Changing the final layout is a coordinate change, not another move.
      // Preserve rendered position, velocity and any queued stagger before
      // updateTargets assigns the one new destination to the row spring.
      const shift = state.backgroundTargetHeight - targetHeight;
      if (shift !== 0) {
        state.y.shiftBy(shift);
      }
      state.backgroundTargetHeight = targetHeight;
    }
    state.backgroundOffset = state.backgroundTargetHeight - currentHeight;
  }

  // Word and character motion, matching Apple Music. Every frame the motion is
  // derived from the playback position alone, so pausing, seeking and revisiting
  // a line stay exact with no animation bookkeeping. Writes are restricted to
  // `transform` and `opacity` — the two properties the compositor can animate on
  // its own — so the lift, the stagger and the glow all run on the GPU instead
  // of repainting text.
  updateWordMotion(position, indices = this.activeIndices) {
    for (const active of indices) {
      this.updateLineWordMotion(active, position);
    }
  }

  updateLineWordMotion(active, position) {
    const risePeak = this.lines[active]?.isBackground ? backgroundWordRisePeak : wordRisePeak;
    this.updateWordPlans(this.wordMotions[active], position, risePeak);
  }

  updateWordPlans(words, position, risePeak) {
    if (!words?.length) {
      return;
    }

    // Apple Music SBS_TextContentLayer.TextLayer (0x101079ea0, 0x10107a394)
    // passes `progress + animationHeadstart` (0.1s) to TextContainer, driving
    // both word/syllable animations and the gradient fill on the same lead.
    const effectivePosition = this.reduceMotion.matches ? position : position + animationHeadstart;
    for (const word of words) {
      const elapsed = (effectivePosition - word.start) * 1000;
      const params = word.params;

      if (!params) {
        const offset = elapsed <= 0 ? 0 : wordRiseOffset(elapsed) * (risePeak / wordRisePeak);
        if (word.last !== offset) {
          word.last = offset;
          const transform = `translate3d(0, ${offset.toFixed(4)}px, 0)`;
          for (const target of word.targets) {
            target.style.transform = transform;
          }
        }
        continue;
      }

      const spanMs = params.spanDuration * 1000;
      const cjk = params.cjk;
      const {
        emphasis, scaleDelta = 0, liftExtra = 0, glow, hold, response, response2
      } = params;

      if (!(word.avgAdvance > 0) && scaleDelta > 0) {
        let width = 0;
        for (const char of word.chars) {
          width += char.motion.offsetWidth;
        }
        word.avgAdvance = word.chars.length ? width / word.chars.length : 0;
      }
      const advance = word.avgAdvance || 0;

      let glowLevel = 0;
      if (glow > 0) {
        const t = effectivePosition - params.start;
        // Apple Music glow-on uses min(3.0, duration) (0x10109a7cc..0x10109a7ec)
        // and playback deglow fires at t = duration on the syllable spring
        // (mass=1, stiffness=14, damping=7 at 0x10109b8a8..0x10109ba70).
        glowLevel = glow * Math.max(0,
          springProgress(t, response) - syllableSpringProgress(t - params.glowOff));
      }

      for (const char of word.chars) {
        const local = elapsed - char.delayMs;
        let dx = 0;
        let dy = 0;
        let scale = 1;

        if (local >= spanMs) {
          dy = risePeak;
        } else if (local > 0) {
          const time = local / 1000;
          const s0 = springProgress(time, response);
          const s1 = springProgress(time - hold, response2);
          const s11 = cjk
            ? syllableSpringProgress(time)
            : springProgress(time, response);
          // Exact additive critically-damped spring retargeting (0 -> 1 at t=0,
          // then 1 -> 0 at t=hold with continuous velocity) matching Music.app
          // LayerPropertyAnimator (0x10107034c..0x101070558, 0x101098f80..0x10109919c).
          const pulse = emphasis > 0 && !this.reduceMotion.matches
            ? Math.max(0, s0 - s1)
            : 0;
          scale = scaleDelta > 0 && pulse > 0
            ? Math.pow(1 + scaleDelta, pulse)
            : 1;
          dy = risePeak * (s11 + liftExtra * pulse);
          dx = char.offset * scaleDelta * pulse * advance;
        }

        const transform =
          `translate3d(${dx.toFixed(4)}px, ${dy.toFixed(4)}px, 0) scale(${scale.toFixed(4)})`;
        if (char.lastTransform !== transform) {
          char.lastTransform = transform;
          char.motion.style.transform = transform;
        }

        if (char.glow) {
          const opacity = Number(glowLevel.toFixed(3));
          if (char.lastOpacity !== opacity) {
            char.lastOpacity = opacity;
            char.glow.style.opacity = opacity.toFixed(3);
          }
        }
      }
    }
  }

  // A duet is two voices answering each other. TTML names the voice per line
  // (`ttm:agent`), so the first voice stays left and the answering voice is
  // set flush right, alternating for any further voices. Without that
  // metadata, overlapping timings are the only clue: a line that starts while
  // the previous one is still being sung is the answer. Alignment is decided
  // once, at build time, so a line can never jump sides mid-phrase.
  applyDuetAlignment() {
    const sides = new Map();
    for (const line of this.lines) {
      if (line.voice && !sides.has(line.voice)) {
        sides.set(line.voice, sides.size);
      }
    }

    for (let index = 0; index < this.lineElements.length; index += 1) {
      const voice = this.lines[index]?.voice;
      const side = typeof this.lines[index].oppositeAligned === 'boolean'
        ? Number(this.lines[index].oppositeAligned)
        : voice && sides.has(voice)
        ? sides.get(voice)
        : sides.size === 0 &&
            index > 0 &&
            this.lines[index].time < this.boundaryEnds[index - 1]
          ? 1
          : 0;
      // In LTR, the first voice sits left and the answering voice sits right.
      // In RTL (Arabic, Hebrew), the first voice sits right and the answering
      // voice sits left.
      const element = this.lineElements[index];
      element.classList.toggle(
        'is-duet',
        !this.lines[index].isCredit && side % 2 === 1
      );
    }

    for (const interlude of this.interludes) {
      const next = this.lineElements[interlude.before];
      const isRightAligned =
        Boolean(next) && (next.dir === 'rtl') !== next.classList.contains('is-duet');
      interlude.element.classList.toggle('is-right', isRightAligned);
    }
  }

  // `active` is every line currently being sung, in order. Normally that is one
  // line; when timings overlap it can include a second voice, and both stay
  // crisp. Blur and "near" are measured from the outermost active lines so
  // the neighbours still fade with distance.
  applyClasses(active = this.activeIndices) {
    const sung = new Set(active);
    const first = active.length ? active[0] : this.anchorIndex;
    const last = active.length ? active[active.length - 1] : first;
    const creditIndex = this.lines.findIndex(line => line.isCredit);
    const creditsActive = active.some(index => this.lines[index]?.isCredit);
    const creditDistance = creditIndex < first
      ? first - creditIndex + 1
      : Math.abs(creditIndex - last);
    const creditBlur = creditsActive ? 0 : Math.min(6, (creditDistance + 0.75) * 1.25);
    this.targetBlurs = new Array(this.lineElements.length);

    for (let index = 0; index < this.lineElements.length; index += 1) {
      const element = this.lineElements[index];
      const isSung = sung.has(index);
      const distance = isSung
        ? 0
        : index < first
          ? first - index + 1
          : Math.abs(index - last);
      element.classList.toggle('is-active', isSung);
      element.classList.toggle(
        'is-near',
        !isSung && distance === 1
      );
      element.classList.toggle(
        'is-far',
        !isSung && distance !== 1
      );
      const level = (distance + 0.75) * 1.25;
      const blur = this.lines[index]?.isCredit
        ? creditBlur
        : isSung ? 0 : Math.min(6, level);
      this.targetBlurs[index] = blur;
      if (this.reduceMotion.matches) {
        this.resetBackgroundWordMotion(index);
      }
    }
  }

  // Manual scroll: the wheel offsets every row from the playing line. Line
  // changes keep running underneath but do not move the view until the user
  // has been idle for scrollReturnMs (or taps a line), then it glides back.
  onWheel(event) {
    if (!this.interactionEnabled) return;
    if (this.lineStates.length === 0 || this.anchorIndex < 0) {
      return;
    }

    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    const delta = event.deltaY * unit;
    if (!delta) {
      return;
    }

    const anchor = this.lineElements[this.anchorIndex];
    const first = this.lineElements[0];
    const last = this.lineElements[this.lineElements.length - 1];
    const upTo = anchor.offsetTop - first.offsetTop;
    const downTo = last.offsetTop - anchor.offsetTop;
    this.scrollOffset = Math.min(upTo, Math.max(-downTo, this.scrollOffset - delta));
    this.element.classList.add('is-scrolling');
    this.updateTargets(this.anchorIndex, {
      scrolling: true,
      stagger: false,
      interlude: this.interludeIndex
    });

    clearTimeout(this.scrollTimer);
    this.scrollTimer = setTimeout(() => this.endManualScroll(), scrollReturnMs);
  }

  endManualScroll() {
    clearTimeout(this.scrollTimer);
    this.scrollTimer = 0;
    if (!this.element.classList.contains('is-scrolling')) {
      return;
    }

    this.element.classList.remove('is-scrolling');
    this.scrollOffset = 0;
    if (this.anchorIndex >= 0) {
      this.updateTargets(this.anchorIndex, {
        seek: true,
        interlude: this.interludeIndex
      });
    }
  }

  updateTargets(active, options = {}) {
    const interlude = Number.isInteger(options.interlude)
      ? options.interlude
      : -1;
    const focus = interlude >= 0
      ? this.interludes[interlude]?.element
      : this.lineElements[active];
    if (!focus) {
      return;
    }

    this.syncBackgroundLayout(true);

    // Measure the lead text, never the lead-plus-background paragraph.
    const anchor = focus.querySelector('.lyrics-main-text') ?? focus;
    const focusRect = focus.getBoundingClientRect();
    const anchorRect = anchor.getBoundingClientRect();
    const trackRect = this.track.getBoundingClientRect();
    const trackWidth = Number.parseFloat(getComputedStyle(this.track).width);
    // Style switches and sheets scale the whole player while it is measured.
    // Convert screen coordinates back to layout units before aiming a spring,
    // or the temporary parent scale becomes a permanent lyric offset.
    const scale = trackWidth > 0 && trackRect.width > 0 ? trackRect.width / trackWidth : 1;
    const style = getComputedStyle(this.element);
    const alignmentValue = Number.parseFloat(style.getPropertyValue('--lyrics-anchor-alignment'));
    const alignment = Number.isFinite(alignmentValue) ? Math.min(1, Math.max(0, alignmentValue)) : 0.5;
    const focusState = interlude >= 0
      ? this.interludeStates[interlude]
      : this.lineStates[active];
    const renderedY = Number.isFinite(focusState?.lastY) ? focusState.lastY : 0;
    // offsetTop rounds to whole pixels. Feeding that rounding back into a
    // moving spring retargets it in steps; measure the untransformed origin.
    const layoutTop = (focusRect.top - trackRect.top) / scale - renderedY;
    const anchorOffset =
      layoutTop +
      (anchorRect.top - focusRect.top) / scale +
      anchorRect.height / scale * alignment;

    // Include the final-layout correction once in the destination. Slot
    // animation then changes only the render correction, never this target.
    const anchorRatio = Number.parseFloat(style.getPropertyValue('--lyrics-anchor-ratio')) || 0.3815;
    const anchorHeight = style.getPropertyValue('--lyrics-anchor-basis').trim() === 'container'
      ? this.element.clientHeight : window.innerHeight;
    const anchorPadding = Number.parseFloat(style.getPropertyValue('--lyrics-anchor-padding')) || 0;
    const base =
      anchorHeight * anchorRatio + anchorPadding - anchorOffset - focusState.backgroundOffset;
    // A line change during manual scroll re-bases the offset instead of
    // moving the view, so the rows the user is reading stay where they are.
    if (options.holdView && this.lineStates.length) {
      this.scrollOffset = this.lineStates[0].y.target - base;
    }
    const target = base + this.scrollOffset;
    const baseParams = this.dynamicLineSpring(active, interlude, options.seek);
    let urgentTimeLeft = Infinity;
    let urgentMovement = false;
    if (
      !options.seek &&
      !options.initial &&
      !options.scrolling &&
      !options.preserveDelay &&
      !this.reduceMotion.matches &&
      interlude < 0 &&
      Number.isFinite(options.position)
    ) {
      const urgentIndex = this.activeIndex >= 0 ? this.activeIndex : active;
      const urgentLine = this.lines[urgentIndex];
      if (urgentLine && !urgentLine.isBackground && !urgentLine.isCredit) {
        const urgentEnd = lineEndTime(urgentLine, this.sungEnds[urgentIndex]);
        if (Number.isFinite(urgentEnd)) {
          urgentTimeLeft = urgentEnd - 0.5 - options.position;
          // A timed vocal with less than 0.9s left moves every row immediately,
          // so the cascade cannot hold the next phrase behind its short ending.
          urgentMovement = Boolean(urgentLine.words?.length) && urgentTimeLeft < 0.4;
        }
      }
    }
    const dynamicParams = compressSpringParams(baseParams, urgentTimeLeft);
    const scaleParams = dynamicParams;
    // Alpha compression shares the movement response only when that response
    // is shortened. Very short remaining phrases use the fixed 0.3s response.
    const opacityParams = options.seek ? seekSpring
      : urgentTimeLeft < 0.4 ? urgentOpacitySpring
        : dynamicParams !== baseParams ? dynamicParams : null;
    // Restore the previous interval-dependent response without changing the
    // stagger or resetting the position/velocity of a line already moving.
    const params = options.scrolling
      ? scrollSpring
      : dynamicParams;
    const prevTarget = this.lineStates[0]?.y.target ?? target;
    const stagger =
      !this.reduceMotion.matches &&
      !urgentMovement &&
      interlude < 0 &&
      !options.initial &&
      !options.scrolling &&
      options.stagger !== false;
    const reverseStagger = stagger && Boolean(options.seek) && target > prevTarget + 1;
    const viewportHeight = reverseStagger
      ? (this.element.clientHeight || window.innerHeight || 0)
      : 0;
    let delay = 0;
    const baseDelay = stagger ? lineDelay : 0;

    const count = this.lineStates.length;
    for (let step = 0; step < count; step += 1) {
      const index = reverseStagger ? count - 1 - step : step;
      const state = this.lineStates[index];
      const line = this.lineElements[index];
      const scaleTarget = this.targetScaleForLine(index);
      const opacityTarget = this.targetOpacityForLine(index);
      const wordOpacityTarget = this.targetWordOpacityForLine(index);
      const blurTarget = this.targetBlurForLine(index);
      // Layout callbacks must not replace a seek's glide with the normal
      // advance spring halfway through the same movement.
      if (!options.preserveDelay) {
        state.y.configure(params.stiffness, params.damping, params.mass);
      }
      const backgroundState = this.backgroundStates[index];
      // A pure re-layout (resize, or the track's height changing because an
      // interlude just collapsed) must not cancel a stagger that is already
      // running: re-aim the line and keep its pending delay.
      if (options.preserveDelay) {
        state.y.retarget(target);
        state.scale.retarget(scaleTarget);
      } else {
        state.y.moveTo(target, delay);
        const pendingScaleTarget = state.scale.queuedTarget ?? state.scale.target;
        if (Math.abs(pendingScaleTarget - scaleTarget) > 0.01) {
          const backgroundFocusScale =
            !options.seek &&
            !options.initial &&
            !options.scrolling &&
            this.lines[index]?.isBackground;
          const lineScaleParams = backgroundFocusScale
            ? (line.classList.contains('is-active')
                ? activeScaleSpring
                : inactiveScaleSpring)
            : scaleParams;
          state.scale.configure(
            lineScaleParams.stiffness,
            lineScaleParams.damping,
            lineScaleParams.mass
          );
          state.scale.moveTo(scaleTarget, options.seek ? 0 : delay);
        }
      }
      // Text alpha is independent of the row cascade. Both the bright fill
      // and unsung mask interpolate only when line fading is enabled.
      const timed = Boolean(this.lines[index]?.words?.length);
      for (const [alpha, alphaTarget, fromKey] of [
        [state.opacity, opacityTarget, 'opacityFrom'],
        [state.wordOpacity, wordOpacityTarget, 'wordOpacityFrom']
      ]) {
        if (Math.abs(alpha.target - alphaTarget) <= 0.0001) continue;
        state[fromKey] = Math.min(Math.max(alpha.value,
          Math.min(state[fromKey], alpha.target)), Math.max(state[fromKey], alpha.target));
        if (timed && opacityParams && !options.preserveDelay) {
          alpha.configure(opacityParams.stiffness, opacityParams.damping, opacityParams.mass);
        }
        if (!this.lineFadeTransition || this.reduceMotion.matches || options.initial) {
          alpha.jump(alphaTarget);
        } else {
          alpha.moveTo(alphaTarget);
        }
      }
      // The blur tween always starts at the target change, including a seek;
      // neither a row's stagger nor its urgency changes the 120ms duration.
      state.blur.moveTo(blurTarget);
      if (stagger) {
        const lineTop = line.offsetTop + target + state.backgroundOffset;
        if (reverseStagger) {
          if (lineTop <= viewportHeight) {
            delay += baseDelay;
          }
        } else {
          const bottomCorrection = backgroundState && !backgroundState.isBefore
            ? (backgroundState.isActive ? backgroundState.height : 0) - backgroundState.layoutHeight
            : 0;
          const lineBottom = lineTop + line.offsetHeight + bottomCorrection;
          if (lineBottom >= 0) {
            // Apple Music holds the stagger constant: the top visible line
            // starts at 0, then every following line starts 50 ms later.
            delay += baseDelay;
          }
        }
      }
      this.bindCompletedFade(index);
    }

    for (const state of this.interludeStates) {
      if (options.preserveDelay) {
        state.y.retarget(target);
      } else {
        state.y.configure(params.stiffness, params.damping, params.mass);
        state.y.moveTo(target);
      }
    }

  }

  renderBackgroundState(state, force = false) {
    // Clamp the slot height to [0, state.height] while letting the backing text's
    // own Y and scale springs express their natural overshoot without clipping.
    const ref = state.travelRef || state.hiddenTarget;
    const progress = ref ? clamp01(1 - state.slide.value / ref) : (state.isActive ? 1 : 0);
    const height = Math.round(state.height * progress * 100) / 100;
    const heightChanged = height !== state.lastLayoutHeight;
    if (heightChanged) {
      state.lastLayoutHeight = height;
      state.slot.style.height = `${height}px`;
      state.layoutDirty = true;
    }
    const slide = Math.round(state.slide.value * 10000) / 10000;
    const scale = Math.round(state.scale.value * 10000) / 10000;
    const opacity = clamp01(state.opacity.value / 0.3) * 0.3;
    if (
      !force &&
      !heightChanged &&
      slide === state.lastSlide &&
      scale === state.lastScale &&
      opacity === state.lastOpacity
    ) {
      return;
    }

    state.lastSlide = slide;
    state.lastScale = scale;
    state.lastOpacity = opacity;
    state.element.style.setProperty('--background-opacity', opacity.toFixed(4));
    const slotCompensation = state.isBefore ? height - state.height : 0;
    const translate = slotCompensation + slide;
    state.element.style.transform =
      `translate3d(0, ${translate.toFixed(4)}px, 0) ` +
      `scale(${scale.toFixed(4)})`;

    const hidden = !state.isActive &&
      (opacity < backgroundVisibilityCutoff || scale < 0.01);
    if (hidden && state.lastHidden !== true) this.resetBackgroundWordMotion(state.index);
    if (force || hidden !== state.lastHidden) {
      state.lastHidden = hidden;
      state.element.classList.toggle('is-background-hidden', hidden);
    }
  }

  stepMotion(now = performance.now(), force = false) {
    if (this.lineStates.length === 0) {
      return;
    }

    const delta = this.lastMotionTime
      ? (now - this.lastMotionTime) / 1000
      : 0;
    this.lastMotionTime = now;
    for (const index of this.completedFades.keys()) this.bindCompletedFade(index);
    const instant = this.reduceMotion.matches;

    for (const state of this.backgroundStates) {
      if (!state) {
        continue;
      }
      if (instant) {
        state.slide.jump(state.slide.queuedTarget ?? state.slide.target);
        state.scale.jump(state.scale.target);
        state.opacity.jump(state.opacity.target);
      } else {
        state.slide.update(delta);
        state.scale.update(delta);
        state.opacity.update(delta);
      }
      this.renderBackgroundState(state, force);
    }

    // Cancel slot reflow in this frame. Only each row's y spring is allowed
    // to move its lead text; backing height/slide is a separate visual reveal.
    this.syncBackgroundLayout();
    for (const state of this.lineStates) {
      if (instant) {
        // A preference change can interrupt a stagger: its destination is
        // queuedTarget, while target still belongs to the previous line.
        state.y.jump(state.y.queuedTarget ?? state.y.target);
        state.scale.jump(state.scale.queuedTarget ?? state.scale.target);
        state.opacity.jump(state.opacity.queuedTarget ?? state.opacity.target);
        state.wordOpacity.jump(state.wordOpacity.target);
        state.blur.jump(state.blur.target);
      } else {
        state.y.update(delta);
        state.scale.update(delta);
        state.opacity.update(delta);
        state.wordOpacity.update(delta);
        state.blur.update(delta);
      }

      this.renderLinePosition(state, force);
    }

    this.stepCompletedFades();

    for (const state of this.interludeStates) {
      if (instant) {
        state.y.jump(state.y.queuedTarget ?? state.y.target);
      } else {
        state.y.update(delta);
      }

      this.renderLinePosition(state, force);
    }

  }

  renderLinePosition(state, force = false) {
    const y = Math.round((state.y.value + state.backgroundOffset) * 10000) / 10000;
    const focusScale = state.scale?.value ?? 1;
    const press = state.press?.value ?? 1;
    const scale = Math.round(focusScale * press * 100000) / 100000;
    // Press around the row's centre while focus scaling keeps its reading edge.
    const isRightOrigin =
      (state.element.dir === 'rtl') !== state.element.classList.contains('is-duet');
    const pressX = press === 1 ? 0 : state.element.offsetWidth * 0.5 *
      focusScale * (1 - press) * (isRightOrigin ? -1 : 1);
    if (force || y !== state.lastY || scale !== state.lastScale || pressX !== state.lastPressX) {
      state.lastPressX = pressX;
      state.lastY = y;
      state.lastScale = scale;
      state.element.style.transform = scale === 1
        ? `translate3d(${pressX}px, ${y}px, 0)`
        : `translate3d(${pressX}px, ${y}px, 0) scale(${scale})`;
    }
    if (state.opacity) {
      const alphaValue = (alpha, from) => Math.min(Math.max(alpha.value,
        Math.min(from, alpha.target)), Math.max(from, alpha.target));
      let bright = alphaValue(state.opacity, state.opacityFrom);
      let dim = alphaValue(state.wordOpacity, state.wordOpacityFrom);
      // Readability applies to the whole inactive set. Keep the sung row's
      // independent word mask intact while the pointer moves through it.
      if (this.interactionEnabled && !state.element.classList.contains('is-active') &&
          !state.element.classList.contains('is-background')) {
        const hover = clamp01(this.readability.value);
        bright += Math.max(0, hoverOpacity - bright) * hover;
        dim += Math.max(0, hoverOpacity - dim) * hover;
      }
      const opacity = Math.round(bright * 10000) / 10000;
      if (force || opacity !== state.lastOpacity) {
        state.lastOpacity = opacity;
        state.element.style.setProperty('--line-opacity', String(opacity));
      }
      // CSS multiplies the mask by row opacity, so divide the independently
      // animated absolute dim alpha by bright alpha exactly once.
      const darkAlpha = bright > 0.001
        ? Math.round(clamp01(dim / bright) * 10000) / 10000 : 1;
      if (force || darkAlpha !== state.lastDarkAlpha) {
        state.lastDarkAlpha = darkAlpha;
        state.element.style.setProperty('--word-dark-alpha', String(darkAlpha));
      }
    }
    if (state.blur) {
      const radius = state.blur.value * (1 - clamp01(state.hoverBlur?.value ?? 0));
      const blur = radius <= 0.1 ? 0 : Math.round(radius * 10000) / 10000;
      if (force || blur !== state.lastBlur) {
        state.lastBlur = blur;
        state.element.style.setProperty('--line-blur', `${blur}px`);
      }
    }
    if (state.hoverPlate) this.renderLineHover(state);
  }

  positionTrack() {
    if (this.lineElements.length === 0 || this.anchorIndex < 0) {
      return;
    }

    for (const state of this.backgroundStates) {
      if (!state) {
        continue;
      }
      const previousHiddenTarget = state.hiddenTarget;
      state.height = state.inner
        ? Number.parseFloat(getComputedStyle(state.inner).height) || 0
        : 0;
      state.parentHeight = state.main
        ? Number.parseFloat(getComputedStyle(state.main).height) || 0
        : 0;
      const nextHiddenTarget = backgroundHiddenOffset(
        state.isBefore,
        state.height,
        state.parentHeight
      );
      if (nextHiddenTarget !== previousHiddenTarget) {
        if (!state.isActive) {
          const settled = Math.abs(state.slide.value - previousHiddenTarget) < 0.05 &&
            Math.abs(state.slide.velocity) < 0.05;
          if (settled) {
            state.slide.jump(nextHiddenTarget);
          } else {
            state.slide.retarget(nextHiddenTarget);
          }
          state.travelRef = nextHiddenTarget;
        } else if (state.travelRef === previousHiddenTarget) {
          state.travelRef = nextHiddenTarget;
        }
        state.hiddenTarget = nextHiddenTarget;
      }
    }
    for (const state of this.backgroundStates) {
      if (state) {
        this.renderBackgroundState(state, true);
      }
    }

    this.updateTargets(this.anchorIndex, {
      stagger: false,
      interlude: this.interludeIndex,
      // This is a pure re-layout — a resize, or the track changing height
      // because an interlude just collapsed. Keep any stagger that is
      // already running rather than flattening it into one jump.
      preserveDelay: true
    });
    // ResizeObserver runs before paint, sometimes after the animation tick.
    // Apply its layout compensation now to avoid a one-frame downward jump.
    for (const state of this.lineStates) {
      this.renderLinePosition(state);
    }
    for (const state of this.interludeStates) {
      this.renderLinePosition(state);
    }
    this.measureLineHover();
  }
}
