(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.HSKStore = api;
    if (!root.hskStore) {
      root.hskStore = api.createStore();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const initialState = Object.freeze({
    subject: 'hsk',
    hskLevel: '5',
    jlptLevel: 'N2',
    uiLang: 'ko',
    navMode: 'quiz',
    quizMode: 'vocab',
    difficulty: '중',
    questionCount: 5,
    apiMode: 'static',
    srsSummary: {
      mastered: 0,
      review: 0,
      newCount: 0
    },
    timer: {
      limit: 60,
      remaining: 60,
      expired: false,
      mode: 'vocab'
    }
  });

  function cloneState(base) {
    return {
      subject: base.subject,
      hskLevel: base.hskLevel,
      jlptLevel: base.jlptLevel,
      uiLang: base.uiLang,
      navMode: base.navMode,
      quizMode: base.quizMode,
      difficulty: base.difficulty,
      questionCount: base.questionCount,
      apiMode: base.apiMode,
      srsSummary: Object.assign({}, base.srsSummary || { mastered: 0, review: 0, newCount: 0 }),
      timer: Object.assign({}, base.timer || { limit: 60, remaining: 60, expired: false, mode: 'vocab' })
    };
  }

  function reducer(state, action) {
    const current = state ? cloneState(state) : cloneState(initialState);
    if (!action || typeof action !== 'object') return current;

    switch (action.type) {
      case 'SET_SUBJECT': {
        const nextSubject = typeof action.payload === 'string'
          ? action.payload
          : (action.payload && action.payload.subject) || current.subject;
        return Object.assign({}, current, { subject: String(nextSubject).toLowerCase() });
      }
      case 'SET_LEVEL': {
        const p = action.payload;
        if (typeof p === 'string') {
          if (/^N[1-5]$/i.test(p)) {
            return Object.assign({}, current, { jlptLevel: p.toUpperCase() });
          }
          return Object.assign({}, current, { hskLevel: String(p) });
        }
        if (p && typeof p === 'object') {
          const subj = String(p.subject || current.subject).toLowerCase();
          if (subj === 'jlpt' && p.level) {
            return Object.assign({}, current, { jlptLevel: String(p.level).toUpperCase() });
          }
          if (p.level) {
            return Object.assign({}, current, { hskLevel: String(p.level) });
          }
        }
        return current;
      }
      case 'SET_UI_LANG': {
        const nextUiLang = typeof action.payload === 'string'
          ? action.payload
          : (action.payload && action.payload.uiLang) || current.uiLang;
        return Object.assign({}, current, { uiLang: String(nextUiLang).toLowerCase() });
      }
      case 'SET_NAV_MODE': {
        const nextNav = typeof action.payload === 'string'
          ? action.payload
          : (action.payload && action.payload.navMode) || current.navMode;
        return Object.assign({}, current, { navMode: String(nextNav).toLowerCase() });
      }
      case 'SET_QUIZ_CONFIG': {
        const p = (action.payload && typeof action.payload === 'object') ? action.payload : {};
        return Object.assign({}, current, {
          quizMode: p.quizMode !== undefined ? p.quizMode : (p.mode !== undefined ? p.mode : current.quizMode),
          difficulty: p.difficulty !== undefined ? p.difficulty : (p.diff !== undefined ? p.diff : current.difficulty),
          questionCount: p.questionCount !== undefined ? p.questionCount : (p.count !== undefined ? p.count : current.questionCount)
        });
      }
      case 'SET_API_MODE': {
        const modeVal = typeof action.payload === 'string'
          ? action.payload
          : (action.payload && action.payload.apiMode) || current.apiMode;
        return Object.assign({}, current, { apiMode: modeVal === 'rest' ? 'rest' : 'static' });
      }
      case 'SET_SRS_SUMMARY': {
        const p = (action.payload && typeof action.payload === 'object') ? action.payload : {};
        return Object.assign({}, current, {
          srsSummary: {
            mastered: Number(p.mastered !== undefined ? p.mastered : current.srsSummary.mastered) || 0,
            review: Number(p.review !== undefined ? p.review : current.srsSummary.review) || 0,
            newCount: Number(p.newCount !== undefined ? p.newCount : current.srsSummary.newCount) || 0
          }
        });
      }
      case 'SET_TIMER': {
        const p = (action.payload && typeof action.payload === 'object') ? action.payload : {};
        return Object.assign({}, current, {
          timer: Object.assign({}, current.timer, p)
        });
      }
      case 'RESET_STATE': {
        return cloneState(initialState);
      }
      default:
        return current;
    }
  }

  function createStore(preloadedState) {
    let state = preloadedState
      ? Object.assign(cloneState(initialState), preloadedState)
      : cloneState(initialState);
    const listeners = new Set();

    function getState() {
      return cloneState(state);
    }

    function dispatch(action) {
      const prevState = state;
      state = reducer(prevState, action);
      listeners.forEach((listener) => {
        try {
          listener(getState(), prevState, action);
        } catch (err) {
          if (typeof console !== 'undefined' && typeof console.error === 'function') {
            console.error('[HSKStore] listener error:', err);
          }
        }
      });
      return action;
    }

    function subscribe(listener) {
      if (typeof listener !== 'function') {
        throw new TypeError('Store listener must be a function.');
      }
      listeners.add(listener);
      return function unsubscribe() {
        listeners.delete(listener);
      };
    }

    function reset() {
      return dispatch({ type: 'RESET_STATE' });
    }

    return {
      getState: getState,
      dispatch: dispatch,
      subscribe: subscribe,
      reset: reset
    };
  }

  return {
    initialState: initialState,
    reducer: reducer,
    createStore: createStore
  };
});
