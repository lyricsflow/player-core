'use strict';

// Real renderer/CSS/fonts test for TTML transliteration parsing, dynamic
// per-visual-line romanization on wrapping/resizing, and unified karaoke fill
// sweep (no --pron-progress).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const repo = path.resolve(__dirname, '..');

async function checkPronunciation(moduleURL) {
  const { LyricsView, parseTtml } = await import(moduleURL);
  await document.fonts.load('700 40px "SF Pro Display"');
  await document.fonts.ready;
  const root = document.querySelector('.lyrics');
  const view = new LyricsView(root);
  const checks = [];
  const check = (name, ok, details) => checks.push({ name, ok: Boolean(ok), details });
  const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  try {
    // 1. TTML transliteration parsing (including nested x-bg and syllable spacing)
    const sampleTtml = `<?xml version="1.0" encoding="utf-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xmlns:itunes="http://music.apple.com/lyric-ttml-internal" xml:lang="ar">
  <head>
    <metadata>
      <iTunesMetadata xmlns="http://music.apple.com/lyric-ttml-internal">
        <transliterations>
          <transliteration xml:lang="ar-Latn" automaticallyCreated="true">
            <text for="L1">
              <span begin="0.000" end="0.500">Habibi</span> <span begin="0.500" end="1.000">ya</span> <span begin="1.000" end="1.500">nour</span> <span begin="1.500" end="2.000">el</span> <span begin="2.000" end="2.500">ain</span> <span begin="2.500" end="3.000">ya</span> <span begin="3.000" end="3.500">sakin</span> <span begin="3.500" end="4.000">khayali</span> <span begin="4.000" end="4.500">tool</span> <span begin="4.500" end="5.000">el</span> <span begin="5.000" end="5.500">layali</span>
              <span ttm:role="x-bg">(<span begin="5.500" end="6.000">ya</span> <span begin="6.000" end="6.500">habibi</span>)</span>
            </text>
            <text for="L2">
              <span begin="7.000" end="7.500">ko</span><span begin="7.500" end="8.000">no</span> <span begin="8.000" end="8.500">yo</span>
            </text>
          </transliteration>
        </transliterations>
      </iTunesMetadata>
    </metadata>
  </head>
  <body>
    <div>
      <p begin="0.000" end="6.500" itunes:key="L1">
        <span begin="0.000" end="0.600">حبيبي</span> <span begin="0.600" end="1.100">يا</span> <span begin="1.100" end="2.500">نورالعين</span> <span begin="2.500" end="3.000">يا</span> <span begin="3.000" end="3.500">ساكن</span> <span begin="3.500" end="4.000">خيالي</span> <span begin="4.000" end="4.500">طول</span> <span begin="4.500" end="5.500">الليالي</span>
        <span ttm:role="x-bg">(<span begin="5.500" end="6.000">يا</span> <span begin="6.000" end="6.500">حبيبي</span>)</span>
      </p>
      <p begin="7.000" end="8.500" itunes:key="L2">
        <span begin="7.000" end="8.000">この</span><span begin="8.000" end="8.500">夜</span>
      </p>
    </div>
  </body>
</tt>`;

    const parsed = parseTtml(sampleTtml);
    check('TTML parses transliteration without duplicating x-bg',
      parsed.length === 2 &&
      parsed[0].ttmlPronunciation === 'Habibi ya nour el ain ya sakin khayali tool el layali' &&
      parsed[0].ttmlPronunciationWords.length === 11,
      { text: parsed[0]?.ttmlPronunciation, count: parsed[0]?.ttmlPronunciationWords?.length });
    check('TTML preserves joined syllables without injecting bogus spaces',
      parsed[1].ttmlPronunciation === 'kono yo' && parsed[1].ttmlPronunciationWords.length === 3,
      { text: parsed[1]?.ttmlPronunciation, words: parsed[1]?.ttmlPronunciationWords });
    check('TTML preserves ttmlMeta through parseTtml',
      parsed.ttmlMeta?.lang === 'ar' && parsed.ttmlMeta?.transliterationAuto === true,
      parsed.ttmlMeta);

    // 2. Narrow width -> Arabic line wraps onto multiple visual rows with per-visual-line romanization
    root.style.width = '420px';
    root.style.height = '700px';
    view.setLyrics(parsed, 1.2, 20, true);
    check('setLyrics preserves ttmlMeta on view.lines',
      view.lines.ttmlMeta?.transliterationAuto === true,
      view.lines.ttmlMeta);

    const ttmlAnnotations = {
      pronunciations: parsed.map(l => l.ttmlPronunciation || ''),
      pronunciationWords: parsed.map(l => l.ttmlPronunciationWords || null),
      wordPronunciations: parsed.map(l => (l.ttmlPronunciationWords || []).map(w => w.text.trim())),
      translations: [],
      hasPronunciation: true,
      hasTranslation: false,
      fromTtmlPronunciation: true,
      ttmlMeta: view.lines.ttmlMeta,
    };
    view.setAnnotations(ttmlAnnotations, { showPronunciation: true, showTranslation: false, swapPronunciation: false });
    await wait(760);
    await frame();

    const line0 = view.lineElements[0];
    const wrappedRowsNarrow = Array.from(line0.querySelectorAll('.lyrics-wrapped-row'));
    check('narrow Arabic line splits into multiple per-visual-line wrapped rows',
      line0.classList.contains('has-wrapped-pronunciation') && wrappedRowsNarrow.length >= 2,
      { rowCount: wrappedRowsNarrow.length });

    // Verify strict vertical interleaving: main[0] -> pron[0] -> main[1] -> pron[1]
    const rowGeometry = wrappedRowsNarrow.map(row => {
      const m = row.querySelector('.lyrics-wrapped-main').getBoundingClientRect();
      const p = row.querySelector('.lyrics-wrapped-pron').getBoundingClientRect();
      return { mainTop: m.top, mainBottom: m.bottom, pronTop: p.top, pronBottom: p.bottom, pronText: row.querySelector('.lyrics-wrapped-pron').textContent };
    });
    const interleaved = rowGeometry.every((row, idx) =>
      row.pronBottom > row.pronTop + 5 &&
      row.pronTop >= row.mainBottom - 2 &&
      row.pronText.trim().length > 0 &&
      (idx === 0 || row.mainTop >= rowGeometry[idx - 1].pronBottom - 2)
    );
    check('every wrapped visual row has its romanization directly beneath it (interleaved)',
      interleaved, rowGeometry);

    // Verify all 11 timed pron words were preserved across rows (even though Arabic had 8 chunks != 11 pron spans)
    const pronSpansNarrow = Array.from(line0.querySelectorAll('.lyrics-pron-word'));
    check('timestamp alignment preserves all 11 transliteration words across wrapped rows',
      pronSpansNarrow.length === 11 &&
      pronSpansNarrow.map(s => s.textContent).join(' ') === 'Habibi ya nour el ain ya sakin khayali tool el layali',
      { count: pronSpansNarrow.length, joined: pronSpansNarrow.map(s => s.textContent).join(' ') });

    // 3. Unified karaoke fill sweep: NO --pron-progress, uses --fill and --fade-width and LTR mask!
    view.update(2.2, 20, true);
    await frame();
    const hasOldPronProgress = pronSpansNarrow.some(s => s.style.getPropertyValue('--pron-progress'));
    const hasUnifiedFill = pronSpansNarrow.every(s => s.style.getPropertyValue('--fill') && s.style.getPropertyValue('--fade-width'));
    const firstFill = parseFloat(pronSpansNarrow[0].style.getPropertyValue('--fill'));
    const lastFill = parseFloat(pronSpansNarrow[pronSpansNarrow.length - 1].style.getPropertyValue('--fill'));
    const firstMask = getComputedStyle(pronSpansNarrow[0]).webkitMaskImage || getComputedStyle(pronSpansNarrow[0]).maskImage;
    const pronFont = getComputedStyle(wrappedRowsNarrow[0].querySelector('.lyrics-wrapped-pron')).fontFamily;
    check('no --pron-progress CSS variable is ever set', !hasOldPronProgress);
    check('timed pronunciation words use unified --fill and --fade-width sweep engine',
      hasUnifiedFill && firstFill > 0 && lastFill < 0,
      { firstFill, lastFill, fadeWidth: pronSpansNarrow[0].style.getPropertyValue('--fade-width') });
    check('Latin romanization on RTL Arabic line sweeps left-to-right (to right)',
      /to right/i.test(firstMask) && !/to left/i.test(firstMask),
      { firstMask });
    check('Arabic romanization uses app font family (not SF Arabic strut metrics)',
      !/SF Arabic/i.test(pronFont),
      { pronFont });

    // 4. Dynamic resize: widen so Arabic fits on 1 line -> unwraps cleanly!
    root.style.width = '1800px';
    await wait(120);
    await frame();
    check('widening window unwraps line cleanly back to single row',
      !line0.classList.contains('has-wrapped-pronunciation') &&
      line0.querySelectorAll('.lyrics-wrapped-row').length === 0 &&
      line0.querySelectorAll('.lyrics-main-text > .lyrics-emphasis').length === 8 &&
      line0.querySelector('.lyrics-line-pronunciation').classList.contains('is-visible'),
      {
        hasWrapped: line0.classList.contains('has-wrapped-pronunciation'),
        directChunks: line0.querySelectorAll('.lyrics-main-text > .lyrics-emphasis').length,
        pronVisible: line0.querySelector('.lyrics-line-pronunciation').classList.contains('is-visible')
      });

    // 5. Dynamic resize: shrink again -> re-wraps dynamically & immediately (no 700ms lag)!
    root.style.width = '300px';
    await wait(120);
    await frame();
    const wrappedRowsVeryNarrow = Array.from(line0.querySelectorAll('.lyrics-wrapped-row'));
    const resizeImmediateInterleaved = wrappedRowsVeryNarrow.every((row, idx) => {
      const m = row.querySelector('.lyrics-wrapped-main').getBoundingClientRect();
      const p = row.querySelector('.lyrics-wrapped-pron').getBoundingClientRect();
      return p.bottom > p.top + 5 && p.top >= m.bottom - 2 &&
        (idx === 0 || m.top >= wrappedRowsVeryNarrow[idx - 1].querySelector('.lyrics-wrapped-pron').getBoundingClientRect().bottom - 2);
    });
    check('narrowing window again dynamically re-splits into more visual rows immediately',
      line0.classList.contains('has-wrapped-pronunciation') &&
      wrappedRowsVeryNarrow.length >= wrappedRowsNarrow.length &&
      resizeImmediateInterleaved,
      { narrowCount: wrappedRowsNarrow.length, veryNarrowCount: wrappedRowsVeryNarrow.length, resizeImmediateInterleaved });

    // 6. Swap pronunciation & lyrics mode on wrapped rows: Latin romanization sits ABOVE Arabic per visual row!
    view.setAnnotations(ttmlAnnotations, { showPronunciation: true, showTranslation: false, swapPronunciation: true });
    await wait(760);
    await frame();
    const swappedLine0 = view.lineElements[0];
    const swappedRows = Array.from(swappedLine0.querySelectorAll('.lyrics-wrapped-row'));
    const swappedInterleaved = swappedRows.length >= 2 && swappedRows.every((row, idx) => {
      const m = row.querySelector('.lyrics-wrapped-main').getBoundingClientRect();
      const p = row.querySelector('.lyrics-wrapped-pron').getBoundingClientRect();
      if (view.isDataSwapped) {
        return p.bottom > p.top + 5 && p.top >= m.bottom - 2 &&
          (idx === 0 || m.top >= swappedRows[idx - 1].querySelector('.lyrics-wrapped-pron').getBoundingClientRect().bottom - 2);
      }
      return p.bottom > p.top + 5 && p.bottom <= m.top + 2 &&
        (idx === 0 || p.top >= swappedRows[idx - 1].querySelector('.lyrics-wrapped-main').getBoundingClientRect().bottom - 2);
    });
    check('swapPronunciation renders romanization directly above original text per visual row',
      swappedInterleaved, { swappedRowCount: swappedRows.length, isDataSwapped: view.isDataSwapped });

    // 7. Toggle pronunciation OFF -> cleanly restores canonical DOM after hide timer!
    view.setAnnotations(null, { showPronunciation: false, showTranslation: false, swapPronunciation: false });
    await wait(800);
    await frame();
    const restoredLine0 = view.lineElements[0];
    check('toggling pronunciation off cleanly removes wrapped rows and restores direct chunks',
      !restoredLine0.classList.contains('has-wrapped-pronunciation') &&
      restoredLine0.querySelectorAll('.lyrics-wrapped-row').length === 0 &&
      restoredLine0.querySelectorAll('.lyrics-main-text > .lyrics-emphasis').length === 8,
      {
        hasWrapped: restoredLine0.classList.contains('has-wrapped-pronunciation'),
        directChunks: restoredLine0.querySelectorAll('.lyrics-main-text > .lyrics-emphasis').length
      });

    // 8. Plain-text / line-synced LRC line (no word timing) also wraps per-visual-line!
    root.style.width = '380px';
    const lrcLines = [
      { time: 0, end: 6, text: 'حبيبي يا نور العين يا ساكن خيالي طول الليالي' }
    ];
    view.setLyrics(lrcLines, 1, 10, true);
    view.setAnnotations({
      pronunciations: ['Habibi ya nour el ain ya sakin khayali tool el layali'],
      pronunciationWords: [null],
      wordPronunciations: [[]],
      translations: [],
      hasPronunciation: true,
      hasTranslation: false,
    }, { showPronunciation: true, showTranslation: false, swapPronunciation: false });
    await wait(760);
    await frame();
    const lrcRows = Array.from(view.lineElements[0].querySelectorAll('.lyrics-wrapped-row'));
    const lrcInterleaved = lrcRows.length >= 2 && lrcRows.every((row, idx) => {
      const m = row.querySelector('.lyrics-wrapped-main').getBoundingClientRect();
      const p = row.querySelector('.lyrics-wrapped-pron').getBoundingClientRect();
      return p.bottom > p.top + 5 && p.top >= m.bottom - 2 &&
        row.querySelector('.lyrics-wrapped-pron').textContent.trim().length > 0 &&
        (idx === 0 || m.top >= lrcRows[idx - 1].querySelector('.lyrics-wrapped-pron').getBoundingClientRect().bottom - 2);
    });
    check('plain-text LRC line also splits romanization per visual line and interleaves it',
      lrcInterleaved,
      { lrcRowCount: lrcRows.length, texts: lrcRows.map(r => [r.querySelector('.lyrics-wrapped-main').textContent, r.querySelector('.lyrics-wrapped-pron').textContent]) });

    // 9. API-romanized word-timed Arabic line gets exact chunk alignment AND unified sweep!
    const apiWordsLine = [
      {
        time: 0,
        end: 6,
        text: 'حبيبي يا نور العين يا ساكن خيالي طول الليالي',
        words: [
          { time: 0, end: 0.7, text: 'حبيبي ' },
          { time: 0.7, end: 1.2, text: 'يا ' },
          { time: 1.2, end: 1.9, text: 'نور ' },
          { time: 1.9, end: 2.6, text: 'العين ' },
          { time: 2.6, end: 3.1, text: 'يا ' },
          { time: 3.1, end: 3.9, text: 'ساكن ' },
          { time: 3.9, end: 4.7, text: 'خيالي ' },
          { time: 4.7, end: 5.3, text: 'طول ' },
          { time: 5.3, end: 6.0, text: 'الليالي' },
        ]
      }
    ];
    view.setLyrics(apiWordsLine, 2.2, 10, true);
    view.setAnnotations({
      pronunciations: ['habibi ya nour al-ayn ya sakin khayali tul al-layali'],
      pronunciationWords: [null],
      wordPronunciations: [['habibi', 'ya', 'nour', 'al-ayn', 'ya', 'sakin', 'khayali', 'tul', 'al-layali']],
      translations: [],
      hasPronunciation: true,
      hasTranslation: false,
    }, { showPronunciation: true, showTranslation: false, swapPronunciation: false });
    await frame();
    view.update(2.2, 10, true);
    await frame();
    const apiLineEl = view.lineElements[0];
    const apiRows = Array.from(apiLineEl.querySelectorAll('.lyrics-wrapped-row'));
    const apiSpans = Array.from(apiLineEl.querySelectorAll('.lyrics-pron-word'));
    check('API-romanized word-timed Arabic line wraps per visual row and uses unified --fill sweep',
      !apiLineEl.classList.contains('has-word-pronunciation') &&
      apiRows.length >= 2 &&
      apiSpans.length === 9 &&
      apiSpans.every(s => s.style.getPropertyValue('--fill') && !s.style.getPropertyValue('--pron-progress')),
      { hasWordPron: apiLineEl.classList.contains('has-word-pronunciation'), apiRowCount: apiRows.length, spanCount: apiSpans.length });

    // Non-Arabic (Kazakh/Cyrillic) word-timed line puts each romanized word directly underneath its original word.
    const kzLine = [
      {
        time: 0,
        end: 4,
        text: 'Жаныма келші сағындым сені',
        words: [
          { time: 0, end: 1, text: 'Жаныма ' },
          { time: 1, end: 2, text: 'келші ' },
          { time: 2, end: 3, text: 'сағындым ' },
          { time: 3, end: 4, text: 'сені' },
        ]
      }
    ];
    view.setLyrics(kzLine, 1.5, 10, true);
    view.setAnnotations({
      pronunciations: ['zhanyma kelshi sagyndym seni'],
      pronunciationWords: [null],
      wordPronunciations: [['zhanyma', 'kelshi', 'sagyndym', 'seni']],
      translations: [],
      hasPronunciation: true,
      hasTranslation: false,
    }, { showPronunciation: true, showTranslation: false, swapPronunciation: false });
    await wait(760);
    await frame();
    view.update(1.5, 10, true);
    await frame();
    const kzLineEl = view.lineElements[0];
    const kzWordProns = Array.from(kzLineEl.querySelectorAll('.lyrics-main-text > .lyrics-emphasis > .lyrics-word-pronunciation.is-visible'));
    const kzAlignedBelow = kzWordProns.length === 4 && kzWordProns.every((wp) => {
      const origRow = wp.parentElement.querySelector('.lyrics-emphasis-row');
      const oRect = origRow.getBoundingClientRect();
      const pRect = wp.getBoundingClientRect();
      return pRect.top >= oRect.bottom - 2 && Math.abs(pRect.left - oRect.left) < 4;
    });
    check('Non-Arabic Cyrillic word-timed line puts each romanized word directly beneath its original word',
      kzLineEl.classList.contains('has-word-pronunciation') &&
      !kzLineEl.classList.contains('has-wrapped-pronunciation') &&
      kzWordProns.map(el => el.textContent).join(' ') === 'zhanyma kelshi sagyndym seni' &&
      kzAlignedBelow,
      { texts: kzWordProns.map(el => el.textContent), kzAlignedBelow });

    // Non-Arabic TTML line with mismatched token count still aligns romanization under each word chunk by timestamp.
    const jpTtmlLine = [
      {
        time: 0,
        end: 3,
        text: '君の名は',
        words: [
          { time: 0, end: 1.0, text: '君' },
          { time: 1.0, end: 1.5, text: 'の' },
          { time: 1.5, end: 2.3, text: '名' },
          { time: 2.3, end: 3.0, text: 'は' },
        ]
      }
    ];
    view.setLyrics(jpTtmlLine, 1.2, 10, true);
    view.setAnnotations({
      pronunciations: ['ki mi no na wa'],
      pronunciationWords: [[
        { time: 0.0, end: 0.5, text: 'ki' },
        { time: 0.5, end: 1.0, text: 'mi ' },
        { time: 1.0, end: 1.5, text: 'no ' },
        { time: 1.5, end: 2.3, text: 'na ' },
        { time: 2.3, end: 3.0, text: 'wa' },
      ]],
      wordPronunciations: [['ki', 'mi', 'no', 'na', 'wa']],
      translations: [],
      hasPronunciation: true,
      hasTranslation: false,
      fromTtmlPronunciation: true,
    }, { showPronunciation: true, showTranslation: false, swapPronunciation: false });
    await frame();
    const jpLineEl = view.lineElements[0];
    const jpWordProns = Array.from(jpLineEl.querySelectorAll('.lyrics-main-text > .lyrics-emphasis > .lyrics-word-pronunciation.is-visible'));
    check('Non-Arabic TTML with mismatched syllable count aligns romanization under each original word chunk',
      jpLineEl.classList.contains('has-word-pronunciation') &&
      jpWordProns.map(el => el.textContent).join('|') === 'kimi|no|na|wa',
      { texts: jpWordProns.map(el => el.textContent) });

    // 10. Swapped Arabic line keeps Latin primary LTR + Arabic secondary RTL (never split word-by-word)
    //     and switching immediately to a swapped Korean track gives Korean romanization primary
    //     animations + unclipped height with Korean original words directly underneath!
    root.style.width = '520px';
    const babaLine = [
      {
        time: 0,
        end: 4,
        text: 'من رقة الصوت',
        words: [
          { time: 0, end: 1.2, text: 'من ' },
          { time: 1.2, end: 2.5, text: 'رقة ' },
          { time: 2.5, end: 4.0, text: 'الصوت' },
        ],
        ttmlPronunciation: "Men re''et es-sot",
        ttmlPronunciationWords: [
          { time: 0, end: 1.2, text: 'Men ' },
          { time: 1.2, end: 2.5, text: "re''et " },
          { time: 2.5, end: 4.0, text: 'es-sot' },
        ]
      }
    ];
    view.setLyrics(babaLine, 1.5, 10, true);
    view.setAnnotations({
      pronunciations: ["Men re''et es-sot"],
      pronunciationWords: [babaLine[0].ttmlPronunciationWords],
      wordPronunciations: [['Men', "re''et", 'es-sot']],
      translations: [],
      hasPronunciation: true,
      hasTranslation: false,
      fromTtmlPronunciation: true,
    }, { showPronunciation: true, showTranslation: false, swapPronunciation: true });
    await wait(760);
    await frame();
    view.update(1.5, 10, true);
    await frame();
    const babaEl = view.lineElements[0];
    const babaPronEl = babaEl.querySelector('.lyrics-line-pronunciation.is-visible') || babaEl.querySelector('.lyrics-wrapped-pron.is-visible');
    const babaPronWords = Array.from(babaEl.querySelectorAll('.lyrics-pron-word'));
    const babaPronMask = babaPronWords[0] ? (getComputedStyle(babaPronWords[0]).webkitMaskImage || getComputedStyle(babaPronWords[0]).maskImage) : '';
    check('Swapped Arabic line keeps Arabic secondary connected RTL (sweeping to left) and not split word-by-word',
      view.isDataSwapped === true &&
      !babaEl.classList.contains('has-word-pronunciation') &&
      babaEl.dir !== 'rtl' &&
      babaPronEl?.dir === 'rtl' &&
      babaPronWords.length === 3 &&
      babaPronWords.every(s => s.classList.contains('is-rtl')) &&
      babaPronMask.includes('to left'),
      {
        isDataSwapped: view.isDataSwapped,
        hasWordPron: babaEl.classList.contains('has-word-pronunciation'),
        pronDir: babaPronEl?.dir,
        pronWordCount: babaPronWords.length,
        babaPronMask
      });

    // Now switch straight from swapped Arabic to swapped Korean (Cookie - NewJeans)
    const cookieLine = [
      {
        time: 0,
        end: 3,
        text: '내가 만든 쿠키',
        words: [
          { time: 0, end: 1.0, text: '내가 ' },
          { time: 1.0, end: 2.0, text: '만든 ' },
          { time: 2.0, end: 3.0, text: '쿠키' },
        ]
      }
    ];
    view.setLyrics(cookieLine, 1.2, 10, true);
    view.setAnnotations({
      pronunciations: ['nae ga man deun ku ki'],
      pronunciationWords: [null],
      wordPronunciations: [['nae ga', 'man deun', 'ku ki']],
      translations: [],
      hasPronunciation: true,
      hasTranslation: false,
    }, { showPronunciation: true, showTranslation: false, swapPronunciation: true });
    await wait(760);
    await frame();
    view.update(1.2, 10, true);
    await frame();
    const cookieEl = view.lineElements[0];
    const cookieMainWords = Array.from(cookieEl.querySelectorAll('.lyrics-main-text > .lyrics-emphasis > .lyrics-emphasis-row > .lyrics-word'));
    const cookieSubWords = Array.from(cookieEl.querySelectorAll('.lyrics-main-text > .lyrics-emphasis > .lyrics-word-pronunciation.is-visible'));
    const mainFontSize = parseFloat(getComputedStyle(cookieMainWords[0]).fontSize);
    const mainHeight = cookieMainWords[0].getBoundingClientRect().height;
    const mainAnimated = cookieMainWords[0].style.transform !== '' ||
      Array.from(cookieMainWords[0].querySelectorAll('.lyrics-char, .lyrics-char-motion')).some(el => el.style.transform !== '');
    check('Switching from swapped Arabic to swapped Korean gives romanization primary word animations without clipping and Korean words underneath',
      view.isDataSwapped === true &&
      cookieEl.classList.contains('has-word-pronunciation') &&
      cookieMainWords.map(el => el.textContent.trim()).join('|') === 'nae ga|man deun|ku ki' &&
      cookieSubWords.map(el => el.textContent.trim()).join('|') === '내가|만든|쿠키' &&
      mainHeight >= mainFontSize * 0.9 &&
      mainAnimated,
      {
        isDataSwapped: view.isDataSwapped,
        mainWords: cookieMainWords.map(el => el.textContent.trim()),
        subWords: cookieSubWords.map(el => el.textContent.trim()),
        mainFontSize,
        mainHeight,
        mainAnimated
      });

    return checks;
  } finally {
    view.resizeObserver.disconnect();
    view.clear();
  }
}

async function runElectron() {
  const { app, BrowserWindow, session } = require('electron');
  const profile = process.env.YOURLYRICS_PRON_PROFILE;
  if (!profile || !path.basename(profile).startsWith('yourlyrics-pron-')) {
    throw new Error('Missing disposable test profile');
  }
  for (const name of ['userData', 'sessionData', 'logs', 'crashDumps']) app.setPath(name, profile);
  app.commandLine.appendSwitch('disable-background-networking');
  app.commandLine.appendSwitch('disable-component-update');
  const deadline = setTimeout(() => { console.error('Pronunciation test timed out'); app.exit(2); }, 25000);
  try {
    await app.whenReady();
    const renderer = path.join(repo, 'src/renderer');
    const base = pathToFileURL(renderer + path.sep).href;
    const fixture = pathToFileURL(path.join(profile, 'fixture.html')).href;
    const assets = new Map();
    for (const [file, type] of [
      [path.join(renderer, 'lyrics/index.js'), 'text/javascript'],
      [path.join(renderer, 'lyrics/parsers.js'), 'text/javascript'],
      [path.join(renderer, 'styles/styles.css'), 'text/css'],
      ...['Regular', 'Medium', 'Bold', 'Heavy'].map(weight =>
        [path.join(repo, 'assets/fonts', `SF-Pro-Display-${weight}.otf`), 'font/otf']),
      [path.join(repo, 'assets/fonts/SF-Arabic.ttf'), 'font/ttf']
    ]) assets.set(pathToFileURL(file).href, { bytes: fs.readFileSync(file), type });
    assets.set(fixture, { type: 'text/html', bytes: `<!doctype html><html><head>
      <meta charset="utf-8"><base href="${base}"><link rel="stylesheet" href="styles/styles.css">
      </head><body><div class="lyrics"><div class="lyrics-mask"><div class="lyrics-track"></div></div></div></body></html>` });
    const isolated = session.fromPartition(`lyrics-pron-${process.pid}`, { cache: false });
    isolated.webRequest.onBeforeRequest((details, callback) => {
      callback({ cancel: !assets.has(details.url) });
    });
    isolated.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    isolated.protocol.handle('file', request => {
      const asset = assets.get(request.url);
      return asset ? new Response(asset.bytes, { headers: { 'content-type': asset.type } }) :
        new Response('Not a test asset', { status: 403 });
    });
    const win = new BrowserWindow({ show: false, width: 1000, height: 800, useContentSize: true,
      webPreferences: { session: isolated, nodeIntegration: false, contextIsolation: true,
        sandbox: true, backgroundThrottling: false } });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    await win.loadURL(fixture);
    const results = await win.webContents.executeJavaScript(
      `(${checkPronunciation.toString()})(${JSON.stringify(base + 'lyrics/index.js')})`
    );
    for (const result of results) console.log(JSON.stringify(result));
    const failures = results.filter(result => !result.ok);
    console.log(`${results.length - failures.length} passed; ${failures.length} failed`);
    win.destroy();
    app.exit(failures.length ? 1 : 0);
  } finally {
    clearTimeout(deadline);
  }
}

if (process.versions.electron) {
  runElectron().catch(error => { console.error(error); require('electron').app.exit(2); });
} else {
  const { spawnSync } = require('node:child_process');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'yourlyrics-pron-'));
  try {
    const env = { ...process.env, YOURLYRICS_PRON_PROFILE: profile };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.NODE_OPTIONS;
    const result = spawnSync(require('electron'), [__filename], {
      env, stdio: 'inherit', timeout: 30000, killSignal: 'SIGKILL'
    });
    if (result.error) console.error(result.error);
    process.exitCode = result.status ?? 2;
  } finally {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}
