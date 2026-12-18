(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.HSKApiClient = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const MODE_TIMER_SECONDS = {
    reading: 300,
    grammar: 60,
    cloze: 60,
    vocab: 30,
    colloc: 30,
    listening: 30,
    chengyu: 30,
    idioms: 30,
    dictation: 30,
    ox: 30,
    mixed: 30
  };

  const DICTATION_THRESHOLDS = {
    '하': 70.0,
    '중': 75.0,
    '상': 80.0
  };

  let activeApiMode = 'static';

  function getQuestionTimeLimit(mode) {
    const key = String(mode || 'vocab').trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(MODE_TIMER_SECONDS, key)) {
      return MODE_TIMER_SECONDS[key];
    }
    if (mode === '하') return 30;
    if (mode === '중') return 60;
    if (mode === '상') return 300;
    return 30;
  }

  function isHttpOrigin() {
    try {
      if (typeof window === 'undefined' || !window.location || !window.location.protocol) {
        return false;
      }
      return /^https?:$/i.test(window.location.protocol);
    } catch (e) {
      return false;
    }
  }

  function canUseFetch() {
    return typeof fetch === 'function' && isHttpOrigin();
  }

  function getAppData(explicitData) {
    if (explicitData && typeof explicitData === 'object') return explicitData;
    if (root && root.APP_DATA && typeof root.APP_DATA === 'object') return root.APP_DATA;
    if (typeof window !== 'undefined' && window.APP_DATA) return window.APP_DATA;
    return { hsk: {}, ielts: {}, jlpt: {}, hskLevels: {}, jlptLevels: {} };
  }

  function resolveSubjectDataset(appData, subject, level) {
    const subj = String(subject || 'hsk').toLowerCase();
    if (subj === 'hsk') {
      const lv = String(level || '5');
      const lvData = (appData.hskLevels && appData.hskLevels[lv]) || (lv === '5' ? appData.hsk : null) || {};
      const cloned = Object.assign({}, lvData);
      if ((!cloned.ox || cloned.ox.length === 0) && appData.hsk && Array.isArray(appData.hsk.ox)) {
        cloned.ox = appData.hsk.ox;
      }
      return { subject: subj, level: lv, dataset: cloned };
    }
    if (subj === 'jlpt') {
      const lv = String(level || 'N2').toUpperCase();
      const lvData = (appData.jlptLevels && appData.jlptLevels[lv]) || appData.jlpt || {};
      const cloned = Object.assign({}, lvData);
      cloned.idioms = cloned.idioms || cloned.chengyu || [];
      cloned.chengyu = cloned.idioms;
      if ((!cloned.ox || cloned.ox.length === 0) && appData.jlpt && Array.isArray(appData.jlpt.ox)) {
        cloned.ox = appData.jlpt.ox;
      }
      return { subject: subj, level: lv, dataset: cloned };
    }
    const ielts = Object.assign({}, appData.ielts || {});
    ielts.chengyu = ielts.idioms || ielts.chengyu || [];
    return { subject: 'ielts', level: 'ielts', dataset: ielts };
  }

  function buildItemKey(subject, level, item) {
    const mainId = item.id || item.word || item.chengyu || item.idiom ||
      (item.question ? String(item.question).slice(0, 18) : '') ||
      (item.sentence ? String(item.sentence).slice(0, 18) : '');
    if (subject === 'hsk') {
      return level === '5' ? `hsk_${mainId}` : `hsk${level}_${mainId}`;
    }
    if (subject === 'jlpt') {
      return `jlpt_${level}_${mainId}`;
    }
    return `${subject}_${mainId}`;
  }

  function shuffleArray(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function computeLocalStats(appData) {
    const data = getAppData(appData);
    const countModes = (obj, modes) => {
      const out = {};
      modes.forEach((m) => {
        out[m] = Array.isArray(obj && obj[m]) ? obj[m].length : 0;
      });
      return out;
    };
    const hskModes = ['vocab', 'colloc', 'chengyu', 'cloze', 'grammar', 'listening', 'dictation', 'reading', 'ox'];
    const commonModes = ['vocab', 'listening', 'idioms', 'cloze', 'grammar', 'dictation', 'reading', 'ox'];
    const hskLevels = {};
    Object.keys(data.hskLevels || {}).forEach((lv) => {
      hskLevels[lv] = countModes(data.hskLevels[lv], hskModes);
    });
    const jlptLevels = {};
    Object.keys(data.jlptLevels || {}).forEach((lv) => {
      jlptLevels[lv] = countModes(data.jlptLevels[lv], commonModes);
    });
    return {
      ok: true,
      mode: 'static',
      hsk: countModes(data.hsk || hskLevels['5'] || {}, hskModes),
      ielts: countModes(data.ielts || {}, commonModes),
      jlpt: countModes(data.jlpt || jlptLevels.N2 || {}, commonModes),
      hskLevels: hskLevels,
      jlptLevels: jlptLevels
    };
  }

  function computeLocalStudyItems(params, appData) {
    const p = params || {};
    const subject = String(p.subject || 'hsk').toLowerCase();
    const mode = String(p.mode || 'vocab').toLowerCase();
    const diff = String(p.diff || 'all');
    const data = getAppData(appData);
    const resolved = resolveSubjectDataset(data, subject, p.level);
    let items = [];

    if (mode === 'mixed') {
      ['vocab', 'listening', 'chengyu', 'cloze', 'reading', 'grammar', 'dictation', 'ox'].forEach((subM) => {
        const key = ((subject === 'ielts' || subject === 'jlpt') && subM === 'chengyu') ? 'idioms' : subM;
        const arr = resolved.dataset[key];
        if (Array.isArray(arr)) items = items.concat(arr);
      });
    } else {
      let key = mode;
      if ((subject === 'ielts' || subject === 'jlpt') && mode === 'chengyu') key = 'idioms';
      else if (subject === 'hsk' && mode === 'idioms') key = 'chengyu';
      items = Array.isArray(resolved.dataset[key]) ? resolved.dataset[key].slice() : [];
    }

    if (diff && diff !== 'all') {
      items = items.filter((it) => it && it.difficulty === diff);
    }

    return {
      ok: true,
      subject: resolved.subject,
      level: resolved.level,
      mode: mode,
      diff: diff,
      count: items.length,
      items: items
    };
  }

  function generateLocalQuiz(payload, appData) {
    const p = payload || {};
    const subject = String(p.subject || 'hsk').toLowerCase();
    const mode = String(p.mode || 'vocab').toLowerCase();
    const diff = String(p.diff || 'all');
    const mastery = (p.mastery && typeof p.mastery === 'object') ? p.mastery : {};
    const requestedCount = mode === 'ox' ? 15 : (p.count !== undefined ? p.count : 5);
    const resolved = resolveSubjectDataset(getAppData(appData), subject, p.level);
    const ds = resolved.dataset;

    const poolEntries = [];
    const collect = (mName) => {
      const dsKey = ((subject === 'ielts' || subject === 'jlpt') && mName === 'chengyu') ? 'idioms' : mName;
      const arr = Array.isArray(ds[dsKey]) ? ds[dsKey] : [];
      arr.forEach((it) => poolEntries.push({ mode: mName, item: it, pool: arr }));
    };

    if (mode === 'mixed') {
      ['vocab', 'listening', 'chengyu', 'cloze', 'reading', 'grammar', 'dictation', 'ox'].forEach(collect);
    } else {
      collect(mode);
    }

    const tier1 = diff === 'all' ? poolEntries : poolEntries.filter((e) => e.item.difficulty === diff);
    const tier2 = diff === 'all' ? [] : poolEntries.filter((e) => e.item.difficulty !== diff && (diff === '중' ? (e.item.difficulty === '하' || e.item.difficulty === '상') : e.item.difficulty === '중'));
    const tier3 = diff === 'all' ? [] : poolEntries.filter((e) => !tier1.includes(e) && !tier2.includes(e));

    const reviews = [];
    const fresh = [];
    const mastered = [];
    const seen = new Set();

    [tier1, tier2, tier3].forEach((tier) => {
      const tRev = [];
      const tFresh = [];
      const tMast = [];
      tier.forEach((entry) => {
        const key = buildItemKey(resolved.subject, resolved.level, entry.item);
        if (seen.has(key)) return;
        seen.add(key);
        const rec = mastery[key] || (entry.item.id !== undefined ? mastery[String(entry.item.id)] : null);
        const status = rec && rec.status ? String(rec.status).toLowerCase() : 'new';
        const tagged = { entry: entry, key: key, status: status };
        if (status === 'review') tRev.push(tagged);
        else if (status === 'mastered') tMast.push(tagged);
        else tFresh.push(tagged);
      });
      reviews.push.apply(reviews, shuffleArray(tRev));
      fresh.push.apply(fresh, shuffleArray(tFresh));
      mastered.push.apply(mastered, shuffleArray(tMast));
    });

    let candidates = reviews.map((c) => Object.assign({ isReview: true }, c))
      .concat(fresh.map((c) => Object.assign({ isReview: false }, c)));

    const need = requestedCount === 'all' ? poolEntries.length : Number(requestedCount);
    if (candidates.length < need) {
      candidates = candidates.concat(mastered.map((c) => Object.assign({ isReview: false }, c)));
    }

    const picked = candidates.slice(0, need);
    const questions = picked.map((c) => {
      const item = c.entry.item;
      const m = c.entry.mode;
      if (m === 'ox') {
        const ans = String(item.answer || 'O').trim().toUpperCase() === 'X' ? 'X' : 'O';
        return {
          itemKey: c.key,
          type: 'ox',
          isReview: c.isReview,
          difficulty: item.difficulty || diff,
          category: item.category || 'OX 퀴즈',
          chinese: item.question || '',
          options: ['O', 'X'],
          answer: ans,
          detail: item.explanation || ''
        };
      }
      return {
        itemKey: c.key,
        type: m,
        isReview: c.isReview,
        difficulty: item.difficulty || diff,
        category: item.category || m,
        chinese: item.word || item.chengyu || item.idiom || item.question || item.sentence || '',
        pinyin: item.pinyin || '',
        options: Array.isArray(item.options) ? shuffleArray(item.options) : [],
        answer: item.answer !== undefined ? item.answer : (item.meaning || item.sentence || ''),
        detail: item.explanation || item.tip || ''
      };
    });

    const revQs = questions.filter((q) => q.isReview);
    const otherQs = questions.filter((q) => !q.isReview);
    const finalQs = revQs.concat(otherQs);

    return {
      ok: true,
      subject: resolved.subject,
      level: resolved.level,
      mode: mode,
      diff: diff,
      sessionCount: finalQs.length,
      timerRule: {
        mode: mode,
        seconds: getQuestionTimeLimit(mode),
        unit: 'seconds',
        byDifficulty: { '하': 30, '중': 60, '상': 300 }
      },
      questions: finalQs
    };
  }

  function evaluateSrsLocal(payload) {
    const p = payload || {};
    const itemKey = String(p.itemKey || '').trim();
    if (!itemKey) {
      throw new Error('itemKey is required');
    }
    const isCorrect = Boolean(p.isCorrect);
    const prev = Object.assign({ correctCount: 0, wrongCount: 0, status: 'new' }, p.currentRecord || {});
    const prevStatus = ['new', 'review', 'mastered'].includes(prev.status) ? prev.status : 'new';
    const nextStatus = isCorrect ? 'mastered' : 'review';
    const record = {
      correctCount: Number(prev.correctCount || 0) + (isCorrect ? 1 : 0),
      wrongCount: Number(prev.wrongCount || 0) + (isCorrect ? 0 : 1),
      status: nextStatus,
      lastUpdated: Date.now()
    };
    const delta = { mastered: 0, review: 0, new: 0 };
    if (prevStatus !== nextStatus) {
      delta[prevStatus] -= 1;
      delta[nextStatus] += 1;
    }
    return {
      ok: true,
      itemKey: itemKey,
      record: record,
      summaryDelta: delta
    };
  }

  function scoreDictationLocal(payload) {
    const p = payload || {};
    const expected = String(p.expected || '');
    const spoken = String(p.spoken || '');
    const lang = String(p.lang || 'hsk').toLowerCase();
    const diff = String(p.difficulty || '하');
    const threshold = DICTATION_THRESHOLDS[diff] || 75.0;

    let tTokens;
    let sTokens;
    let normalizedExpected;
    let normalizedSpoken;

    if (lang === 'hsk' || lang === 'jlpt' || lang === 'zh' || lang === 'ja') {
      const stripPunct = (str) => str.replace(/[，。！？、；：“”‘’「」『』（）().,!?;:"'`~\-\s]+/g, '');
      const homophone = (ch) => {
        if (ch === '她' || ch === '它') return '他';
        if (ch === '地' || ch === '得') return '的';
        if (ch === '作') return '做';
        return ch;
      };
      normalizedExpected = Array.from(stripPunct(expected)).map(homophone).join('');
      normalizedSpoken = Array.from(stripPunct(spoken)).map(homophone).join('');
      tTokens = Array.from(normalizedExpected);
      sTokens = Array.from(normalizedSpoken);
    } else {
      const expand = (s) => s
        .replace(/’/g, "'")
        .replace(/\bdon't\b/gi, 'do not')
        .replace(/\bdoesn't\b/gi, 'does not')
        .replace(/\bdidn't\b/gi, 'did not')
        .replace(/\bwon't\b/gi, 'will not')
        .replace(/\bcan't\b/gi, 'cannot')
        .replace(/\bit's\b/gi, 'it is')
        .replace(/\bi'm\b/gi, 'i am')
        .replace(/\bthey're\b/gi, 'they are')
        .replace(/\bwe're\b/gi, 'we are')
        .replace(/\byou're\b/gi, 'you are');
      const enMap = { colour: 'color', favourite: 'favorite', travelling: 'traveling', practise: 'practice', programme: 'program', organisation: 'organization' };
      const tok = (str) => expand(str).replace(/-/g, ' ').trim().split(/\s+/).filter(Boolean)
        .map((w) => w.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '').toLowerCase())
        .filter(Boolean)
        .map((w) => enMap[w] || w);
      tTokens = tok(expected);
      sTokens = tok(spoken);
      normalizedExpected = tTokens.join(' ');
      normalizedSpoken = sTokens.join(' ');
    }

    const n = tTokens.length;
    const m = sTokens.length;
    const dp = new Array(m + 1).fill(0);
    for (let i = 1; i <= n; i++) {
      let prev = 0;
      for (let j = 1; j <= m; j++) {
        const tmp = dp[j];
        if (tTokens[i - 1] === sTokens[j - 1]) dp[j] = prev + 1;
        else if (dp[j - 1] > dp[j]) dp[j] = dp[j - 1];
        prev = tmp;
      }
    }
    const lcs = dp[m];
    const denom = Math.max(n, m, 1);
    const similarity = (n === 0 && m === 0) ? 0.0 : Math.round((lcs / denom) * 10000) / 100;
    return {
      ok: true,
      similarity: similarity,
      threshold: threshold,
      passed: similarity >= threshold,
      normalizedExpected: normalizedExpected,
      normalizedSpoken: normalizedSpoken
    };
  }

  async function tryFetchJson(url, options) {
    if (!canUseFetch()) return null;
    try {
      const res = await fetch(url, options);
      if (!res || !res.ok) return null;
      const contentType = res.headers && typeof res.headers.get === 'function'
        ? (res.headers.get('content-type') || '')
        : '';
      if (contentType && !contentType.includes('json')) return null;
      const json = await res.json();
      return (json && typeof json === 'object') ? json : null;
    } catch (e) {
      return null;
    }
  }

  async function checkHealth() {
    const remote = await tryFetchJson('/api/health', { method: 'GET' });
    if (remote && remote.ok === true && remote.service === 'hsk5-study-api') {
      activeApiMode = 'rest';
      return Object.assign({ mode: 'rest' }, remote);
    }
    activeApiMode = 'static';
    return {
      ok: true,
      mode: 'static',
      service: 'hsk5-study-static',
      version: '2.0.0',
      subjects: ['hsk', 'ielts', 'jlpt']
    };
  }

  async function fetchStats(appData) {
    if (activeApiMode === 'rest' || canUseFetch()) {
      const remote = await tryFetchJson('/api/study/stats', { method: 'GET' });
      if (remote && remote.hsk && remote.ielts) {
        activeApiMode = 'rest';
        return Object.assign({ ok: true, mode: 'rest' }, remote);
      }
    }
    activeApiMode = 'static';
    return computeLocalStats(appData);
  }

  async function fetchStudyItems(params, appData) {
    const p = params || {};
    const subject = String(p.subject || 'hsk').toLowerCase();
    const level = p.level ? String(p.level) : (subject === 'hsk' ? '5' : (subject === 'jlpt' ? 'N2' : 'ielts'));
    const mode = String(p.mode || 'vocab').toLowerCase();
    const diff = String(p.diff || 'all');

    if (activeApiMode === 'rest' || canUseFetch()) {
      const qs = `subject=${encodeURIComponent(subject)}&level=${encodeURIComponent(level)}&mode=${encodeURIComponent(mode)}&diff=${encodeURIComponent(diff)}`;
      const remote = await tryFetchJson(`/api/study/items?${qs}`, { method: 'GET' });
      if (remote && Array.isArray(remote.items)) {
        activeApiMode = 'rest';
        return remote;
      }
    }
    return computeLocalStudyItems({ subject: subject, level: level, mode: mode, diff: diff }, appData);
  }

  async function generateQuiz(payload, appData) {
    if (activeApiMode === 'rest') {
      const remote = await tryFetchJson('/api/quiz/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload || {})
      });
      if (remote && remote.ok && Array.isArray(remote.questions)) {
        return remote;
      }
    }
    return generateLocalQuiz(payload, appData);
  }

  async function evaluateSrs(payload) {
    if (activeApiMode === 'rest') {
      const remote = await tryFetchJson('/api/srs/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload || {})
      });
      if (remote && remote.ok && remote.record) {
        return remote;
      }
    }
    return evaluateSrsLocal(payload);
  }

  async function scoreDictation(payload) {
    if (activeApiMode === 'rest') {
      const remote = await tryFetchJson('/api/dictation/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload || {})
      });
      if (remote && remote.ok && typeof remote.similarity === 'number') {
        return remote;
      }
    }
    return scoreDictationLocal(payload);
  }

  return {
    getApiMode: function () { return activeApiMode; },
    getQuestionTimeLimit: getQuestionTimeLimit,
    checkHealth: checkHealth,
    fetchStats: fetchStats,
    fetchStudyItems: fetchStudyItems,
    generateQuiz: generateQuiz,
    evaluateSrs: evaluateSrs,
    scoreDictation: scoreDictation,
    _local: {
      computeLocalStats: computeLocalStats,
      computeLocalStudyItems: computeLocalStudyItems,
      generateLocalQuiz: generateLocalQuiz,
      evaluateSrsLocal: evaluateSrsLocal,
      scoreDictationLocal: scoreDictationLocal
    }
  };
});
