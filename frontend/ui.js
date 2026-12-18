(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.HSKDomUI = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MODE_TIME_LIMIT_MAP = {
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

  function getQuestionTimeLimit(mode) {
    const key = String(mode || 'vocab').trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(MODE_TIME_LIMIT_MAP, key)) {
      return MODE_TIME_LIMIT_MAP[key];
    }
    if (mode === '하') return 30;
    if (mode === '중') return 60;
    if (mode === '상') return 300;
    return 30;
  }

  function syncStateAttributes(doc, state) {
    if (!doc || !doc.body || !state) return;
    const body = doc.body;
    const subject = String(state.subject || 'hsk').toLowerCase();
    const uiLang = String(state.uiLang || 'ko').toLowerCase();
    const apiMode = state.apiMode === 'rest' ? 'rest' : 'static';

    if (typeof body.setAttribute === 'function') {
      body.setAttribute('data-subject', subject);
      body.setAttribute('data-ui-lang', uiLang);
      body.setAttribute('data-api-mode', apiMode);
      if (state.navMode) {
        body.setAttribute('data-nav-mode', String(state.navMode));
      }
      const level = subject === 'jlpt'
        ? (state.jlptLevel || 'N2')
        : (subject === 'hsk' ? (state.hskLevel || '5') : 'ielts');
      body.setAttribute('data-level', String(level));
    }

    if (typeof doc.getElementById === 'function') {
      const apiBadge = doc.getElementById('arch-api-badge');
      if (apiBadge) {
        apiBadge.textContent = apiMode === 'rest' ? 'REST API Connected' : 'Static Bundle Mode';
      }
    }
  }

  function bindStoreToDom(store, doc) {
    if (!store || typeof store.getState !== 'function' || typeof store.subscribe !== 'function') {
      throw new TypeError('bindStoreToDom requires a valid store with getState and subscribe.');
    }
    const targetDoc = doc || (typeof document !== 'undefined' ? document : null);
    syncStateAttributes(targetDoc, store.getState());
    return store.subscribe(function (nextState) {
      syncStateAttributes(targetDoc, nextState);
    });
  }

  return {
    getQuestionTimeLimit: getQuestionTimeLimit,
    syncStateAttributes: syncStateAttributes,
    bindStoreToDom: bindStoreToDom
  };
});
