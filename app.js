// HSK 5급 & IELTS 다국어 스마트 웹 퀴즈 & TTS 발음 엔진 + 학습 기록 관리 + 상/중/하 난이도 + 오답 반복(SRS) 시스템

document.addEventListener("DOMContentLoaded", () => {
  // 데이터 저장소
  let currentLanguage = "hsk"; // "hsk" | "ielts" | "jlpt"
  let currentHskLevel = localStorage.getItem("preferred_hsk_level") || "5";
  let currentJlptLevel = localStorage.getItem("preferred_jlpt_level") || "N2";
  let hskLevelsData = (typeof window !== "undefined" && (window.APP_DATA?.hskLevels || window.HSK_LEVELS_DATA)) || null;
  let jlptLevelsData = (typeof window !== "undefined" && (window.APP_DATA?.jlptLevels || window.JLPT_LEVELS_DATA)) || null;

  let hskData = { vocab: [], colloc: [], chengyu: [], cloze: [], grammar: [], listening: [], dictation: [], reading: [], ox: [] };
  let ieltsData = { vocab: [], listening: [], idioms: [], cloze: [], grammar: [], dictation: [], reading: [], ox: [] };
  let jlptData = { vocab: [], listening: [], idioms: [], chengyu: [], cloze: [], grammar: [], dictation: [], reading: [], ox: [] };

  // 앱 상태
  let currentMode = "vocab";
  let currentDifficulty = "중"; // 하, 중, 상
  let questionCount = 5;
  let questions = [];
  let currentIndex = 0;
  let score = 0;
  let answered = false;
  let autoTTS = true;
  let ttsSpeed = 1.0;
  let currentSpeechText = "";
  let currentExampleSpeechText = "";

  // 음성 엔진 및 타이머/세션 관리 (Web Speech API 비동기 충돌 방지)
  let availableVoices = [];
  let selectedVoice = null;
  let speechSessionId = 0;
  let autoTtsTimer = null;

  // 듣기 모드 전용 플레이어 상태 (구간 재생 및 일시정지)
  let listeningSegments = [];
  let currentSegmentIdx = 0;
  let isListeningPlaying = false;
  let isListeningPaused = false;
  let dialogueTimer = null;

  // 딕테이션(말하기) 음성 인식 상태
  let speechRecognition = null;
  let isRecordingDictation = false;
  let dictationFinalTranscript = "";

  // 문제별 카운트다운 타이머 및 제한시간 초과 힌트 상태 (하: 30초, 중: 1분(60초), 상: 5분(300초))
  const TIME_LIMIT_MAP = { "하": 30, "중": 60, "상": 300 };
  let questionTimerInterval = null;
  let questionTimeLimit = 60;
  let questionRemainingSeconds = 60;
  let questionTimerExpired = false;

  function getQuestionTimeLimit(diff) {
    const d = diff || currentDifficulty || "중";
    return TIME_LIMIT_MAP[d] || 60;
  }

  function formatTimerMMSS(seconds) {
    const s = Math.max(0, Math.floor(seconds || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  // 사용자별 독립적인 데이터 저장을 위한 키 생성 함수
  function getStorageKey() {
    const user = localStorage.getItem("loggedInUser") || "guest";
    return "polyglot_quiz_history_" + user;
  }

  function getMasteryKey() {
    const user = localStorage.getItem("loggedInUser") || "guest";
    return "polyglot_quiz_mastery_" + user;
  }

  // UI 언어 상태 (기본값: 한국어, localStorage에 저장)
  let currentUiLang = localStorage.getItem("preferred_ui_lang") || "ko";

  // 공부 모드(플래시카드) 상태
  let activeNavTab = "quiz"; // "study" | "quiz"
  let studyCategory = "vocab"; // "vocab" | "chengyu" | "grammar"
  let studyDifficulty = "all"; // "all" | "하" | "중" | "상"
  let studyItems = [];
  let studyCurrentIndex = 0;
  let isCardFlipped = false;
  let studyAutoplayTimer = null;
  let isStudyAutoplay = false;

  // DOM 요소 캐싱
  const langHskBtn = document.getElementById("lang-hsk-btn");
  const langIeltsBtn = document.getElementById("lang-ielts-btn");
  const langJlptBtn = document.getElementById("lang-jlpt-btn");
  const logoBadge = document.getElementById("logo-badge");
  const appTitle = document.getElementById("app-title");
  const introTitle = document.getElementById("intro-title");
  const introDesc = document.getElementById("intro-desc");

  // UI 언어 전환 요소 캐싱
  const uiLangTabs = document.querySelectorAll(".ui-lang-tab");
  const tabHskText = document.getElementById("tab-hsk-text");
  const tabIeltsText = document.getElementById("tab-ielts-text");
  const tabJlptText = document.getElementById("tab-jlpt-text");
  const userGreeting = document.getElementById("user-greeting");
  const logoutBtn = document.getElementById("logout-btn");
  const autoTtsLabel = document.getElementById("auto-tts-label");
  const ttsToggleWrap = document.getElementById("tts-toggle-wrap");
  const optSpeedSlow = document.getElementById("opt-speed-slow");
  const optSpeedNormal = document.getElementById("opt-speed-normal");
  const optSpeedFast = document.getElementById("opt-speed-fast");
  const optSpeedVFast = document.getElementById("opt-speed-vfast");

  // SRS 진도 현황 요소
  const srsTitle = document.getElementById("srs-title");
  const srsSubtitle = document.getElementById("srs-subtitle");
  const srsMasteredCount = document.getElementById("srs-mastered-count");
  const srsReviewCount = document.getElementById("srs-review-count");
  const srsNewCount = document.getElementById("srs-new-count");
  const srsMasteredLabel = document.getElementById("srs-mastered-label");
  const srsReviewLabel = document.getElementById("srs-review-label");
  const srsNewLabel = document.getElementById("srs-new-label");
  const resetProgressBtn = document.getElementById("reset-progress-btn");
  const questionSrsBadge = document.getElementById("question-srs-badge");

  const sectionModeTitle = document.getElementById("section-mode-title");
  const sectionCountTitle = document.getElementById("section-count-title");
  const sectionDiffTitle = document.getElementById("section-diff-title");

  const countBtn5 = document.getElementById("count-btn-5");
  const countBtn10 = document.getElementById("count-btn-10");
  const countBtn15 = document.getElementById("count-btn-15");
  const countBtnAll = document.getElementById("count-btn-all");

  const setupView = document.getElementById("setup-view");
  const quizView = document.getElementById("quiz-view");
  const resultView = document.getElementById("result-view");
  const studyView = document.getElementById("study-view");
  const resourcesView = document.getElementById("resources-view");

  // 공부 모드 관련 DOM 캐싱
  const mainModeNav = document.getElementById("main-mode-nav");
  const hskLevelBar = document.getElementById("hsk-level-bar");
  const hskLevelTabs = document.querySelectorAll(".hsk-level-tab:not(.jlpt-level-tab)");
  const tierLabelElem = document.getElementById("tier-label-elem");
  const tierLabelInter = document.getElementById("tier-label-inter");
  const tierLabelAdv = document.getElementById("tier-label-adv");
  const jlptLevelBar = document.getElementById("jlpt-level-bar");
  const jlptLevelTabs = document.querySelectorAll(".jlpt-level-tab");
  const jlptTierElem = document.getElementById("jlpt-tier-elem");
  const jlptTierInter = document.getElementById("jlpt-tier-inter");
  const jlptTierAdv = document.getElementById("jlpt-tier-adv");

  const navModeStudy = document.getElementById("nav-mode-study");
  const navModeQuiz = document.getElementById("nav-mode-quiz");
  const navModeResources = document.getElementById("nav-mode-resources");
  const navModeStudyText = document.getElementById("nav-mode-study-text");
  const navModeQuizText = document.getElementById("nav-mode-quiz-text");
  const navModeResourcesText = document.getElementById("nav-mode-resources-text");
  const resultResourcesBtn = document.getElementById("result-resources-btn");

  // 추천 유튜브 강의 화면 DOM 캐싱
  const resourcesHeroTitle = document.getElementById("resources-hero-title");
  const resourcesHeroDesc = document.getElementById("resources-hero-desc");
  const resourcesCountBadge = document.getElementById("resources-count-badge");
  const resourcesHsk30Banner = document.getElementById("resources-hsk30-banner");
  const resourcesHsk30BannerText = document.getElementById("resources-hsk30-banner-text");
  const resourcesCatNav = document.getElementById("resources-cat-nav");
  const resourcesCatBtns = document.querySelectorAll(".resources-cat-btn");
  const resourcesSearchInput = document.getElementById("resources-search-input");
  const resourcesGrid = document.getElementById("resources-grid");
  const resourcesEmpty = document.getElementById("resources-empty");
  const resourcesEmptyText = document.getElementById("resources-empty-text");
  const resourcesRoutineCard = document.getElementById("resources-routine-card");
  const resourcesRoutineTitle = document.getElementById("resources-routine-title");
  const resourcesRoutineSubtitle = document.getElementById("resources-routine-subtitle");
  const resourcesBridgeTitle = document.getElementById("resources-bridge-title");
  const resourcesBridgeDesc = document.getElementById("resources-bridge-desc");
  const resourcesGoStudyBtn = document.getElementById("resources-go-study-btn");
  const resourcesGoQuizBtn = document.getElementById("resources-go-quiz-btn");
  let activeResourceCategory = "all";
  let resourceSearchQuery = "";

  const studyCatVocab = document.getElementById("study-cat-vocab");
  const studyCatGrammar = document.getElementById("study-cat-grammar");
  const studyCatListening = document.getElementById("study-cat-listening");
  const studyCatChengyu = document.getElementById("study-cat-chengyu");
  const studyCatVocabText = document.getElementById("study-cat-vocab-text");
  const studyCatGrammarText = document.getElementById("study-cat-grammar-text");
  const studyCatListeningText = document.getElementById("study-cat-listening-text");
  const studyCatChengyuText = document.getElementById("study-cat-chengyu-text");
  const studyCatBtns = document.querySelectorAll(".study-cat-btn");
  const studyDiffFilters = document.querySelectorAll(".study-diff-filter");

  const studyItemCounter = document.getElementById("study-item-counter");
  const studyAutoplayBtn = document.getElementById("study-autoplay-btn");
  const studyAutoplayText = document.getElementById("study-autoplay-text");
  const studyShuffleBtn = document.getElementById("study-shuffle-btn");
  const studyShuffleText = document.getElementById("study-shuffle-text");

  const flashcard = document.getElementById("flashcard");
  const cardDiffBadge = document.getElementById("card-diff-badge");
  const cardCatBadge = document.getElementById("card-cat-badge");
  const cardFrontAudioBtn = document.getElementById("card-front-audio-btn");
  const cardBackAudioBtn = document.getElementById("card-back-audio-btn");
  const cardPrimaryText = document.getElementById("card-primary-text");
  const cardSecondaryText = document.getElementById("card-secondary-text");
  const cardPosBadge = document.getElementById("card-pos-badge");
  const cardFlipPromptText = document.getElementById("card-flip-prompt-text");
  const cardBackBadge = document.getElementById("card-back-badge");
  const cardFlipBackPromptText = document.getElementById("card-flip-back-prompt-text");

  const cardMeaningKo = document.getElementById("card-meaning-ko");
  const cardMeaningEn = document.getElementById("card-meaning-en");
  const cardMeaningZh = document.getElementById("card-meaning-zh");
  const cardExampleBox = document.getElementById("card-example-box");
  const cardExampleOrig = document.getElementById("card-example-orig");
  const cardExampleTrans = document.getElementById("card-example-trans");
  const cardGrammarBox = document.getElementById("card-grammar-box");
  const cardGrammarTitle = document.getElementById("card-grammar-title");
  const cardGrammarExp = document.getElementById("card-grammar-exp");

  const studyPrevBtn = document.getElementById("study-prev-btn");
  const studyFlipBtn = document.getElementById("study-flip-btn");
  const studyNextBtn = document.getElementById("study-next-btn");
  const studyPrevText = document.getElementById("study-prev-text");
  const studyFlipText = document.getElementById("study-flip-text");
  const studyNextText = document.getElementById("study-next-text");

  const bridgeTitle = document.getElementById("bridge-title");
  const bridgeDesc = document.getElementById("bridge-desc");
  const bridgeBtnText = document.getElementById("bridge-btn-text");
  const bridgeStartQuizBtn = document.getElementById("bridge-start-quiz-btn");

  const openHistoryBtn = document.getElementById("open-history-btn");
  const viewHistoryBtn = document.getElementById("view-history-btn");
  const historyModal = document.getElementById("history-modal");
  const historyModalTitle = document.getElementById("history-modal-title");
  const closeHistoryBtn = document.getElementById("close-history-btn");
  const clearHistoryBtn = document.getElementById("clear-history-btn");
  const historyList = document.getElementById("history-list");
  const statTotalCount = document.getElementById("stat-total-count");
  const statAvgScore = document.getElementById("stat-avg-score");
  const statPassCount = document.getElementById("stat-pass-count");
  const statTotalLabel = document.getElementById("stat-total-label");
  const statAvgLabel = document.getElementById("stat-avg-label");
  const statPassLabel = document.getElementById("stat-pass-label");
  const historyListHeaderTitle = document.getElementById("history-list-header-title");

  // 문제·해설 JSON 분리 업데이트 모달 DOM 캐싱
  const openJsonBtn = document.getElementById("open-json-btn");
  const jsonModal = document.getElementById("json-modal");
  const closeJsonBtn = document.getElementById("close-json-btn");
  const reloadJsonBtn = document.getElementById("reload-json-btn");
  const downloadTemplateBtn = document.getElementById("download-template-btn");
  const exportLevelJsonBtn = document.getElementById("export-level-json-btn");
  const jsonTargetLevel = document.getElementById("json-target-level");
  const jsonTargetMode = document.getElementById("json-target-mode");
  const jsonFileInput = document.getElementById("json-file-input");
  const jsonPasteInput = document.getElementById("json-paste-input");
  const clearCustomJsonBtn = document.getElementById("clear-custom-json-btn");
  const applyJsonBtn = document.getElementById("apply-json-btn");
  const jsonModalStatus = document.getElementById("json-modal-status");

  const autoTtsToggle = document.getElementById("auto-tts-toggle");
  const ttsSpeedSelect = document.getElementById("tts-speed");
  const ttsVoiceSelect = document.getElementById("tts-voice-select");

  const modeGrid = document.getElementById("mode-grid");
  const countBtns = document.querySelectorAll(".count-btn");
  const diffBtns = document.querySelectorAll(".diff-btn");
  const startBtn = document.getElementById("start-btn");

  const quizModeTag = document.getElementById("quiz-mode-tag");
  const quizDiffTag = document.getElementById("quiz-diff-tag");
  const progressText = document.getElementById("progress-text");
  const progressBarFill = document.getElementById("progress-bar-fill");
  const quizTimerBadge = document.getElementById("quiz-timer-badge");
  const timerDisplay = document.getElementById("timer-display");
  const timerBarFill = document.getElementById("timer-bar-fill");
  const timerHintBox = document.getElementById("timer-hint-box");
  const timerHintBadge = document.getElementById("timer-hint-badge");
  const timerHintLimitInfo = document.getElementById("timer-hint-limit-info");
  const timerHintContent = document.getElementById("timer-hint-content");
  const diffTimerEasy = document.getElementById("diff-timer-easy");
  const diffTimerMid = document.getElementById("diff-timer-mid");
  const diffTimerHard = document.getElementById("diff-timer-hard");
  const scoreLabel = document.getElementById("score-label");
  const currentScoreElem = document.getElementById("current-score");
  const quitBtn = document.getElementById("quit-btn");

  const questionCategory = document.getElementById("question-category");
  const ttsBtn = document.getElementById("tts-btn");
  const ttsBtnText = document.getElementById("tts-btn-text");

  // 듣기 플레이어 컨트롤러
  const listeningPlayerBox = document.getElementById("listening-player-box");
  const audioWavesWrap = document.getElementById("audio-waves-wrap");
  const listeningStatusText = document.getElementById("listening-status-text");
  const listeningSubtext = document.getElementById("listening-subtext");
  const listeningPlayPauseBtn = document.getElementById("listening-play-pause-btn");
  const playPauseIcon = document.getElementById("play-pause-icon");
  const playPauseLabel = document.getElementById("play-pause-label");
  const listeningRestartBtn = document.getElementById("listening-restart-btn");
  const listeningRestartLabel = document.getElementById("listening-restart-label");

  const standardQuestionBody = document.getElementById("standard-question-body");
  const mainChinese = document.getElementById("main-chinese");
  const mainPinyin = document.getElementById("main-pinyin");
  const subPrompt = document.getElementById("sub-prompt");
  const optionsList = document.getElementById("options-list");

  // 딕테이션(말하기/따라말하기) 컨트롤러
  const dictationBox = document.getElementById("dictation-box");
  const dictationListenBtn = document.getElementById("dictation-listen-btn");
  const dictationListenLabel = document.getElementById("dictation-listen-label");
  const dictationSlowBtn = document.getElementById("dictation-slow-btn");
  const dictationSlowLabel = document.getElementById("dictation-slow-label");
  const dictationHintBtn = document.getElementById("dictation-hint-btn");
  const dictationHintLabel = document.getElementById("dictation-hint-label");
  const dictationMeaningLine = document.getElementById("dictation-meaning-line");
  const dictationGuideLine = document.getElementById("dictation-guide-line");
  const dictationDiffChips = document.querySelectorAll(".dictation-diff-chip");
  const dictationHintBox = document.getElementById("dictation-hint-box");
  const dictationHintSentence = document.getElementById("dictation-hint-sentence");
  const dictationHintSub = document.getElementById("dictation-hint-sub");
  const dictationMicBtn = document.getElementById("dictation-mic-btn");
  const dictationMicIcon = document.getElementById("dictation-mic-icon");
  const dictationMicLabel = document.getElementById("dictation-mic-label");
  const dictationMicStatus = document.getElementById("dictation-mic-status");
  const dictationInput = document.getElementById("dictation-input");
  const dictationClearBtn = document.getElementById("dictation-clear-btn");
  const dictationSubmitBtn = document.getElementById("dictation-submit-btn");
  const dictationDiffCard = document.getElementById("dictation-diff-card");
  const dictationDiffTitle = document.getElementById("dictation-diff-title");
  const dictationAccuracyBadge = document.getElementById("dictation-accuracy-badge");
  const dictationTargetLabel = document.getElementById("dictation-target-label");
  const dictationDiffTarget = document.getElementById("dictation-diff-target");
  const dictationSpokenLabel = document.getElementById("dictation-spoken-label");
  const dictationDiffSpoken = document.getElementById("dictation-diff-spoken");
  const dictationDiagnosisLabel = document.getElementById("dictation-Diagnosis-label");
  const dictationDiffSummary = document.getElementById("dictation-diff-summary");

  // 장문 독해(Reading) 컨트롤러
  const readingBox = document.getElementById("reading-box");
  const readingDiffBar = document.getElementById("reading-diff-bar");
  const readingDiffBarLabel = document.getElementById("reading-diff-bar-label");
  const readingDiffChips = document.querySelectorAll(".reading-diff-chip");
  const readingTitleText = document.getElementById("reading-title-text");
  const readingLineBadge = document.getElementById("reading-line-badge");
  const readingLineNumBtn = document.getElementById("reading-line-num-btn");
  const readingLineNumLabel = document.getElementById("reading-line-num-label");
  const readingTtsBtn = document.getElementById("reading-tts-btn");
  const readingTtsLabel = document.getElementById("reading-tts-label");
  const readingPassageBody = document.getElementById("reading-passage-body");
  const readingQuestionBox = document.getElementById("reading-question-box");
  const readingQuestionPrompt = document.getElementById("reading-question-prompt");
  const readingQuestionText = document.getElementById("reading-question-text");
  let showLineNumbers = true;

  const explanationBox = document.getElementById("explanation-box");
  const feedbackBanner = document.getElementById("feedback-banner");
  const expCollocLabel = document.getElementById("exp-colloc-label");
  const expCollocVal = document.getElementById("exp-colloc-val");
  const expDetailLabel = document.getElementById("exp-detail-label");
  const expDetailVal = document.getElementById("exp-detail-val");

  const listeningTranscriptCard = document.getElementById("listening-transcript-card");
  const transcriptTitle = document.getElementById("transcript-title");
  const transcriptAudioBtnText = document.getElementById("transcript-audio-btn-text");
  const transcriptDialogueList = document.getElementById("transcript-dialogue-list");
  const transcriptQuestionBadge = document.getElementById("transcript-question-badge");
  const transcriptQuestionText = document.getElementById("transcript-question-text");
  const transcriptTranslation = document.getElementById("transcript-translation");
  const transcriptAudioBtn = document.getElementById("transcript-audio-btn");

  const standardExampleCard = document.getElementById("standard-example-card");
  const exampleCardTitle = document.getElementById("example-card-title");
  const expAudioBtn = document.getElementById("exp-audio-btn");
  const expAudioBtnText = document.getElementById("exp-audio-btn-text");
  const expExampleCn = document.getElementById("exp-example-cn");
  const expExampleKr = document.getElementById("exp-example-kr");
  const nextBtn = document.getElementById("next-btn");

  const resultTitle = document.getElementById("result-title");
  const finalScoreElem = document.getElementById("final-score");
  const finalTotalElem = document.getElementById("final-total");
  const scorePercentageElem = document.getElementById("score-percentage");
  const resultBadge = document.getElementById("result-badge");
  const resultDiffBadge = document.getElementById("result-diff-badge");
  const resultMessage = document.getElementById("result-message");
  const retryBtn = document.getElementById("retry-btn");
  const homeBtn = document.getElementById("home-btn");

  const footerText1 = document.getElementById("footer-text-1");
  const footerText2 = document.getElementById("footer-text-2");

  // Auth 화면 요소 캐싱
  const authTitle = document.getElementById("auth-title");
  const authDesc = document.getElementById("auth-desc");
  const authId = document.getElementById("auth-id");
  const authPw = document.getElementById("auth-pw");
  const loginBtn = document.getElementById("login-btn");
  const authNoAccText = document.getElementById("auth-no-acc-text");
  const goSignup = document.getElementById("go-signup");
  const signupId = document.getElementById("signup-id");
  const signupPw = document.getElementById("signup-pw");
  const signupPwConfirm = document.getElementById("signup-pw-confirm");
  const signupBtn = document.getElementById("signup-btn");
  const authHaveAccText = document.getElementById("auth-have-acc-text");
  const goLogin = document.getElementById("go-login");

  // ==========================================
  // 다국어 i18n 번역 사전 (한국어 / 중국어 / 영어 / 일본어)
  // ==========================================
  const I18N = {
    ko: {
      subjectHsk: "HSK 5급",
      subjectIelts: "IELTS 영어",
      subjectJlpt: "JLPT 일본어",
      greeting: (u) => `${u}님 반갑습니다!`,
      historyBtn: "📜 학습 기록",
      historyBtnTitle: "나의 학습 기록 및 성적 리스트 보기",
      autoTtsLabel: "🔊 자동 발음",
      autoTtsTitle: "문제 전환 시 원어민 발음을 자동으로 재생합니다",
      ttsSpeedTitle: "발음 재생 속도",
      speedSlow: "0.8x (느리게)",
      speedNormal: "1.0x (보통)",
      speedFast: "1.2x (빠르게)",
      speedVFast: "1.5x (매우 빠르게)",
      voiceSelectTitle: "고음질 원어민 음성 선택",
      voiceAutoZh: "✨ 최적 중국어 음성 (자동)",
      voiceAutoEn: "✨ 미국식(US) 고음질 음성 (자동)",
      voiceAutoJa: "✨ 최적 일본어 원어민 음성 (자동)",
      logoutTitle: "로그아웃",

      hsk: {
        title: "HSK 스마트 퀴즈",
        introTitle: "실전 HSK 학습 모드를 선택하세요",
        introDesc: "어휘 암기, 필수 문법, 실전 듣기(听力), 사자성어 문맥 완성, 독해 1부분 搭配 배합까지 원어민 음성으로 정복하세요.",
        modes: {
          vocab: { name: "필수 어휘 퀴즈", desc: "한자/병음 ➔ 한국어 뜻 및 핵심 예문" },
          grammar: { name: "필수 문법 & 어순 배열", desc: "把/被자문, 존현문, 접속사 공식 및 쓰기" },
          listening: { name: "실전 듣기(听力) 퀴즈", desc: "남녀 2마디 대화 & 단문 청취 후 질문 풀이" },
          chengyu: { name: "사자성어(成语) 퀴즈", desc: "문맥 빈칸 채우기 & 빈출 30선 의미 파악" },
          cloze: { name: "독해 1부분 실전 빈칸", desc: "3초 컷! 고정 짝꿍 호응(搭配) 훈련" },
          reading: { name: "독해 2·3부분 장문 독해", desc: "하(5~10줄)·중(10~20줄)·상(20~30줄) 기출 지문 읽고 보기 맞추기" },
          dictation: { name: "말하기 딕테이션 (口语)", desc: "원어민 문장 듣고 똑같이 말하기 & 틀린 글자 정밀 비교" },
          ox: { name: "OX 스피드 퀴즈", desc: "단어 · 문법 · 속담 핵심 함정 15문제 O / X 판별" },
          mixed: { name: "종합 실전 모의고사", desc: "듣기, 어휘, 성어, 빈칸, 문법, 말하기, OX 통합 출제" }
        }
      },
      ielts: {
        title: "IELTS 영어 마스터 퀴즈",
        introTitle: "IELTS Academic & General 목표 점수별 학습 모드를 선택하세요",
        introDesc: "하(Band 5.0 기초) · 중(Band 5.5~6.5 실전) · 상(Band 6.5~8.0 고득점) 단계별 어휘, 리스닝, 숙어(Idioms), 리딩 콜로케이션, 라이팅 문법, 스피킹 딕테이션을 원어민 발음으로 마스터하세요.",
        diffLabels: {
          "하": { label: "🟢 하 (Band 5.0)", chip: "하 (Band 5.0)", desc: "Band 5.0 기초 필수 어휘, 일상 회화(Part 1/Sec 1) 및 기본 문법" },
          "중": { label: "🟡 중 (Band 5.5~6.5)", chip: "중 (Band 5.5~6.5)", desc: "Band 5.5~6.5 실전 빈출 콜로케이션, 복문 및 패러프레이징" },
          "상": { label: "🔴 상 (Band 6.5~8.0)", chip: "상 (Band 6.5~8.0)", desc: "Band 6.5~8.0 고득점 아카데믹 어휘, 도치/분사구문 및 학술 강의" }
        },
        modes: {
          vocab: { name: "IELTS 핵심 어휘", desc: "Band 5.0 기초부터 Band 8.0 아카데믹 필수 어휘 & 유의어" },
          grammar: { name: "라이팅 필수 문법 & 구문", desc: "기초 시제/수동태부터 Band 7+ 도치·분사구문까지" },
          listening: { name: "실전 리스닝(Listening)", desc: "Section 1 일상 대화부터 Section 4 학술 강의 청취" },
          chengyu: { name: "숙어 및 관용구(Idioms)", desc: "스피킹 & 라이팅 점수 부스팅 필수 관용 표현" },
          cloze: { name: "리딩 Collocation 빈칸", desc: "Band 점수대별 빈출 고정 어휘 배합(연어) 완성" },
          reading: { name: "리딩 장문 독해 (Reading)", desc: "하(5~10줄)·중(10~20줄)·상(20~30줄) 기출 지문 및 패러프레이징 추론" },
          dictation: { name: "스피킹 딕테이션 (Speaking)", desc: "Band 5.0 / 5.5~6.5 / 6.5~8.0 문장 듣고 따라 말하기" },
          ox: { name: "OX 스피드 퀴즈", desc: "단어 · 문법 · 영어 속담 핵심 15문제 O / X 판별" },
          mixed: { name: "종합 실전 모의고사", desc: "리스닝, 어휘, 숙어, 콜로케이션, 문법, 스피킹, OX 통합 출제" }
        }
      },
      jlpt: {
        title: "JLPT 일본어 스마트 퀴즈",
        introTitle: "JLPT N5~N1 급수별 일본어 실전 학습 모드를 선택하세요",
        introDesc: "문자·어휘(文字·語彙), 필수 문법(文法), 실전 청해(聴解), 관용구·속담(慣用句), 연어 빈칸(共起表現), 장문 독해(読解), 말하기 딕테이션까지 일본어 원어민 발음으로 완벽히 정복하세요.",
        modes: {
          vocab: { name: "문자·어휘 (文字·語彙)", desc: "한자/히라가나(후리가나) ➔ 한국어 뜻 및 실전 예문" },
          grammar: { name: "필수 문법 & 경어 (文法)", desc: "조사, 접속표현, 사역·수동, 존경·겸양어 핵심 문형" },
          listening: { name: "실전 청해 (聴解)", desc: "남녀 일상·비즈니스 대화 청취 후 핵심 질문 풀이" },
          chengyu: { name: "관용구·속담 (慣用句)", desc: "신체·일상 관용표현 및 사자성어 문맥 완성" },
          cloze: { name: "연어·빈칸 완성 (共起表現)", desc: "고정 짝꿍 호응(콜로케이션) 및 부사·술어 배합 훈련" },
          reading: { name: "장문 독해 (読解)", desc: "하(단문)·중(중문)·상(장문 논설문) 지문 읽고 정답 추론" },
          dictation: { name: "일본어 말하기 딕테이션", desc: "원어민 문장 듣고 똑같이 말하기 & 글자 단위 정밀 비교" },
          ox: { name: "OX 스피드 퀴즈", desc: "단어 · 문법 · 일본 속담 핵심 15문제 O / X 판별" },
          mixed: { name: "JLPT 종합 실전 모의고사", desc: "청해, 어휘, 관용구, 빈칸, 문법, 독해, 말하기, OX 통합 출제" }
        }
      },

      srsTitle: "스마트 반복 학습 (SRS) 현황",
      srsSubtitle: "맞춘 문제는 자동 졸업(출제 제외), 틀린 문제는 맞출 때까지 다음 시도에 반복 출제됩니다.",
      srsResetBtn: "🔄 진도 초기화",
      srsResetBtnTitle: "현재 과목의 마스터 및 오답 기록을 초기화합니다",
      srsMastered: "🎓 마스터 (맞춘 문제)",
      srsReview: "🔁 복습 대기 (틀린 문제)",
      srsNew: "⏳ 미도전 문제",

      sectionMode: "1. 학습 모드 선택",
      sectionCount: "2. 문제 수 선택",
      sectionDiff: "3. 난이도 선택",

      count5: "5문제 (퀵)",
      count10: "10문제 (추천)",
      count15: "15문제 (집중)",
      countAll: "전체 풀기",

      diffLabels: {
        "하": { label: "🟢 하 (기본)", chip: "하 (기본)", desc: "짧고 명확한 기초 어휘 & 일상 2마디 대화 (문제당 30초)" },
        "중": { label: "🟡 중 (실전)", chip: "중 (실전)", desc: "표준 시험 문맥, 반전 함정 청취, 빈출 짝꿍 (문제당 1분)" },
        "상": { label: "🔴 상 (심화)", chip: "상 (심화)", desc: "길고 복잡한 장문 설명문, 심화 추론 & 어순 (문제당 5분)" }
      },
      diffTimerEasy: "⏱️ 30초",
      diffTimerMid: "⏱️ 1분",
      diffTimerHard: "⏱️ 5분",
      timerBadgeTitle: "문제 제한 시간 (시간 초과 시 힌트 자동 제공)",
      timerHintBadge: "⏰ 제한 시간 초과 · 스마트 힌트",
      timerHintLimitInfo: (d, sec) => `난이도 [${d}] 제한 시간(${sec === 30 ? "30초" : sec === 60 ? "1분" : "5분"}) 경과 — 아래 힌트를 참고하여 문제를 풀어보세요!`,

      startBtn: "퀴즈 시작하기 🚀",

      progressText: (cur, total) => `문제 ${cur} / ${total}`,
      currentScoreLabel: "현재 점수:",
      quitBtn: "그만하기",
      audioBtn: "발음 듣기",
      audioBtnTitle: "원어민 발음 다시 듣기",
      srsReviewBadge: "🔁 오답 집중 복습",
      listeningInstruction: "🎧 대화를 주의 깊게 듣고 질문에 답하세요",
      listeningSubtext: "(실전 시험과 같이 문제는 음성으로만 출제됩니다)",
      listeningPlay: "대화 듣기",
      listeningPause: "일시정지",
      listeningResume: "이어듣기",
      listeningReplay: "다시듣기",
      listeningPausedStatus: "⏸️ 일시정지됨 (이어듣기를 누르면 계속 재생됩니다)",
      listeningFinishedStatus: "✅ 청취 완료! 질문에 알맞은 답을 고르세요.",
      listeningRestart: "🔄 처음부터",
      listeningRestartTitle: "대화를 처음부터 다시 듣습니다",
      defaultSubPrompt: "다음 단어의 올바른 한국어 뜻은 무엇일까요?",

      feedbackCorrectHsk: "🎉 정답입니다! (맞춘 문제는 암기 완료 처리됩니다)",
      feedbackWrongHsk: (ans) => `❌ 오답입니다. 정답은 [ ${ans} ] 입니다. (다음 퀴즈에 다시 출제됩니다)`,
      feedbackCorrectIelts: "🎉 Correct! (Mastered & will be excluded next time)",
      feedbackWrongIelts: (ans) => `❌ Incorrect. The answer is [ ${ans} ]. (Added to review list)`,
      feedbackCorrectJlpt: "🎉 정답입니다! (맞춘 JLPT 문항은 마스터 처리됩니다)",
      feedbackWrongJlpt: (ans) => `❌ 오답입니다. 정답은 [ ${ans} ] 입니다. (복습 노트에 자동 등록되었습니다)`,
      expCollocLabel: "💡 핵심 搭配/포인트:",
      expDetailLabel: "📌 출제 공략 해설:",
      transcriptTitle: "📜 듣기 원문 녹취록 (대화 스크립트)",
      transcriptAudioBtn: "원문 다시 듣기",
      transcriptQuestionBadge: "❓ 질문",
      exampleCardTitle: "📝 실전 활용 상세 예문",
      exampleAudioBtn: "예문 듣기",
      nextBtn: "다음 문제 ➔",

      resultPassHsk: "합격 기준 도달 🏆",
      resultPassIelts: "Band Target Achieved 🏆",
      resultPassJlpt: "JLPT 합격권 도달 🏆",
      resultFail: "복습 필요 💡",
      resultCompleted: "퀴즈가 완료되었습니다!",
      resultPassMsgHsk: "훌륭합니다! 맞춘 문제는 다음 시도에서 제외되며, 틀린 문제만 모아서 집중 복습할 수 있습니다.",
      resultPassMsgIelts: "Great job! Mastered questions are saved. Review will focus on any mistakes in your next attempt.",
      resultPassMsgJlpt: "스고이(すごい)! 맞춘 JLPT 문항은 졸업 처리되었으며, 틀린 문항만 집중 복습할 수 있습니다.",
      resultFailMsg: "틀린 문제들은 다음 퀴즈 시도 시 자동으로 다시 출제되니 안심하고 복습하세요!",
      resultDiffPrefix: "난이도: ",
      retryBtn: "다시 풀기 🔄",
      viewHistoryBtn: "📜 학습 기록 보기",
      homeBtn: "메인 메뉴 🏠",

      historyTitleHsk: "나의 HSK 5급 학습 기록",
      historyTitleIelts: "나의 IELTS 학습 기록",
      historyTitleJlpt: "나의 JLPT 일본어 학습 기록",
      statTotal: "총 학습 횟수",
      statAvg: "평균 정답률",
      statPass: "합격(60%↑) 횟수",
      historyListHeader: "학습 내역 리스트",
      clearHistoryBtn: "기록 전체 삭제",
      emptyHistory: "아직 학습 기록이 없습니다.<br>첫 퀴즈를 풀어보세요! 💪",
      historyPassBadge: "합격",
      historyFailBadge: "복습",

      navModeStudy: "공부 모드 (카드 세트)",
      navModeQuiz: "실전 퀴즈 모드",
      navModeResources: "추천 강의 (유튜브)",
      resultResourcesBtn: "🎬 추천 유튜브 복습",
      resHeroTitleHsk: "🎬 HSK {lv} 추천 유튜브 강의 · 학습 자료",
      resHeroDescHsk: "HSK 3.0 최신 개편 분석·모의고사부터 단어 반복, 듣기·독해·쓰기 템플릿, 원어민 채널까지 검증된 유튜브 자료만 모았습니다.",
      resHeroTitleIelts: "🎬 IELTS 추천 유튜브 강의 바로가기",
      resHeroDescIelts: "IELTS Band 7.0+ 목표 학습자를 위한 영역별(Listening·Reading·Writing·Speaking) 핵심 유튜브 검색 바로가기입니다.",
      resHeroTitleJlpt: "🎬 JLPT {lv} 추천 유튜브 강의 바로가기",
      resHeroDescJlpt: "JLPT {lv} 합격을 위한 문법·청해·독해·단어 영역별 유튜브 강의 검색 바로가기입니다.",
      resHsk30Banner: "2026년 12월 13일 전면 시행 반영 — 누적 어휘 3,600개 · 72문항(110분) · 독해 순서배열 신유형 · 쓰기 71~72번(4컷 그림 100자 + 주제 200자) · HSKK 고급 연계 대비",
      resSearchPlaceholder: "채널명, 영역, 키워드 검색 (예: 해커스, 3.0, 템플릿, Mandarin)...",
      resEmptyText: "검색 조건에 맞는 추천 강의가 없습니다. 다른 키워드나 카테고리를 선택해 보세요.",
      resCountLabel: "총 {n}개 자료",
      resWatchBtn: "▶ YouTube에서 보기 ↗",
      resPlaylistBtn: "📑 재생목록 전체 보기 ↗",
      resSearchBtn: "🔍 YouTube에서 바로 검색 ↗",
      resRoutineTitle: "추천 유튜브 4주 독학 루틴 (하루 60~90분)",
      resRoutineSubtitle: "HSK 3.0 신유형 대응 + 기존 명강의 청해·어휘 체력 보강 투트랙",
      resBridgeTitle: "영상으로 핵심을 익히셨나요? 바로 카드 암기나 퀴즈로 점검해 보세요!",
      resBridgeDesc: "시청한 영역을 플래시카드와 SRS 퀴즈로 복습하면 기억 유지율이 3배 높아집니다.",
      resGoStudyBtn: "📖 공부 모드",
      resGoQuizBtn: "📝 실전 퀴즈 풀기 ➔",
      resCatAll: "✨ 전체",
      resCatHsk30: "🔥 HSK 3.0 개편·모의",
      resCatVocab: "📚 단어 반복",
      resCatListening: "🎧 듣기",
      resCatReading: "📖 독해·어법",
      resCatWriting: "✍️ 쓰기·템플릿",
      resCatHskk: "🗣️ HSKK 말하기",
      resCatGlobal: "🌍 원어민 채널",
      studyCatVocab: "필수 어휘",
      studyCatGrammar: "핵심 문법 & 구문",
      studyCatListening: "실전 듣기 (听力)",
      studyCatChengyuHsk: "사자성어(成语)",
      studyCatChengyuIelts: "숙어 및 관용구(Idioms)",
      studyCatChengyuJlpt: "관용구·속담(慣用句)",
      tierElem: "초등 (기초)",
      tierInter: "중등 (실전)",
      tierAdv: "고등 (심화)",
      studyFlipPrompt: "클릭하여 뜻 & 예문 확인",
      studyFlipBackPrompt: "클릭하여 앞면으로 돌아가기",
      studyAutoplayOn: "자동 넘김 정지",
      studyAutoplayOff: "자동 넘김",
      studyPrevBtn: "이전 카드",
      studyNextBtn: "다음 카드",
      studyFlipBtn: "카드 뒤집기",
      studyBridgeTitle: "충분히 공부하셨나요? 바로 실전 퀴즈로 테스트해보세요!",
      studyBridgeDesc: "공부한 내용을 즉시 퀴즈로 풀며 스마트 반복 학습(SRS)에 기록할 수 있습니다.",
      studyBridgeBtn: "이 모드로 퀴즈 풀기",
      grammarBoxTitle: "📌 문법 공식 및 쓰기 팁",

      alertNoQuestions: "출제할 문제가 없습니다. 진도 초기화를 통해 마스터한 단어를 다시 연습해 보세요.",
      confirmQuit: "현재 퀴즈를 중단하고 메인 메뉴로 돌아갈까요?",
      confirmResetProgress: (langName) => `${langName}의 마스터 및 오답 기록을 초기화하시겠습니까?`,
      alertResetProgress: "학습 진도가 초기화되었습니다. 모든 문제가 다시 출제됩니다.",
      confirmClearHistory: "정말로 모든 학습 기록을 삭제하시겠습니까?",

      authWelcome: "👋 환영합니다!",
      authSubtitle: "계속하려면 로그인하세요.",
      authIdPlaceholder: "아이디",
      authPwPlaceholder: "비밀번호",
      loginBtn: "로그인",
      authNoAccount: "계정이 없으신가요? ",
      authGoSignup: "회원가입",
      signupIdPlaceholder: "새 아이디",
      signupPwPlaceholder: "비밀번호",
      signupPwConfirmPlaceholder: "비밀번호 확인",
      signupBtn: "회원가입",
      authHaveAccount: "이미 계정이 있으신가요? ",
      authGoLogin: "로그인",
      footerTitle: "HSK 3.0 · IELTS · JLPT 다국어 스마트 러닝",
      footerDesc: "Web Speech API 고음질 원어민 발음 지원",
      oxTrueSub: "맞음 (True)",
      oxFalseSub: "틀림 (False)",

      prompts: {
        hsk_vocab_reverse: "제시된 뜻을 가진 중국어 단어를 고르세요.",
        hsk_vocab_meaning: "다음 한자 단어의 올바른 한국어 뜻을 고르세요.",
        hsk_listening: "🎧 대화와 질문을 잘 듣고, 알맞은 답을 고르세요.",
        hsk_chengyu_cloze: "문맥의 빈칸 [ ____ ] 에 가장 어울리는 사자성어를 고르세요.",
        hsk_chengyu_meaning: "다음 사자성어의 한국어 의미로 알맞은 것을 고르세요.",
        hsk_cloze: "문맥과 어휘 짝꿍(搭配)을 고려하여 빈칸에 들어갈 단어를 고르세요.",
        hsk_reading: "지문을 주의 깊게 읽고 가장 알맞은 보기를 고르세요.",
        hsk_grammar: "문법 규칙과 어순에 맞는 가장 올바른 보기를 고르세요.",
        hsk_ox: "위 설명 또는 문장이 맞으면 O, 틀리면 X를 고르세요.",
        ielts_vocab_reverse: "Select the correct academic word that matches the meaning:",
        ielts_vocab_meaning: "Select the correct Korean meaning for this academic word:",
        ielts_listening: "🎧 Listen carefully to the audio and select the most accurate answer:",
        ielts_idiom_cloze: "Choose the most appropriate idiom to fill in the blank [ ____ ]:",
        ielts_idiom_meaning: "Select the correct Korean meaning for this academic idiom:",
        ielts_cloze: "Select the natural academic collocation for the blank:",
        ielts_reading: "지문을 주의 깊게 읽고 가장 알맞은 보기를 고르세요.",
        ielts_grammar: "Choose the sentence with flawless academic grammar and structure:",
        ielts_ox: "위 설명 또는 영어 문장이 맞으면 O, 틀리면 X를 고르세요.",
        jlpt_vocab_reverse: "제시된 뜻을 가진 올바른 일본어 어휘를 고르세요.",
        jlpt_vocab_meaning: "다음 일본어 어휘의 올바른 한국어 뜻을 고르세요.",
        jlpt_listening: "🎧 일본어 대화와 질문을 잘 듣고 가장 알맞은 답을 고르세요.",
        jlpt_idiom_cloze: "문맥의 빈칸 [ ____ ] 에 가장 어울리는 일본어 관용표현을 고르세요.",
        jlpt_idiom_meaning: "다음 일본어 관용구·속담의 올바른 의미를 고르세요.",
        jlpt_cloze: "문맥과 자연스러운 일본어 연어(共起表現)를 고려해 빈칸에 들어갈 말을 고르세요.",
        jlpt_reading: "일본어 지문을 주의 깊게 읽고 질문에 가장 알맞은 보기를 고르세요.",
        jlpt_grammar: "일본어 문법 규칙과 문맥에 가장 알맞은 문장을 고르세요.",
        jlpt_ox: "위 설명 또는 일본어 문장이 맞으면 O, 틀리면 X를 고르세요."
      }
    },

    zh: {
      subjectHsk: "HSK 5级",
      subjectIelts: "雅思英语",
      subjectJlpt: "JLPT 日语",
      greeting: (u) => `欢迎您，${u}！`,
      historyBtn: "📜 学习记录",
      historyBtnTitle: "查看我的学习历史及成绩列表",
      autoTtsLabel: "🔊 自动发音",
      autoTtsTitle: "切换题目时自动播放母语原音",
      ttsSpeedTitle: "发音语速调节",
      speedSlow: "0.8x (慢速)",
      speedNormal: "1.0x (正常)",
      speedFast: "1.2x (快速)",
      speedVFast: "1.5x (极快)",
      voiceSelectTitle: "高清母语语音引擎选择",
      voiceAutoZh: "✨ 最优中文语音 (自动)",
      voiceAutoEn: "✨ 美式英语高清语音 (自动)",
      voiceAutoJa: "✨ 最优日语母语语音 (自动)",
      logoutTitle: "退出登录",

      hsk: {
        title: "HSK 智能测试",
        introTitle: "请选择 HSK 实战学习模式",
        introDesc: "词汇背诵、必备语法、实战听力、常用成语、阅读第一部分搭配，通过纯正发音全面掌握。",
        modes: {
          vocab: { name: "核心词汇测验", desc: "汉字/拼音 ➔ 释义与核心例句" },
          grammar: { name: "必备语法与语序", desc: "把/被字句、存现句、关联词及句型排序" },
          listening: { name: "实战听力测验", desc: "男女日常对话与短文听力问答训练" },
          chengyu: { name: "常用成语测验", desc: "语境选词填空与高频30成语含义掌握" },
          cloze: { name: "阅读第一部分填空", desc: "3秒速答！高频固定搭配强化训练" },
          reading: { name: "阅读二·三部分长文理解", desc: "初(5~10行)·中(10~20行)·高(20~30行)真题长文阅读与选项匹配" },
          dictation: { name: "口语听写跟读", desc: "听母语原音跟读句子，智能比对发音与错字" },
          ox: { name: "OX 判断快答", desc: "词汇 · 语法 · 谚语核心考点 15题 O / X 判断" },
          mixed: { name: "综合全真模拟考试", desc: "听力、词汇、成语、填空、语法、口语、OX 全方位模拟" }
        }
      },
      ielts: {
        title: "雅思 (IELTS) 英语大师测试",
        introTitle: "请选择雅思 (IELTS) 分数段备考模式",
        introDesc: "按 Band 5.0 基础、Band 5.5~6.5 实战、Band 6.5~8.0 高分分级训练词汇、听力、习语、搭配、语法及口语跟读。",
        diffLabels: {
          "하": { label: "🟢 基础 (Band 5.0)", chip: "基础 (Band 5.0)", desc: "Band 5.0 基础核心词汇、Part 1/Sec 1 日常对话与基础语法" },
          "중": { label: "🟡 实战 (Band 5.5~6.5)", chip: "实战 (Band 5.5~6.5)", desc: "Band 5.5~6.5 实战高频搭配、复合句与同义改写" },
          "상": { label: "🔴 进阶 (Band 6.5~8.0)", chip: "进阶 (Band 6.5~8.0)", desc: "Band 6.5~8.0 高分学术词汇、倒装/分词结构与学术讲座" }
        },
        modes: {
          vocab: { name: "雅思核心词汇", desc: "Band 5.0~8.0 分级学术必备词汇与同义替换" },
          grammar: { name: "写作高分语法句型", desc: "基础句型至倒装、虚拟、分词等高分复合句" },
          listening: { name: "实战听力训练", desc: "日常对话与学术讲座听力理解及问答" },
          chengyu: { name: "高分习语与短语", desc: "口语与写作提分必备地道惯用表达" },
          cloze: { name: "阅读搭配填空", desc: "学术高频固定词汇搭配 (Collocations)" },
          reading: { name: "雅思阅读长文理解 (Reading)", desc: "5~10行 / 10~20行 / 20~30行真题长文精读与同义替换解题" },
          dictation: { name: "口语听写跟读 (Speaking)", desc: "按 Band 5.0 / 5.5~6.5 / 6.5~8.0 听原音跟读句子" },
          ox: { name: "OX 判断快答", desc: "词汇 · 语法 · 英语谚语核心 15题 O / X 判断" },
          mixed: { name: "综合全真模拟考试", desc: "听力、词汇、习语、搭配、语法、口语、OX 全方位模拟" }
        }
      },
      jlpt: {
        title: "JLPT 日语智能测验",
        introTitle: "请选择 JLPT N5~N1 日语实战学习模式",
        introDesc: "涵盖文字词汇、核心语法、实战听解、惯用句、共起搭配、长文读解与口语跟读。",
        modes: {
          vocab: { name: "文字·词汇 (文字·語彙)", desc: "汉字/假名读音 ➔ 释义与实用例句" },
          grammar: { name: "核心语法与敬语 (文法)", desc: "助词、接续表现、使役被动与敬语核心句型" },
          listening: { name: "实战听解 (聴解)", desc: "男女日常与商务对话听力理解问答" },
          chengyu: { name: "惯用句与谚语 (慣用句)", desc: "高频日语惯用表达与语境填空" },
          cloze: { name: "共起搭配填空", desc: "高频固定搭配与副词呼应训练" },
          reading: { name: "长文读解 (読解)", desc: "短文·中文·长文阅读理解与推理" },
          dictation: { name: "日语口语跟读", desc: "听日语母语发音跟读句子并逐字比对" },
          ox: { name: "OX 判断快答", desc: "词汇 · 语法 · 日语谚语核心 15题 O / X 判断" },
          mixed: { name: "JLPT 综合全真模拟", desc: "听解、词汇、惯用句、填空、语法、读解、OX 综合测试" }
        }
      },

      srsTitle: "智能间隔重复 (SRS) 学习进度",
      srsSubtitle: "答对的题目自动毕业（不再出题），答错的题目将在后续练习中循环强化直至掌握。",
      srsResetBtn: "🔄 重置进度",
      srsResetBtnTitle: "重置当前科目的掌握及错题记录",
      srsMastered: "🎓 已掌握 (答对题目)",
      srsReview: "🔁 待复习 (错题集中)",
      srsNew: "⏳ 未挑战题目",

      sectionMode: "1. 选择学习模式",
      sectionCount: "2. 选择题数",
      sectionDiff: "3. 选择难度",

      count5: "5题 (快速)",
      count10: "10题 (推荐)",
      count15: "15题 (强化)",
      countAll: "全部挑战",

      diffLabels: {
        "하": { label: "🟢 基础 (初级)", chip: "基础 (初级)", desc: "简短明了的基础核心词汇与日常对话（每题 30秒）" },
        "중": { label: "🟡 实战 (中级)", chip: "实战 (中级)", desc: "标准难度语境、反转陷阱听力、高频搭配（每题 1分钟）" },
        "상": { label: "🔴 进阶 (高级)", chip: "进阶 (高级)", desc: "复杂长句说明文、深度推理与复杂语序（每题 5分钟）" }
      },
      diffTimerEasy: "⏱️ 30秒",
      diffTimerMid: "⏱️ 1分钟",
      diffTimerHard: "⏱️ 5分钟",
      timerBadgeTitle: "单题答题时限（超时自动提供线索）",
      timerHintBadge: "⏰ 答题超时 · 智能线索",
      timerHintLimitInfo: (d, sec) => `难度 [${d}] 时限（${sec === 30 ? "30秒" : sec === 60 ? "1分钟" : "5分钟"}）已到 — 请参考下方线索继续作答！`,

      startBtn: "开始测验 🚀",

      progressText: (cur, total) => `第 ${cur} / ${total} 题`,
      currentScoreLabel: "当前得分:",
      quitBtn: "退出测验",
      audioBtn: "播放发音",
      audioBtnTitle: "重新播放原音",
      srsReviewBadge: "🔁 错题重点复习",
      listeningInstruction: "🎧 请仔细听对话并回答问题",
      listeningSubtext: "(与真实考试相同，题目仅以音频形式播放)",
      listeningPlay: "播放对话",
      listeningPause: "暂停",
      listeningResume: "继续播放",
      listeningReplay: "再次播放",
      listeningPausedStatus: "⏸️ 已暂停 (点击继续播放)",
      listeningFinishedStatus: "✅ 播放完成！请回答问题。",
      listeningRestart: "🔄 从头播放",
      listeningRestartTitle: "从头重新播放对话",
      defaultSubPrompt: "请选择该词汇的正确释义：",

      feedbackCorrectHsk: "🎉 回答正确！（该题目已标记为掌握，下次练习将排除）",
      feedbackWrongHsk: (ans) => `❌ 回答错误。正确答案是 [ ${ans} ]。（已加入错题复习本）`,
      feedbackCorrectIelts: "🎉 回答正确！（该题目已标记为掌握，下次练习将排除）",
      feedbackWrongIelts: (ans) => `❌ 回答错误。正确答案是 [ ${ans} ]。（已加入错题复习本）`,
      feedbackCorrectJlpt: "🎉 回答正确！（该 JLPT 题目已标记为掌握）",
      feedbackWrongJlpt: (ans) => `❌ 回答错误。正确答案是 [ ${ans} ]。（已加入错题复习本）`,
      expCollocLabel: "💡 核心搭配/要点:",
      expDetailLabel: "📌 考点攻略解析:",
      transcriptTitle: "📜 听力原文文本 (录音脚本)",
      transcriptAudioBtn: "重听原文",
      transcriptQuestionBadge: "❓ 问题",
      exampleCardTitle: "📝 实用详细例句",
      exampleAudioBtn: "播放例句",
      nextBtn: "下一题 ➔",

      resultPassHsk: "达到及格标准 🏆",
      resultPassIelts: "达到目标成绩 🏆",
      resultPassJlpt: "达到 JLPT 合格标准 🏆",
      resultFail: "需要复习 💡",
      resultCompleted: "测验已完成！",
      resultPassMsgHsk: "太棒了！答对的题目已牢固掌握，后续测验将重点强化错题。",
      resultPassMsgIelts: "表现优异！掌握的词汇已妥善保存，后续练习将重点针对薄弱点。",
      resultPassMsgJlpt: "太棒了！已掌握的 JLPT 题目已归档，后续将重点强化错题。",
      resultFailMsg: "答错的题目将在后续测验中自动循环出现，请继续加油复习！",
      resultDiffPrefix: "难度: ",
      retryBtn: "再做一次 🔄",
      viewHistoryBtn: "📜 查看学习记录",
      homeBtn: "返回主菜单 🏠",

      historyTitleHsk: "我的 HSK 5级学习记录",
      historyTitleIelts: "我的 雅思 (IELTS) 学习记录",
      historyTitleJlpt: "我的 JLPT 日语学习记录",
      statTotal: "总学习次数",
      statAvg: "平均正确率",
      statPass: "及格(60%↑)次数",
      historyListHeader: "学习历史列表",
      clearHistoryBtn: "清空全部记录",
      emptyHistory: "暂无学习记录。<br>快去开始第一次测验吧！💪",
      historyPassBadge: "及格",
      historyFailBadge: "需复习",

      navModeStudy: "学习模式 (单词卡片)",
      navModeQuiz: "实战测验模式",
      navModeResources: "推荐视频 (YouTube)",
      resultResourcesBtn: "🎬 推荐视频复习",
      resHeroTitleHsk: "🎬 HSK {lv} 精选 YouTube 教学视频与资料",
      resHeroDescHsk: "涵盖 HSK 3.0 最新改革解析与模拟题、高频词汇循环听、听力/阅读/写作模板及母语频道，所有链接均已实时核验。",
      resHeroTitleIelts: "🎬 IELTS 精选 YouTube 学习频道入口",
      resHeroDescIelts: "针对雅思 7.0+ 听、说、读、写各模块的一键 YouTube 优质课程检索入口。",
      resHeroTitleJlpt: "🎬 JLPT {lv} 精选 YouTube 备考入口",
      resHeroDescJlpt: "针对 JLPT {lv} 语法、听解、读解、词汇模块的 YouTube 课程检索入口。",
      resHsk30Banner: "2026年12月13日全面实施 — 累计词汇 3,600词 · 72题(110分钟) · 阅读排序新题型 · 写作71~72题(四格图100字+话题200字) · 联动HSKK高级",
      resSearchPlaceholder: "搜索频道、模块或关键词 (如: 3.0, 听力, 模板, Mandarin)...",
      resEmptyText: "未找到匹配的推荐视频，请尝试其他关键词或分类。",
      resCountLabel: "共 {n} 个资源",
      resWatchBtn: "▶ 在 YouTube 观看 ↗",
      resPlaylistBtn: "📑 查看完整播放列表 ↗",
      resSearchBtn: "🔍 前往 YouTube 搜索 ↗",
      resRoutineTitle: "推荐 4 周 YouTube 自学计划 (每日 60~90 分钟)",
      resRoutineSubtitle: "HSK 3.0 新题型冲刺 + 经典高播放课程双轨提分",
      resBridgeTitle: "看完视频掌握要点了吗？立即用词卡或测验检验成效！",
      resBridgeDesc: "结合闪卡与 SRS 智能间隔重复测验，记忆留存率提升 3 倍。",
      resGoStudyBtn: "📖 学习模式",
      resGoQuizBtn: "📝 立即开始测验 ➔",
      resCatAll: "✨ 全部",
      resCatHsk30: "🔥 HSK 3.0 改革·模拟",
      resCatVocab: "📚 词汇循环",
      resCatListening: "🎧 听力",
      resCatReading: "📖 阅读·语法",
      resCatWriting: "✍️ 写作·模板",
      resCatHskk: "🗣️ HSKK 口语",
      resCatGlobal: "🌍 母语精选",
      studyCatVocab: "核心词汇",
      studyCatGrammar: "核心语法与句型",
      studyCatListening: "实战听力 (听力)",
      studyCatChengyuHsk: "成语典故",
      studyCatChengyuIelts: "高分习语 (Idioms)",
      studyCatChengyuJlpt: "日语惯用句 (慣用句)",
      tierElem: "初等 (基础)",
      tierInter: "中等 (实战)",
      tierAdv: "高等 (高级)",
      studyFlipPrompt: "点击查看释义与例句",
      studyFlipBackPrompt: "点击返回卡片正面",
      studyAutoplayOn: "停止自动播放",
      studyAutoplayOff: "自动播放",
      studyPrevBtn: "上一张",
      studyNextBtn: "下一张",
      studyFlipBtn: "翻转卡片",
      studyBridgeTitle: "准备充分了吗？立即通过实战测验检验成效！",
      studyBridgeDesc: "学完后即刻进行互动测验，系统将自动记录并纳入间隔重复(SRS)算法。",
      studyBridgeBtn: "开始本单元测验",
      grammarBoxTitle: "📌 核心语法公式与写作要点",

      alertNoQuestions: "没有可出的题目。请点击重置进度以重新练习已掌握的题目。",
      confirmQuit: "确定要退出当前测验并返回主菜单吗？",
      confirmResetProgress: (langName) => `确定要重置 ${langName} 的已掌握及错题记录吗？`,
      alertResetProgress: "进度已重置。您可以重新练习所有题目！",
      confirmClearHistory: "确定要删除所有学习历史记录吗？",

      authWelcome: "👋 欢迎使用！",
      authSubtitle: "请登录以继续学习。",
      authIdPlaceholder: "用户名",
      authPwPlaceholder: "密码",
      loginBtn: "登录",
      authNoAccount: "还没有账号？",
      authGoSignup: "立即注册",
      signupIdPlaceholder: "新用户名",
      signupPwPlaceholder: "密码",
      signupPwConfirmPlaceholder: "确认密码",
      signupBtn: "注册账号",
      authHaveAccount: "已有账号？",
      authGoLogin: "返回登录",
      footerTitle: "HSK 3.0 · 雅思 (IELTS) · JLPT 多语言智能学习平台",
      footerDesc: "基于 Web Speech API 提供母语级高清发音",
      oxTrueSub: "正确 (True)",
      oxFalseSub: "错误 (False)",

      prompts: {
        hsk_vocab_reverse: "请选择与释义对应的中文词汇：",
        hsk_vocab_meaning: "请选择该汉字词汇的正确释义：",
        hsk_listening: "🎧 请仔细听对话和问题，选择最正确的答案：",
        hsk_chengyu_cloze: "请选择最符合语境填空 [ ____ ] 的成语：",
        hsk_chengyu_meaning: "请选择该成语的正确含义：",
        hsk_cloze: "结合上下文语境与词语搭配，选择最合适填入的词汇：",
        hsk_reading: "请仔细阅读上方短文，选出最符合文意的一项：",
        hsk_grammar: "根据语法规则与语序，选择最正确的选项：",
        hsk_ox: "请判断上方说明或句子是否正确：正确选 O，错误选 X。",
        ielts_vocab_reverse: "请选择与释义对应的学术英语单词：",
        ielts_vocab_meaning: "请选择该学术英语单词的正确释义：",
        ielts_listening: "🎧 请仔细听录音内容，选择最符合题意的答案：",
        ielts_idiom_cloze: "请选择最合适填入横线 [ ____ ] 的地道习语：",
        ielts_idiom_meaning: "请选择该常用英语习语的正确含义：",
        ielts_cloze: "请选择横线处最自然地道的学术固定搭配：",
        ielts_reading: "请仔细阅读上方短文，选出最符合题意的一项：",
        ielts_grammar: "请选择语法与句型结构最标准规范的句子：",
        ielts_ox: "请判断上方说明或英语句子是否正确：正确选 O，错误选 X。",
        jlpt_vocab_reverse: "请选择与释义对应的日语词汇：",
        jlpt_vocab_meaning: "请选择该日语词汇的正确释义：",
        jlpt_listening: "🎧 请仔细听日语对话与问题，选择最正确的答案：",
        jlpt_idiom_cloze: "请选择最适合填入 [ ____ ] 的日语惯用句：",
        jlpt_idiom_meaning: "请选择该日语惯用句的正确含义：",
        jlpt_cloze: "结合上下文与日语共起搭配，选择最合适的词汇：",
        jlpt_reading: "请仔细阅读日语短文，选出最符合文意的一项：",
        jlpt_grammar: "根据日语语法规则，选择最正确的句子：",
        jlpt_ox: "请判断上方说明或日语句子是否正确：正确选 O，错误选 X。"
      }
    },

    en: {
      subjectHsk: "HSK Level 5",
      subjectIelts: "IELTS English",
      subjectJlpt: "JLPT Japanese",
      greeting: (u) => `Welcome, ${u}!`,
      historyBtn: "📜 History",
      historyBtnTitle: "View study history and score reports",
      autoTtsLabel: "🔊 Auto Audio",
      autoTtsTitle: "Automatically play native audio on question switch",
      ttsSpeedTitle: "Speech Speed Control",
      speedSlow: "0.8x (Slow)",
      speedNormal: "1.0x (Normal)",
      speedFast: "1.2x (Fast)",
      speedVFast: "1.5x (Very Fast)",
      voiceSelectTitle: "High-Quality Native Voice Engine",
      voiceAutoZh: "✨ Optimal Chinese Voice (Auto)",
      voiceAutoEn: "✨ Optimal US English Voice (Auto)",
      voiceAutoJa: "✨ Optimal Japanese Voice (Auto)",
      logoutTitle: "Log Out",

      hsk: {
        title: "HSK Smart Quiz",
        introTitle: "Select HSK Study Mode",
        introDesc: "Conquer core vocabulary, essential grammar, real listening, contextual idioms, and reading collocations with authentic native pronunciation.",
        modes: {
          vocab: { name: "Core Vocabulary", desc: "Hanzi/Pinyin ➔ Definition & practical examples" },
          grammar: { name: "Grammar & Word Order", desc: "Ba/Bei sentences, existential verbs & syntax" },
          listening: { name: "Listening Practice", desc: "Dialogue & passage comprehension questions" },
          chengyu: { name: "Four-Character Idioms", desc: "Contextual cloze & essential idioms" },
          cloze: { name: "Reading Part 1 Cloze", desc: "Quick answer! Standard collocations training" },
          reading: { name: "Reading Part 2 & 3 Passages", desc: "Graded passages (5-10 / 10-20 / 20-30 lines) & comprehension" },
          dictation: { name: "Speaking Dictation", desc: "Listen & repeat Chinese sentences with character diff" },
          ox: { name: "OX True/False Quiz", desc: "15 True/False questions across vocab, grammar & proverbs" },
          mixed: { name: "Comprehensive Mock Exam", desc: "Full simulation covering all sections" }
        }
      },
      ielts: {
        title: "IELTS Master Quiz",
        introTitle: "Select IELTS Band 5.0 ~ 8.0 Graded Prep Mode",
        introDesc: "Master IELTS across graded difficulty levels: Easy (Band 5.0), Medium (Band 5.5~6.5), and Hard (Band 6.5~8.0) across vocab, listening, idioms, cloze, grammar, and speaking dictation.",
        modes: {
          vocab: { name: "IELTS Core Vocab", desc: "Band 5.0 / 5.5~6.5 / 6.5~8.0 graded vocabulary & examples" },
          grammar: { name: "Writing Grammar & Syntax", desc: "Band 5.0 basics to Band 6.5~8.0 inversion & conditionals" },
          listening: { name: "Listening Practice", desc: "Section 1~4 conversations & lectures by Band level" },
          chengyu: { name: "Idioms & Phrases", desc: "Band 5.0~8.0 natural expressions for Speaking & Writing" },
          cloze: { name: "Collocation Cloze", desc: "Band-graded frequent fixed collocations" },
          reading: { name: "IELTS Reading Passages", desc: "Graded passages (5-10 / 10-20 / 20-30 lines) & paraphrasing" },
          dictation: { name: "Speaking Dictation", desc: "Band 5.0 / 5.5~6.5 / 6.5~8.0 speaking & listening dictation" },
          ox: { name: "OX True/False Quiz", desc: "15 True/False questions across vocab, grammar & proverbs" },
          mixed: { name: "Comprehensive Mock Exam", desc: "All-in-one test covering listening, vocab, grammar & OX" }
        },
        diffLabels: {
          "하": { label: "🟢 Easy (Band 5.0)", chip: "Easy (Band 5.0)", desc: "Band 5.0 essential daily vocab, Section 1 dialogue & short sentences" },
          "중": { label: "🟡 Medium (Band 5.5~6.5)", chip: "Med (Band 5.5~6.5)", desc: "Band 5.5~6.5 core collocations, Section 2~3 listening & practical grammar" },
          "상": { label: "🔴 Hard (Band 6.5~8.0)", chip: "Hard (Band 6.5~8.0)", desc: "Band 6.5~8.0 advanced academic vocabulary, Section 4 lectures & inversion" }
        }
      },
      jlpt: {
        title: "JLPT Japanese Smart Quiz",
        introTitle: "Select JLPT N5~N1 Japanese Study Mode",
        introDesc: "Master Japanese vocabulary (Kanji/Furigana), grammar patterns, listening comprehension, idioms, collocations, reading passages, and speaking dictation with native Japanese audio.",
        modes: {
          vocab: { name: "JLPT Core Vocabulary", desc: "Kanji & Furigana ➔ Meaning & authentic examples" },
          grammar: { name: "Grammar & Keigo (文法)", desc: "Particles, conjugations, causative/passive & honorifics" },
          listening: { name: "Listening Practice (聴解)", desc: "Daily & business Japanese dialogues & comprehension" },
          chengyu: { name: "Japanese Idioms (慣用句)", desc: "Essential Japanese idiomatic expressions & proverbs" },
          cloze: { name: "Collocation Cloze", desc: "Natural Japanese verb/noun & adverb collocations" },
          reading: { name: "Reading Passages (読解)", desc: "Short, medium, and long Japanese passages" },
          dictation: { name: "Japanese Speaking Dictation", desc: "Listen & repeat Japanese sentences with character diff" },
          ox: { name: "OX True/False Quiz", desc: "15 True/False questions across vocab, grammar & proverbs" },
          mixed: { name: "JLPT Full Mock Exam", desc: "All-in-one JLPT test across all skill areas" }
        }
      },

      srsTitle: "Spaced Repetition (SRS) Status",
      srsSubtitle: "Mastered questions graduate from tests; incorrect questions repeat until mastered.",
      srsResetBtn: "🔄 Reset Progress",
      srsResetBtnTitle: "Reset mastery and review history for current subject",
      srsMastered: "🎓 Mastered (Correct)",
      srsReview: "🔁 Review Queue (Wrong)",
      srsNew: "⏳ Unattempted",

      sectionMode: "1. Select Study Mode",
      sectionCount: "2. Question Count",
      sectionDiff: "3. Difficulty Level",

      count5: "5 Questions (Quick)",
      count10: "10 Questions (Recommended)",
      count15: "15 Questions (Intensive)",
      countAll: "All Questions",

      diffLabels: {
        "하": { label: "🟢 Easy (Basic)", chip: "Easy (Basic)", desc: "Short, clear core vocabulary & daily dialogue (30s / question)" },
        "중": { label: "🟡 Medium (Standard)", chip: "Medium (Standard)", desc: "Standard exam context, listening traps & collocations (1m / question)" },
        "상": { label: "🔴 Hard (Advanced)", chip: "Hard (Advanced)", desc: "Complex expository texts, deep reasoning & syntax (5m / question)" }
      },
      diffTimerEasy: "⏱️ 30s",
      diffTimerMid: "⏱️ 1m",
      diffTimerHard: "⏱️ 5m",
      timerBadgeTitle: "Per-question time limit (Hint unlocks automatically on timeout)",
      timerHintBadge: "⏰ Time's Up · Smart Hint",
      timerHintLimitInfo: (d, sec) => `Difficulty [${d}] time limit (${sec === 30 ? "30s" : sec === 60 ? "1m" : "5m"}) expired — use the hint below to solve!`,

      startBtn: "Start Quiz 🚀",

      progressText: (cur, total) => `Question ${cur} / ${total}`,
      currentScoreLabel: "Current Score:",
      quitBtn: "Quit",
      audioBtn: "Listen",
      audioBtnTitle: "Replay native pronunciation",
      srsReviewBadge: "🔁 Focused Review",
      listeningInstruction: "🎧 Listen carefully and answer the question",
      listeningSubtext: "(Like the real exam, questions are played via audio only)",
      listeningPlay: "Play Audio",
      listeningPause: "Pause",
      listeningResume: "Resume",
      listeningReplay: "Replay",
      listeningPausedStatus: "⏸️ Paused (click Resume to continue)",
      listeningFinishedStatus: "✅ Audio finished! Choose your answer.",
      listeningRestart: "🔄 Restart",
      listeningRestartTitle: "Restart dialogue from the beginning",
      defaultSubPrompt: "Choose the correct meaning of this word:",

      feedbackCorrectHsk: "🎉 Correct! (Marked as mastered and excluded next time)",
      feedbackWrongHsk: (ans) => `❌ Incorrect. The answer is [ ${ans} ]. (Added to review list)`,
      feedbackCorrectIelts: "🎉 Correct! (Marked as mastered and excluded next time)",
      feedbackWrongIelts: (ans) => `❌ Incorrect. The answer is [ ${ans} ]. (Added to review list)`,
      feedbackCorrectJlpt: "🎉 Correct! (Mastered & saved to JLPT progress)",
      feedbackWrongJlpt: (ans) => `❌ Incorrect. The answer is [ ${ans} ]. (Added to JLPT review queue)`,
      expCollocLabel: "💡 Key Collocation/Point:",
      expDetailLabel: "📌 Strategy & Analysis:",
      transcriptTitle: "📜 Listening Transcript (Dialogue Script)",
      transcriptAudioBtn: "Replay Transcript",
      transcriptQuestionBadge: "❓ Question",
      exampleCardTitle: "📝 Practical Example Sentence",
      exampleAudioBtn: "Listen Example",
      nextBtn: "Next Question ➔",

      resultPassHsk: "Target Achieved 🏆",
      resultPassIelts: "Band Target Achieved 🏆",
      resultPassJlpt: "JLPT Target Achieved 🏆",
      resultFail: "Needs Review 💡",
      resultCompleted: "Quiz Completed!",
      resultPassMsgHsk: "Great job! Mastered questions are saved. Future reviews will focus on mistakes.",
      resultPassMsgIelts: "Excellent work! Mastered items saved. Focus on incorrect answers next time.",
      resultPassMsgJlpt: "Subarashii! Mastered JLPT items are saved. Future quizzes will focus on your review queue.",
      resultFailMsg: "Incorrect questions will automatically reappear in future quizzes. Keep practicing!",
      resultDiffPrefix: "Difficulty: ",
      retryBtn: "Retry 🔄",
      viewHistoryBtn: "📜 View History",
      homeBtn: "Main Menu 🏠",

      historyTitleHsk: "My HSK Level 5 Study History",
      historyTitleIelts: "My IELTS Study History",
      historyTitleJlpt: "My JLPT Japanese Study History",
      statTotal: "Total Sessions",
      statAvg: "Average Accuracy",
      statPass: "Passed (60%+) Times",
      historyListHeader: "Session History List",
      clearHistoryBtn: "Clear All History",
      emptyHistory: "No study records yet.<br>Take your first quiz now! 💪",
      historyPassBadge: "Passed",
      historyFailBadge: "Review",

      navModeStudy: "Study Mode (Flashcards)",
      navModeQuiz: "Quiz Mode (Practice)",
      navModeResources: "Video Lessons (YouTube)",
      resultResourcesBtn: "🎬 Review on YouTube",
      resHeroTitleHsk: "🎬 HSK {lv} Curated YouTube Study Resources",
      resHeroDescHsk: "Verified YouTube lessons covering HSK 3.0 exam updates & full mocks, vocabulary loops, listening/reading/writing templates, and native channels.",
      resHeroTitleIelts: "🎬 IELTS YouTube Study Shortcuts",
      resHeroDescIelts: "Curated YouTube quick searches for Band 7.0+ Listening, Reading, Writing, and Speaking preparation.",
      resHeroTitleJlpt: "🎬 JLPT {lv} YouTube Study Shortcuts",
      resHeroDescJlpt: "Curated YouTube quick searches for JLPT {lv} grammar, listening, reading, and vocabulary practice.",
      resHsk30Banner: "HSK 3.0 Live (Dec 13, 2026) — 3,600 cumulative words · 72 items (110 min) · Reading paragraph ordering · Writing Q71 (4-panel 100 chars) + Q72 (200-char essay) · HSKK Advanced",
      resSearchPlaceholder: "Search channel, topic, or keyword (e.g., 3.0, Mandarin, template)...",
      resEmptyText: "No matching resources found. Try another keyword or category.",
      resCountLabel: "{n} Resources",
      resWatchBtn: "▶ Watch on YouTube ↗",
      resPlaylistBtn: "📑 Open Full Playlist ↗",
      resSearchBtn: "🔍 Search on YouTube ↗",
      resRoutineTitle: "Recommended 4-Week YouTube Routine (60–90 min/day)",
      resRoutineSubtitle: "Dual-track: HSK 3.0 new formats + proven high-view fluency courses",
      resBridgeTitle: "Finished watching? Lock it in with flashcards or SRS quizzes!",
      resBridgeDesc: "Reviewing immediately with spaced repetition boosts retention by 3x.",
      resGoStudyBtn: "📖 Flashcards",
      resGoQuizBtn: "📝 Start Quiz ➔",
      resCatAll: "✨ All",
      resCatHsk30: "🔥 HSK 3.0 & Mocks",
      resCatVocab: "📚 Vocab Loops",
      resCatListening: "🎧 Listening",
      resCatReading: "📖 Reading & Grammar",
      resCatWriting: "✍️ Writing Templates",
      resCatHskk: "🗣️ HSKK Speaking",
      resCatGlobal: "🌍 Native Channels",
      studyCatVocab: "Vocabulary",
      studyCatGrammar: "Core Grammar & Patterns",
      studyCatListening: "Listening (听力)",
      studyCatChengyuHsk: "Idioms (Chengyu)",
      studyCatChengyuIelts: "Idioms & Phrases",
      studyCatChengyuJlpt: "Japanese Idioms (慣用句)",
      tierElem: "Elementary",
      tierInter: "Intermediate",
      tierAdv: "Advanced",
      studyFlipPrompt: "Click to reveal meaning & examples",
      studyFlipBackPrompt: "Click to return to front",
      studyAutoplayOn: "Pause Auto Play",
      studyAutoplayOff: "Auto Play",
      studyPrevBtn: "Previous Card",
      studyNextBtn: "Next Card",
      studyFlipBtn: "Flip Card",
      studyBridgeTitle: "Ready to test your knowledge? Take the quiz right now!",
      studyBridgeDesc: "Reinforce what you studied with instant practice and SRS tracking.",
      studyBridgeBtn: "Take Quiz on this Topic",
      grammarBoxTitle: "📌 Grammar Formulas & Writing Tips",

      alertNoQuestions: "No questions available. Please reset progress to practice mastered items again.",
      confirmQuit: "Do you want to quit the current quiz and return to the main menu?",
      confirmResetProgress: (langName) => `Are you sure you want to reset mastery and review progress for ${langName}?`,
      alertResetProgress: "Progress has been reset. All questions are available again!",
      confirmClearHistory: "Are you sure you want to delete all study history records?",

      authWelcome: "👋 Welcome!",
      authSubtitle: "Sign in to continue your learning journey.",
      authIdPlaceholder: "Username",
      authPwPlaceholder: "Password",
      loginBtn: "Log In",
      authNoAccount: "Don't have an account? ",
      authGoSignup: "Sign Up",
      signupIdPlaceholder: "New Username",
      signupPwPlaceholder: "Password",
      signupPwConfirmPlaceholder: "Confirm Password",
      signupBtn: "Sign Up",
      authHaveAccount: "Already have an account? ",
      authGoLogin: "Log In",
      footerTitle: "New HSK 3.0 · IELTS · JLPT Multilingual Smart Learning",
      footerDesc: "Powered by Web Speech API Native Audio",
      oxTrueSub: "True (O)",
      oxFalseSub: "False (X)",

      prompts: {
        hsk_vocab_reverse: "Choose the Chinese word matching the given meaning:",
        hsk_vocab_meaning: "Choose the correct meaning of the Chinese word:",
        hsk_listening: "🎧 Listen to the dialogue and question, then choose the best answer:",
        hsk_chengyu_cloze: "Choose the four-character idiom that best fits [ ____ ]:",
        hsk_chengyu_meaning: "Choose the correct meaning of this four-character idiom:",
        hsk_cloze: "Choose the best word based on sentence context and collocation:",
        hsk_reading: "Read the passage carefully and select the best answer:",
        hsk_grammar: "Choose the sentence with correct grammar and word order:",
        hsk_ox: "Read the statement or sentence above and choose O (True) or X (False):",
        ielts_vocab_reverse: "Select the academic word that matches the meaning:",
        ielts_vocab_meaning: "Select the correct meaning for this academic word:",
        ielts_listening: "🎧 Listen carefully and select the most accurate answer:",
        ielts_idiom_cloze: "Choose the idiom that best fits the blank [ ____ ]:",
        ielts_idiom_meaning: "Select the correct meaning for this academic idiom:",
        ielts_cloze: "Select the natural academic collocation for the blank:",
        ielts_reading: "Read the passage carefully and select the best answer:",
        ielts_grammar: "Choose the sentence with flawless grammar and structure:",
        ielts_ox: "Read the statement or English sentence above and choose O (True) or X (False):",
        jlpt_vocab_reverse: "Select the Japanese word matching the given meaning:",
        jlpt_vocab_meaning: "Select the correct meaning for this Japanese word:",
        jlpt_listening: "🎧 Listen carefully to the Japanese dialogue and select the best answer:",
        jlpt_idiom_cloze: "Choose the Japanese idiom that best fits [ ____ ]:",
        jlpt_idiom_meaning: "Select the correct meaning of this Japanese idiom:",
        jlpt_cloze: "Select the natural Japanese collocation for the blank:",
        jlpt_reading: "Read the Japanese passage carefully and select the best answer:",
        jlpt_grammar: "Choose the sentence with correct Japanese grammar and structure:",
        jlpt_ox: "Read the statement or Japanese sentence above and choose O (True) or X (False):"
      }
    },

    ja: {
      subjectHsk: "HSK 5級",
      subjectIelts: "IELTS 英語",
      subjectJlpt: "JLPT 日本語",
      greeting: (u) => `ようこそ、${u}さん！`,
      historyBtn: "📜 学習履歴",
      historyBtnTitle: "学習履歴と成績リストを表示",
      autoTtsLabel: "🔊 自動音声",
      autoTtsTitle: "問題切り替え時にネイティブ音声を自動再生します",
      ttsSpeedTitle: "再生速度の調整",
      speedSlow: "0.8x (ゆっくり)",
      speedNormal: "1.0x (標準)",
      speedFast: "1.2x (速い)",
      speedVFast: "1.5x (とても速い)",
      voiceSelectTitle: "高音質ネイティブ音声の選択",
      voiceAutoZh: "✨ 最適な中国語音声 (自動)",
      voiceAutoEn: "✨ 最適な英語音声 (自動)",
      voiceAutoJa: "✨ 最適な日本語ネイティブ音声 (自動)",
      logoutTitle: "ログアウト",

      hsk: {
        title: "HSK スマートクイズ",
        introTitle: "HSK 実践学習モードを選択してください",
        introDesc: "必須語彙、核心文法、実践リスニング、四字熟語、読解コロケーションまでネイティブ音声で完全攻略。",
        modes: {
          vocab: { name: "必須語彙クイズ", desc: "漢字/ピンイン ➔ 意味と実用例文" },
          grammar: { name: "必須文法＆語順整序", desc: "把/被構文、存現文、接続詞と語順ルール" },
          listening: { name: "実践リスニング(听力)", desc: "男女の対話と短文を聞いて質問に答える" },
          chengyu: { name: "四字熟語(成語)クイズ", desc: "文脈穴埋め＆頻出成語の意味把握" },
          cloze: { name: "読解第1部分 穴埋め", desc: "頻出コロケーション(搭配)の瞬発トレーニング" },
          reading: { name: "読解第2・3部分 長文読解", desc: "初級・中級・上級の長文パッセージ読解" },
          dictation: { name: "スピーキング・ディクテーション", desc: "ネイティブ音声を聞いて復唱＆文字単位の精密比較" },
          ox: { name: "OX マルバツクイズ", desc: "単語・文法・ことわざの重要15問 O / X 判定" },
          mixed: { name: "総合実践模擬試験", desc: "リスニング・語彙・成語・文法・読解・OXの総合出題" }
        }
      },
      ielts: {
        title: "IELTS 英語マスタークイズ",
        introTitle: "IELTS Band 5.0〜8.0 目標スコア別モードを選択",
        introDesc: "語彙、リスニング、イディオム、コロケーション、文法、スピーキングをネイティブ発音でマスターしましょう。",
        modes: {
          vocab: { name: "IELTS 核心語彙", desc: "Band 5.0〜8.0 アカデミック必須語彙＆類義語" },
          grammar: { name: "ライティング必須文法", desc: "基礎文型から倒置・分詞構文・仮定法まで" },
          listening: { name: "実践リスニング", desc: "日常会話から学術講義までの聴解演習" },
          chengyu: { name: "イディオム＆慣用表現", desc: "スピーキング＆ライティング高得点表現" },
          cloze: { name: "コロケーション穴埋め", desc: "頻出アカデミック連語(Collocations)完成" },
          reading: { name: "IELTS 長文読解", desc: "レベル別パッセージ読解＆パラフレーズ推論" },
          dictation: { name: "スピーキング復唱練習", desc: "英文を聞いて正確に発音＆単語単位で精密比較" },
          ox: { name: "OX マルバツクイズ", desc: "単語・文法・英語ことわざの重要15問 O / X 判定" },
          mixed: { name: "総合実践模擬試験", desc: "全パート統合の実践テスト" }
        }
      },
      jlpt: {
        title: "JLPT 日本語スマートクイズ",
        introTitle: "JLPT N5〜N1 レベル別の実践学習モードを選択してください",
        introDesc: "文字・語彙、必須文法・敬語、実践聴解、慣用句・ことわざ、共起表現、長文読解、発音ディクテーションまで網羅。",
        modes: {
          vocab: { name: "文字・語彙 (Vocabulary)", desc: "漢字・ふりがな ➔ 意味と実践例文" },
          grammar: { name: "必須文法・敬語 (Grammar)", desc: "助詞・接続表現・使役受身・尊敬語・謙譲語" },
          listening: { name: "実践聴解 (Listening)", desc: "日常会話やビジネス対話を聞いて質問に解答" },
          chengyu: { name: "慣用句・ことわざ (Idioms)", desc: "頻出の慣用表現と文脈穴埋め" },
          cloze: { name: "共起表現・穴埋め (Cloze)", desc: "自然な日本語コロケーションと副詞の呼応" },
          reading: { name: "長文読解 (Reading)", desc: "短文・中文・長文パッセージの読解演習" },
          dictation: { name: "日本語シャドーイング・復唱", desc: "ネイティブ音声を聞いて発話し文字単位で精密判定" },
          ox: { name: "OX マルバツクイズ", desc: "単語・文法・日本語ことわざの重要15問 O / X 判定" },
          mixed: { name: "JLPT 総合模擬試験", desc: "聴解・語彙・慣用句・文法・読解・OXの総合出題" }
        }
      },

      srsTitle: "スマート反復学習 (SRS) 進捗状況",
      srsSubtitle: "正解した問題は卒業（出題除外）となり、間違えた問題はマスターするまで繰り返し出題されます。",
      srsResetBtn: "🔄 進捗リセット",
      srsResetBtnTitle: "現在の科目のマスターおよび復習記録を初期化します",
      srsMastered: "🎓 マスター済 (正解)",
      srsReview: "🔁 復習待ち (不正解)",
      srsNew: "⏳ 未挑戦の問題",

      sectionMode: "1. 学習モード選択",
      sectionCount: "2. 問題数の選択",
      sectionDiff: "3. 難易度の選択",

      count5: "5問 (クイック)",
      count10: "10問 (おすすめ)",
      count15: "15問 (集中)",
      countAll: "全問チャレンジ",

      diffLabels: {
        "하": { label: "🟢 初級 (基本)", chip: "初級 (基本)", desc: "短く明確な基礎語彙＆日常の短い対話 (1問 30秒)" },
        "중": { label: "🟡 中級 (実践)", chip: "中級 (実践)", desc: "標準レベルの文脈、ひっかけ聴解、頻出連語 (1問 1分)" },
        "상": { label: "🔴 上級 (応用)", chip: "上級 (応用)", desc: "複雑な長文論説、深い推論＆高度な文法構造 (1問 5分)" }
      },
      diffTimerEasy: "⏱️ 30秒",
      diffTimerMid: "⏱️ 1分",
      diffTimerHard: "⏱️ 5分",
      timerBadgeTitle: "制限時間（時間切れでスマートヒントが自動表示されます）",
      timerHintBadge: "⏰ 制限時間経過・スマートヒント",
      timerHintLimitInfo: (d, sec) => `難易度 [${d}] の制限時間（${sec === 30 ? "30秒" : sec === 60 ? "1分" : "5分"}）経過 — 下のヒントを参考に解答してください！`,

      startBtn: "クイズ開始 🚀",

      progressText: (cur, total) => `問題 ${cur} / ${total}`,
      currentScoreLabel: "現在のスコア:",
      quitBtn: "終了する",
      audioBtn: "音声を聞く",
      audioBtnTitle: "ネイティブ発音を再生",
      srsReviewBadge: "🔁 弱点集中復習",
      listeningInstruction: "🎧 会話を注意深く聞いて質問に答えてください",
      listeningSubtext: "(本番試験と同様、問題は音声のみで出題されます)",
      listeningPlay: "会話を再生",
      listeningPause: "一時停止",
      listeningResume: "再開する",
      listeningReplay: "もう一度聞く",
      listeningPausedStatus: "⏸️ 一時停止中（「再開する」で続きから再生）",
      listeningFinishedStatus: "✅ 再生完了！正しい選択肢を選んでください。",
      listeningRestart: "🔄 最初から",
      listeningRestartTitle: "会話を最初から再生します",
      defaultSubPrompt: "次の単語の正しい意味を選んでください：",

      feedbackCorrectHsk: "🎉 正解です！（マスター済として記録されました）",
      feedbackWrongHsk: (ans) => `❌ 不正解です。正解は [ ${ans} ] です。（復習リストに追加されました）`,
      feedbackCorrectIelts: "🎉 正解です！（マスター済として記録されました）",
      feedbackWrongIelts: (ans) => `❌ 不正解です。正解は [ ${ans} ] です。（復習リストに追加されました）`,
      feedbackCorrectJlpt: "🎉 正解です！（マスター済として記録されました）",
      feedbackWrongJlpt: (ans) => `❌ 不正解です。正解は [ ${ans} ] です。（復習リストに追加されました）`,
      expCollocLabel: "💡 重要コロケーション/ポイント:",
      expDetailLabel: "📌 攻略解説:",
      transcriptTitle: "📜 リスニングスクリプト (対話原文)",
      transcriptAudioBtn: "原文をもう一度聞く",
      transcriptQuestionBadge: "❓ 質問",
      exampleCardTitle: "📝 実践詳細例文",
      exampleAudioBtn: "例文を聞く",
      nextBtn: "次の問題へ ➔",

      resultPassHsk: "合格基準達成 🏆",
      resultPassIelts: "目標バンド達成 🏆",
      resultPassJlpt: "JLPT 合格圏達成 🏆",
      resultFail: "復習が必要 💡",
      resultCompleted: "クイズ完了！",
      resultPassMsgHsk: "素晴らしい！正解した問題は保存され、次回は間違えた問題を集中的に復習できます。",
      resultPassMsgIelts: "素晴らしい！マスターした語彙が記録されました。",
      resultPassMsgJlpt: "素晴らしい！正解した JLPT 問題はマスター処理されました。",
      resultFailMsg: "間違えた問題は次回のクイズで自動的に再出題されます。復習を続けましょう！",
      resultDiffPrefix: "難易度: ",
      retryBtn: "もう一度挑戦 🔄",
      viewHistoryBtn: "📜 学習履歴を見る",
      homeBtn: "メインメニュー 🏠",

      historyTitleHsk: "私の HSK 学習履歴",
      historyTitleIelts: "私の IELTS 学習履歴",
      historyTitleJlpt: "私の JLPT 日本語学習履歴",
      statTotal: "総学習回数",
      statAvg: "平均正答率",
      statPass: "合格(60%↑)回数",
      historyListHeader: "学習履歴リスト",
      clearHistoryBtn: "履歴をすべて削除",
      emptyHistory: "まだ学習履歴がありません。<br>最初のクイズに挑戦しましょう！💪",
      historyPassBadge: "合格",
      historyFailBadge: "要復習",

      navModeStudy: "学習モード (単語カード)",
      navModeQuiz: "実践クイズモード",
      navModeResources: "おすすめ動画 (YouTube)",
      resultResourcesBtn: "🎬 動画で復習",
      resHeroTitleHsk: "🎬 HSK {lv} おすすめ YouTube 講義・学習教材",
      resHeroDescHsk: "HSK 3.0 最新改訂の解説・模擬試験から単語リスニング、読解・作文テンプレート、ネイティブ動画まで検証済みリンクを厳選しました。",
      resHeroTitleIelts: "🎬 IELTS おすすめ YouTube 学習ショートカット",
      resHeroDescIelts: "IELTS Band 7.0+ 向けのリスニング・リーディング・ライティング・スピーキング動画検索リンクです。",
      resHeroTitleJlpt: "🎬 JLPT {lv} おすすめ YouTube 学習ショートカット",
      resHeroDescJlpt: "JLPT {lv} 合格に向けた文法・聴解・読解・語彙の動画検索リンクです。",
      resHsk30Banner: "2026年12月13日 HSK 3.0 全面施行対応 — 累計語彙 3,600語 · 72問(110分) · 読解段落並べ替え · 作文71~72番(4コマ100字+テーマ200字) · HSKK高級連携",
      resSearchPlaceholder: "チャンネル名やキーワードで検索 (例: 3.0, Mandarin, テンプレート)...",
      resEmptyText: "条件に合うおすすめ動画がありません。別のキーワードやカテゴリをお試しください。",
      resCountLabel: "全 {n} 件",
      resWatchBtn: "▶ YouTubeで見る ↗",
      resPlaylistBtn: "📑 再生リストを見る ↗",
      resSearchBtn: "🔍 YouTubeで検索 ↗",
      resRoutineTitle: "おすすめ 4週間 YouTube 独学ルーティン (1日 60〜90分)",
      resRoutineSubtitle: "HSK 3.0 新形式対策 ＋ 定番人気講義による聴解・語彙強化",
      resBridgeTitle: "動画でポイントを押さえたら、カード学習やクイズで定着させましょう！",
      resBridgeDesc: "視聴直後にフラッシュカードとSRSクイズで復習すると記憶定着率が3倍になります。",
      resGoStudyBtn: "📖 学習モード",
      resGoQuizBtn: "📝 実践クイズへ ➔",
      resCatAll: "✨ すべて",
      resCatHsk30: "🔥 HSK 3.0 対策・模試",
      resCatVocab: "📚 単語聞き流し",
      resCatListening: "🎧 リスニング",
      resCatReading: "📖 読解・文法",
      resCatWriting: "✍️ 作文・テンプレ",
      resCatHskk: "🗣️ HSKK 会話",
      resCatGlobal: "🌍 ネイティブ講座",
      studyCatVocab: "必須語彙",
      studyCatGrammar: "核心文法＆文型",
      studyCatListening: "実践聴解 (リスニング)",
      studyCatChengyuHsk: "四字熟語 (成語)",
      studyCatChengyuIelts: "イディオム (Idioms)",
      studyCatChengyuJlpt: "慣用句・ことわざ",
      tierElem: "初級 (基礎)",
      tierInter: "中級 (実践)",
      tierAdv: "上級 (応用)",
      studyFlipPrompt: "クリックして意味と例文を確認",
      studyFlipBackPrompt: "クリックして表面に戻る",
      studyAutoplayOn: "自動めくり停止",
      studyAutoplayOff: "自動めくり",
      studyPrevBtn: "前のカード",
      studyNextBtn: "次のカード",
      studyFlipBtn: "カードを裏返す",
      studyBridgeTitle: "学習した内容を今すぐ実践クイズでテストしましょう！",
      studyBridgeDesc: "学んだ内容をすぐにクイズで解き、スマート反復学習(SRS)に記録できます。",
      studyBridgeBtn: "このモードでクイズに挑戦",
      grammarBoxTitle: "📌 文法公式＆ポイント解説",

      alertNoQuestions: "出題できる問題がありません。進捗リセットから再度練習してください。",
      confirmQuit: "現在のクイズを中断してメインメニューに戻りますか？",
      confirmResetProgress: (langName) => `${langName} のマスターおよび復習記録をリセットしますか？`,
      alertResetProgress: "進捗がリセットされました。すべての問題に再挑戦できます。",
      confirmClearHistory: "すべての学習履歴を削除してもよろしいですか？",

      authWelcome: "👋 ようこそ！",
      authSubtitle: "学習を続けるにはログインしてください。",
      authIdPlaceholder: "ユーザーID",
      authPwPlaceholder: "パスワード",
      loginBtn: "ログイン",
      authNoAccount: "アカウントをお持ちでないですか？ ",
      authGoSignup: "新規登録",
      signupIdPlaceholder: "新しいユーザーID",
      signupPwPlaceholder: "パスワード",
      signupPwConfirmPlaceholder: "パスワード確認",
      signupBtn: "登録する",
      authHaveAccount: "すでにアカウントをお持ちですか？ ",
      authGoLogin: "ログイン",
      footerTitle: "New HSK 3.0 · IELTS · JLPT 多言語スマートラーニング",
      footerDesc: "Web Speech API 高音質ネイティブ発音対応",
      oxTrueSub: "正しい (True)",
      oxFalseSub: "誤り (False)",

      prompts: {
        hsk_vocab_reverse: "提示された意味に合う中国語の単語を選んでください：",
        hsk_vocab_meaning: "次の中国語単語の正しい意味を選んでください：",
        hsk_listening: "🎧 対話と質問をよく聞いて、正しい答えを選んでください：",
        hsk_chengyu_cloze: "文脈の空欄 [ ____ ] に最も適した四字熟語を選んでください：",
        hsk_chengyu_meaning: "次の四字熟語の正しい意味を選んでください：",
        hsk_cloze: "文脈とコロケーションを考慮して空欄に入る語を選んでください：",
        hsk_reading: "本文を注意深く読んで最も適切な選択肢を選んでください：",
        hsk_grammar: "文法規則と語順に合う最も正しい文を選んでください：",
        hsk_ox: "上の説明または中国語文が正しければ O、誤っていれば X を選んでください：",
        ielts_vocab_reverse: "意味に一致する英単語を選んでください：",
        ielts_vocab_meaning: "この英単語の正しい意味を選んでください：",
        ielts_listening: "🎧 音声を注意深く聞いて正しい答えを選んでください：",
        ielts_idiom_cloze: "空欄 [ ____ ] に最も適したイディオムを選んでください：",
        ielts_idiom_meaning: "この英語イディオムの正しい意味を選んでください：",
        ielts_cloze: "空欄に入る自然な英語コロケーションを選んでください：",
        ielts_reading: "パッセージを読んで最も適切な選択肢を選んでください：",
        ielts_grammar: "文法と構造が最も適切な英文を選んでください：",
        ielts_ox: "上の説明または英文が正しければ O、誤っていれば X を選んでください：",
        jlpt_vocab_reverse: "提示された意味に合う日本語の語彙を選んでください：",
        jlpt_vocab_meaning: "次の日本語語彙の正しい意味を選んでください：",
        jlpt_listening: "🎧 日本語の対話と質問をよく聞いて、最も適切な答えを選んでください：",
        jlpt_idiom_cloze: "文脈の空欄 [ ____ ] に最も適した慣用句を選んでください：",
        jlpt_idiom_meaning: "次の日本語慣用句・ことわざの正しい意味を選んでください：",
        jlpt_cloze: "文脈と自然な共起表現を考慮して空欄に入る語を選んでください：",
        jlpt_reading: "日本語の文章を注意深く読んで最も適切な選択肢を選んでください：",
        jlpt_grammar: "日本語の文法規則に最も合致する正しい文を選んでください：",
        jlpt_ox: "上の説明または日本語文が正しければ O、誤っていれば X を選んでください："
      }
    }
  };

  function getHskLevelLabel(level, uiLang) {
    const lv = String(level || currentHskLevel || "5");
    const lang = uiLang || currentUiLang || "ko";
    if (lang === "zh") {
      return lv === "7-9" ? "7~9级" : `${lv}级`;
    }
    if (lang === "ja") {
      return lv === "7-9" ? "7〜9級" : `${lv}級`;
    }
    if (lang === "en") {
      return lv === "7-9" ? "Lv. 7-9" : `Level ${lv}`;
    }
    return lv === "7-9" ? "7~9급" : `${lv}급`;
  }

  function getSubjectConfig(subject, uiLang) {
    const lang = uiLang || currentUiLang || "ko";
    const t = I18N[lang] || I18N.ko;
    const sub = (subject === "ielts") ? "ielts" : (subject === "jlpt" ? "jlpt" : "hsk");
    const conf = t[sub] || I18N.ko[sub];
    const lvLabel = getHskLevelLabel(currentHskLevel, lang);
    const badges = {
      hsk: `HSK ${currentHskLevel}`,
      ielts: "IELTS",
      jlpt: `JLPT ${currentJlptLevel}`
    };
    const icons = {
      hsk: { vocab: "🎯", grammar: "📑", listening: "🎧", chengyu: "🀄", cloze: "🔗", reading: "📖", dictation: "🎙️", ox: "⭕", mixed: "🎲" },
      ielts: { vocab: "🎯", grammar: "📑", listening: "🎧", chengyu: "💡", cloze: "🔗", reading: "📖", dictation: "🎙️", ox: "⭕", mixed: "🎲" },
      jlpt: { vocab: "🎯", grammar: "📑", listening: "🎧", chengyu: "🏮", cloze: "🔗", reading: "📖", dictation: "🎙️", ox: "⭕", mixed: "🎲" }
    };
    const modes = {};
    if (conf && conf.modes) {
      Object.keys(conf.modes).forEach(k => {
        modes[k] = {
          name: conf.modes[k].name,
          desc: conf.modes[k].desc,
          icon: (icons[sub] && icons[sub][k]) || "🎯"
        };
      });
    }

    let dynTitle = conf ? conf.title : "스마트 퀴즈";
    let dynIntroTitle = conf ? conf.introTitle : "";
    if (sub === "hsk") {
      if (lang === "zh") {
        dynTitle = `新 HSK ${lvLabel} 智能测试`;
        dynIntroTitle = `请选择 新 HSK ${lvLabel} 实战学习模式`;
      } else if (lang === "en") {
        dynTitle = `New HSK ${lvLabel} Smart Quiz`;
        dynIntroTitle = `Select New HSK ${lvLabel} Study Mode`;
      } else if (lang === "ja") {
        dynTitle = `新 HSK ${lvLabel} スマートクイズ`;
        dynIntroTitle = `新 HSK ${lvLabel} 実践学習モードを選択してください`;
      } else {
        dynTitle = `신 HSK ${lvLabel} 스마트 퀴즈`;
        dynIntroTitle = `실전 신 HSK ${lvLabel} 학습 모드를 선택하세요`;
      }
    } else if (sub === "jlpt") {
      if (lang === "zh") {
        dynTitle = `JLPT ${currentJlptLevel} 日语智能测验`;
        dynIntroTitle = `请选择 JLPT ${currentJlptLevel} 实战学习模式`;
      } else if (lang === "en") {
        dynTitle = `JLPT ${currentJlptLevel} Japanese Smart Quiz`;
        dynIntroTitle = `Select JLPT ${currentJlptLevel} Study Mode`;
      } else if (lang === "ja") {
        dynTitle = `JLPT ${currentJlptLevel} 日本語スマートクイズ`;
        dynIntroTitle = `JLPT ${currentJlptLevel} 実践学習モードを選択してください`;
      } else {
        dynTitle = `JLPT ${currentJlptLevel} 일본어 스마트 퀴즈`;
        dynIntroTitle = `실전 JLPT ${currentJlptLevel} 학습 모드를 선택하세요`;
      }
    }

    return {
      title: dynTitle,
      badge: badges[sub] || "QUIZ",
      introTitle: dynIntroTitle,
      introDesc: conf ? conf.introDesc : "",
      modes: modes
    };
  }

  const modeConfigs = {
    get hsk() { return getSubjectConfig("hsk", currentUiLang); },
    get ielts() { return getSubjectConfig("ielts", currentUiLang); },
    get jlpt() { return getSubjectConfig("jlpt", currentUiLang); }
  };

  function getDiffInfo(diff, uiLang) {
    const d = diff || "중";
    const lang = uiLang || currentUiLang || "ko";
    const t = I18N[lang] || I18N.ko;
    const subConf = (currentLanguage === "ielts" && t.ielts && t.ielts.diffLabels) ? t.ielts.diffLabels : t.diffLabels;
    const item = (subConf && subConf[d]) || (t.diffLabels && t.diffLabels[d]) || { label: "🟡 중 (실전)", chip: "중 (실전)", desc: "" };
    const clsMap = { "하": "green", "중": "yellow", "상": "red" };
    return {
      label: item.label,
      chip: item.chip,
      cls: clsMap[d] || "yellow",
      desc: item.desc
    };
  }

  const diffLabels = {
    get "하"() { return getDiffInfo("하", currentUiLang); },
    get "중"() { return getDiffInfo("중", currentUiLang); },
    get "상"() { return getDiffInfo("상", currentUiLang); }
  };

  function getLocalizedPrompt(q, uiLang) {
    if (!q) return "";
    const t = I18N[uiLang || currentUiLang || "ko"] || I18N.ko;
    if (q.promptKey && t.prompts && t.prompts[q.promptKey]) {
      return t.prompts[q.promptKey];
    }
    return q.prompt || t.defaultSubPrompt;
  }

  function updateUserGreeting(user) {
    const u = user !== undefined ? user : localStorage.getItem("loggedInUser");
    if (userGreeting) {
      if (u) {
        const t = I18N[currentUiLang] || I18N.ko;
        userGreeting.innerText = t.greeting(u);
      } else {
        userGreeting.innerText = "";
      }
    }
  }
  window.updateUserGreeting = updateUserGreeting;

  // 로그인/로그아웃 시 앱 상태 및 유저별 SRS 대시보드 즉시 동기화
  window.onAuthStateChanged = function (user) {
    stopListeningAudio();
    closeHistory();
    updateUserGreeting(user);
    updateSrsDashboard();
    showView("setup");
  };

  // UI 언어 적용 함수
  function applyUiLanguage(uiLang) {
    currentUiLang = uiLang || "ko";
    const t = I18N[currentUiLang] || I18N.ko;

    // 1. 언어 선택 탭 활성화 상태
    uiLangTabs.forEach(tab => {
      if (tab.getAttribute("data-ui-lang") === currentUiLang) {
        tab.classList.add("active");
      } else {
        tab.classList.remove("active");
      }
    });

    // 2. 과목 스위처 탭 텍스트 및 신 HSK 급수 바 / JLPT 급수 바 라벨
    const lvLabel = getHskLevelLabel(currentHskLevel, currentUiLang);
    if (tabHskText) tabHskText.textContent = `HSK ${lvLabel}`;
    if (tabIeltsText) tabIeltsText.textContent = t.subjectIelts;
    if (tabJlptText) tabJlptText.textContent = `${t.subjectJlpt || "JLPT 일본어"} (${currentJlptLevel})`;

    if (tierLabelElem && t.tierElem) tierLabelElem.textContent = t.tierElem;
    if (tierLabelInter && t.tierInter) tierLabelInter.textContent = t.tierInter;
    if (tierLabelAdv && t.tierAdv) tierLabelAdv.textContent = t.tierAdv;
    if (jlptTierElem && t.tierElem) jlptTierElem.textContent = t.tierElem;
    if (jlptTierInter && t.tierInter) jlptTierInter.textContent = t.tierInter;
    if (jlptTierAdv && t.tierAdv) jlptTierAdv.textContent = t.tierAdv;

    if (hskLevelTabs && hskLevelTabs.length > 0) {
      hskLevelTabs.forEach(btn => {
        const lv = btn.getAttribute("data-hsk-level");
        btn.textContent = getHskLevelLabel(lv, currentUiLang);
        btn.classList.toggle("active", lv === currentHskLevel);
      });
    }
    if (jlptLevelTabs && jlptLevelTabs.length > 0) {
      jlptLevelTabs.forEach(btn => {
        const lv = btn.getAttribute("data-jlpt-level");
        btn.textContent = lv;
        btn.classList.toggle("active", lv === currentJlptLevel);
      });
    }

    // 3. 헤더 및 소개 정보
    const conf = getSubjectConfig(currentLanguage, currentUiLang);
    if (logoBadge) logoBadge.textContent = conf.badge;
    if (appTitle) appTitle.textContent = conf.title;
    if (introTitle) introTitle.textContent = conf.introTitle;
    if (introDesc) introDesc.textContent = conf.introDesc;

    updateUserGreeting();
    if (logoutBtn) logoutBtn.title = t.logoutTitle;
    if (openHistoryBtn) {
      openHistoryBtn.textContent = t.historyBtn;
      openHistoryBtn.title = t.historyBtnTitle;
    }
    if (autoTtsLabel) autoTtsLabel.textContent = t.autoTtsLabel;
    if (ttsToggleWrap) ttsToggleWrap.title = t.autoTtsTitle;
    if (ttsSpeedSelect) ttsSpeedSelect.title = t.ttsSpeedTitle;
    if (optSpeedSlow) optSpeedSlow.textContent = t.speedSlow;
    if (optSpeedNormal) optSpeedNormal.textContent = t.speedNormal;
    if (optSpeedFast) optSpeedFast.textContent = t.speedFast;
    if (optSpeedVFast) optSpeedVFast.textContent = t.speedVFast || "1.5x";
    if (ttsVoiceSelect) ttsVoiceSelect.title = t.voiceSelectTitle;

    // 4. SRS 상태 카드
    if (srsTitle) srsTitle.textContent = t.srsTitle;
    if (srsSubtitle) srsSubtitle.textContent = t.srsSubtitle;
    if (resetProgressBtn) {
      resetProgressBtn.textContent = t.srsResetBtn;
      resetProgressBtn.title = t.srsResetBtnTitle;
    }
    if (srsMasteredLabel) srsMasteredLabel.textContent = t.srsMastered;
    if (srsReviewLabel) srsReviewLabel.textContent = t.srsReview;
    if (srsNewLabel) srsNewLabel.textContent = t.srsNew;

    // 5. 모드, 문항수, 난이도 선택 섹션 타이틀 및 버튼들
    if (navModeStudyText) navModeStudyText.textContent = t.navModeStudy;
    if (navModeQuizText) navModeQuizText.textContent = t.navModeQuiz;
    if (navModeResourcesText && t.navModeResources) navModeResourcesText.textContent = t.navModeResources;
    if (resultResourcesBtn && t.resultResourcesBtn) resultResourcesBtn.textContent = t.resultResourcesBtn;
    if (typeof updateResourcesStaticLabels === "function") updateResourcesStaticLabels(t);
    if (activeNavTab === "resources" && typeof renderResourcesView === "function") renderResourcesView();
    if (studyCatVocabText) studyCatVocabText.textContent = t.studyCatVocab;
    if (studyCatGrammarText) studyCatGrammarText.textContent = t.studyCatGrammar;
    if (studyCatListeningText && t.studyCatListening) studyCatListeningText.textContent = t.studyCatListening;
    if (studyCatChengyuText) {
      studyCatChengyuText.textContent = (currentLanguage === "hsk")
        ? t.studyCatChengyuHsk
        : (currentLanguage === "jlpt" ? (t.studyCatChengyuJlpt || "관용구·속담(慣用句)") : t.studyCatChengyuIelts);
    }
    if (cardFlipPromptText) cardFlipPromptText.textContent = t.studyFlipPrompt;
    if (cardFlipBackPromptText) cardFlipBackPromptText.textContent = t.studyFlipBackPrompt;
    if (studyAutoplayText) {
      studyAutoplayText.textContent = isStudyAutoplay ? t.studyAutoplayOn : t.studyAutoplayOff;
    }
    if (studyPrevText) studyPrevText.textContent = t.studyPrevBtn;
    if (studyNextText) studyNextText.textContent = t.studyNextBtn;
    if (studyFlipText) studyFlipText.textContent = t.studyFlipBtn;
    if (bridgeTitle) bridgeTitle.textContent = t.studyBridgeTitle;
    if (bridgeDesc) bridgeDesc.textContent = t.studyBridgeDesc;
    if (bridgeBtnText) bridgeBtnText.textContent = t.studyBridgeBtn;
    if (cardGrammarTitle) cardGrammarTitle.textContent = t.grammarBoxTitle;

    if (sectionModeTitle) sectionModeTitle.textContent = t.sectionMode;
    if (sectionCountTitle) sectionCountTitle.textContent = t.sectionCount;
    if (sectionDiffTitle) sectionDiffTitle.textContent = t.sectionDiff;

    if (countBtn5) countBtn5.textContent = t.count5;
    if (countBtn10) countBtn10.textContent = t.count10;
    if (countBtn15) countBtn15.textContent = t.count15;
    if (countBtnAll) countBtnAll.textContent = t.countAll;

    diffBtns.forEach(btn => {
      const d = btn.getAttribute("data-diff");
      const dInfo = getDiffInfo(d, currentUiLang);
      const b = btn.querySelector(".diff-badge");
      const desc = btn.querySelector(".diff-desc");
      if (b) b.textContent = dInfo.label;
      if (desc) desc.textContent = dInfo.desc;
    });
    if (diffTimerEasy && t.diffTimerEasy) diffTimerEasy.textContent = t.diffTimerEasy;
    if (diffTimerMid && t.diffTimerMid) diffTimerMid.textContent = t.diffTimerMid;
    if (diffTimerHard && t.diffTimerHard) diffTimerHard.textContent = t.diffTimerHard;
    if (quizTimerBadge && t.timerBadgeTitle) quizTimerBadge.title = t.timerBadgeTitle;

    if (startBtn) startBtn.textContent = t.startBtn;
    renderModeGrid();

    // 6. 퀴즈 화면 라벨 및 컨트롤
    if (scoreLabel) scoreLabel.textContent = t.currentScoreLabel;
    if (quitBtn) quitBtn.textContent = t.quitBtn;
    if (ttsBtnText) ttsBtnText.textContent = t.audioBtn;
    if (ttsBtn) ttsBtn.title = t.audioBtnTitle;
    if (questionSrsBadge) questionSrsBadge.textContent = t.srsReviewBadge;
    if (listeningStatusText && !isListeningPlaying && !isListeningPaused) {
      listeningStatusText.textContent = t.listeningInstruction;
    }
    if (listeningSubtext) listeningSubtext.textContent = t.listeningSubtext;
    if (listeningRestartLabel) listeningRestartLabel.textContent = t.listeningRestart;
    if (listeningRestartBtn) listeningRestartBtn.title = t.listeningRestartTitle;

    if (expCollocLabel) expCollocLabel.textContent = t.expCollocLabel;
    if (expDetailLabel) expDetailLabel.textContent = t.expDetailLabel;
    if (transcriptTitle) transcriptTitle.textContent = t.transcriptTitle;
    if (transcriptAudioBtnText) transcriptAudioBtnText.textContent = t.transcriptAudioBtn;
    if (transcriptAudioBtn) transcriptAudioBtn.title = t.transcriptAudioBtn;
    if (transcriptQuestionBadge) transcriptQuestionBadge.textContent = t.transcriptQuestionBadge;
    if (exampleCardTitle) exampleCardTitle.textContent = t.exampleCardTitle;
    if (expAudioBtnText) expAudioBtnText.textContent = t.exampleAudioBtn;
    if (expAudioBtn) expAudioBtn.title = t.exampleAudioBtn;
    if (nextBtn) nextBtn.textContent = t.nextBtn;

    if (quizView && quizView.classList.contains("active") && questions.length > 0) {
      const meta = conf.modes[currentMode] || { name: "퀴즈", icon: "🎯" };
      if (quizModeTag) quizModeTag.textContent = `${meta.icon} ${meta.name}`;
      const curDInfo = getDiffInfo(currentDifficulty, currentUiLang);
      if (quizDiffTag) quizDiffTag.textContent = curDInfo.label;
      if (progressText) progressText.textContent = t.progressText(currentIndex + 1, questions.length);
      const curQ = questions[currentIndex];
      if (curQ && subPrompt) subPrompt.textContent = getLocalizedPrompt(curQ, currentUiLang);
      if (curQ && questionTimerExpired && timerHintBox && !timerHintBox.classList.contains("hidden")) {
        const qDiff = curQ.difficulty || currentDifficulty || "중";
        if (timerHintBadge && t.timerHintBadge) timerHintBadge.textContent = t.timerHintBadge;
        if (timerHintLimitInfo && t.timerHintLimitInfo) {
          timerHintLimitInfo.textContent = t.timerHintLimitInfo(qDiff, questionTimeLimit);
        }
        if (timerHintContent) {
          timerHintContent.innerHTML = buildQuestionHint(curQ, currentUiLang);
        }
      }
    }

    // 7. 결과 화면 번역
    if (resultTitle) resultTitle.textContent = t.resultCompleted;
    if (retryBtn) retryBtn.textContent = t.retryBtn;
    if (viewHistoryBtn) viewHistoryBtn.textContent = t.viewHistoryBtn;
    if (homeBtn) homeBtn.textContent = t.homeBtn;
    if (resultView && resultView.classList.contains("active") && questions.length > 0) {
      const pct = Math.round((score / questions.length) * 100);
      const isPass = pct >= 60;
      const curDInfo = getDiffInfo(currentDifficulty, currentUiLang);
      if (resultDiffBadge) resultDiffBadge.textContent = `${t.resultDiffPrefix}${curDInfo.label}`;
      if (isPass) {
        if (resultBadge) {
          resultBadge.textContent = (currentLanguage === "hsk")
            ? t.resultPassHsk
            : (currentLanguage === "jlpt" ? (t.resultPassJlpt || t.resultPassHsk) : t.resultPassIelts);
        }
        if (resultMessage) {
          resultMessage.textContent = (currentLanguage === "hsk")
            ? t.resultPassMsgHsk
            : (currentLanguage === "jlpt" ? (t.resultPassMsgJlpt || t.resultPassMsgHsk) : t.resultPassMsgIelts);
        }
      } else {
        if (resultBadge) resultBadge.textContent = t.resultFail;
        if (resultMessage) resultMessage.textContent = t.resultFailMsg;
      }
    }

    // 8. 학습 기록 모달
    const dynHistoryTitleHsk = (currentUiLang === "zh")
      ? `我的 新 HSK ${lvLabel} 学习记录`
      : (currentUiLang === "en")
        ? `My New HSK ${lvLabel} Study History`
        : (currentUiLang === "ja")
          ? `私の 新 HSK ${lvLabel} 学習履歴`
          : `나의 신 HSK ${lvLabel} 학습 기록`;
    const dynHistoryTitleJlpt = (currentUiLang === "zh")
      ? `我的 JLPT ${currentJlptLevel} 学习记录`
      : (currentUiLang === "en")
        ? `My JLPT ${currentJlptLevel} Study History`
        : (currentUiLang === "ja")
          ? `私の JLPT ${currentJlptLevel} 学習履歴`
          : `나의 JLPT ${currentJlptLevel} 일본어 학습 기록`;
    if (historyModalTitle) {
      historyModalTitle.textContent = (currentLanguage === "hsk")
        ? dynHistoryTitleHsk
        : (currentLanguage === "jlpt" ? dynHistoryTitleJlpt : t.historyTitleIelts);
    }
    if (statTotalLabel) statTotalLabel.textContent = t.statTotal;
    if (statAvgLabel) statAvgLabel.textContent = t.statAvg;
    if (statPassLabel) statPassLabel.textContent = t.statPass;
    if (historyListHeaderTitle) historyListHeaderTitle.textContent = t.historyListHeader;
    if (clearHistoryBtn) clearHistoryBtn.textContent = t.clearHistoryBtn;
    if (historyModal && !historyModal.classList.contains("hidden")) {
      renderHistoryModal();
    }

    // 9. Auth 화면
    if (authTitle) authTitle.textContent = t.authWelcome;
    if (authDesc) authDesc.textContent = t.authSubtitle;
    if (authId) authId.placeholder = t.authIdPlaceholder;
    if (authPw) authPw.placeholder = t.authPwPlaceholder;
    if (loginBtn) loginBtn.textContent = t.loginBtn;
    if (authNoAccText) authNoAccText.textContent = t.authNoAccount;
    if (goSignup) goSignup.textContent = t.authGoSignup;
    if (signupId) signupId.placeholder = t.signupIdPlaceholder;
    if (signupPw) signupPw.placeholder = t.signupPwPlaceholder;
    if (signupPwConfirm) signupPwConfirm.placeholder = t.signupPwConfirmPlaceholder;
    if (signupBtn) signupBtn.textContent = t.signupBtn;
    if (authHaveAccText) authHaveAccText.textContent = t.authHaveAccount;
    if (goLogin) goLogin.textContent = t.authGoLogin;

    // 10. 푸터
    if (footerText1) footerText1.textContent = t.footerTitle;
    if (footerText2) footerText2.textContent = t.footerDesc;

    initVoices();
  }

  function syncArchStore(overrides = {}) {
    if (typeof window === "undefined" || !window.hskStore) return;
    const store = window.hskStore;
    if (overrides.subject !== undefined) {
      store.dispatch({ type: "SET_SUBJECT", payload: overrides.subject });
    }
    if (overrides.level !== undefined) {
      store.dispatch({ type: "SET_LEVEL", payload: { subject: overrides.subject || currentLanguage, level: overrides.level } });
    }
    if (overrides.uiLang !== undefined) {
      store.dispatch({ type: "SET_UI_LANG", payload: overrides.uiLang });
    }
    if (overrides.navMode !== undefined) {
      store.dispatch({ type: "SET_NAV_MODE", payload: overrides.navMode });
    }
    if (overrides.quizConfig) {
      store.dispatch({ type: "SET_QUIZ_CONFIG", payload: overrides.quizConfig });
    }
    if (overrides.srsSummary) {
      store.dispatch({ type: "SET_SRS_SUMMARY", payload: overrides.srsSummary });
    }
    if (overrides.timer) {
      store.dispatch({ type: "SET_TIMER", payload: overrides.timer });
    }
  }

  function setUiLanguage(uiLang) {
    currentUiLang = uiLang;
    localStorage.setItem("preferred_ui_lang", uiLang);
    applyUiLanguage(uiLang);
    syncArchStore({ uiLang: currentUiLang });
  }

  // 1. JSON 분리 아키텍처: 런타임 JSON 핫로드 및 ID 기준 자동 병합(Upsert) 엔진
  const CUSTOM_JSON_STORAGE_KEY = "polyglot_custom_json_patch";

  function getItemUniqueKey(it) {
    if (!it || typeof it !== "object") return "";
    return String(it.id || it.word || it.chengyu || it.idiom || it.question || it.sentence || "").trim();
  }

  function mergeItemLists(baseList = [], patchList = []) {
    if (!Array.isArray(patchList) || patchList.length === 0) {
      return Array.isArray(baseList) ? [...baseList] : [];
    }
    const result = Array.isArray(baseList) ? [...baseList] : [];
    const idxMap = new Map();
    result.forEach((it, idx) => {
      const k = getItemUniqueKey(it);
      if (k) idxMap.set(k, idx);
    });
    patchList.forEach((it) => {
      if (!it || typeof it !== "object") return;
      const k = getItemUniqueKey(it);
      if (k && idxMap.has(k)) {
        result[idxMap.get(k)] = { ...result[idxMap.get(k)], ...it };
      } else {
        if (k) idxMap.set(k, result.length);
        result.push(it);
      }
    });
    return result;
  }

  function mergeDatasetObj(baseObj = {}, patchObj = {}) {
    if (!patchObj || typeof patchObj !== "object") return baseObj;
    const merged = { ...baseObj };
    const modeKeys = ["vocab", "grammar", "listening", "chengyu", "idioms", "colloc", "cloze", "reading", "dictation", "ox"];
    modeKeys.forEach((mk) => {
      if (Array.isArray(patchObj[mk])) {
        merged[mk] = mergeItemLists(merged[mk] || [], patchObj[mk]);
      }
    });
    return merged;
  }

  function getSavedCustomJsonPatch() {
    try {
      const raw = localStorage.getItem(CUSTOM_JSON_STORAGE_KEY);
      return raw ? JSON.parse(raw) : { hskLevels: {}, ielts: {}, jlptLevels: {} };
    } catch (e) {
      return { hskLevels: {}, ielts: {}, jlptLevels: {} };
    }
  }

  function applySavedCustomJsonPatch() {
    const saved = getSavedCustomJsonPatch();
    if (saved && saved.hskLevels && hskLevelsData) {
      Object.keys(saved.hskLevels).forEach((lv) => {
        if (hskLevelsData[lv]) {
          hskLevelsData[lv] = mergeDatasetObj(hskLevelsData[lv], saved.hskLevels[lv]);
        }
      });
    }
    if (saved && saved.ielts) {
      ieltsData = mergeDatasetObj(ieltsData, saved.ielts);
    }
    if (saved && saved.jlptLevels && jlptLevelsData) {
      Object.keys(saved.jlptLevels).forEach((lv) => {
        if (jlptLevelsData[lv]) {
          jlptLevelsData[lv] = mergeDatasetObj(jlptLevelsData[lv], saved.jlptLevels[lv]);
        }
      });
    }
    if (hskLevelsData && hskLevelsData[currentHskLevel]) {
      hskData = hskLevelsData[currentHskLevel];
    }
    if (jlptLevelsData && jlptLevelsData[currentJlptLevel]) {
      jlptData = jlptLevelsData[currentJlptLevel];
    }
  }

  async function fetchJsonSafe(pathUrl) {
    if (typeof fetch !== "function") return null;
    try {
      const sep = pathUrl.includes("?") ? "&" : "?";
      const res = await fetch(`${pathUrl}${sep}cb=${Date.now()}`, { cache: "no-store" });
      if (!res || !res.ok) return null;
      return await res.json();
    } catch (e) {
      return null;
    }
  }

  async function syncExternalJsonFiles() {
    if (typeof fetch !== "function") return false;
    try {
      const levelKeys = ["1", "2", "3", "4", "5", "6", "7-9"];
      const levelPromises = levelKeys.map((lv) => fetchJsonSafe(`vocab/levels/hsk${lv}.json`));
      const jlptKeys = ["N5", "N4", "N3", "N2", "N1"];
      const jlptPromises = jlptKeys.map((lv) => fetchJsonSafe(`jlpt/levels/jlpt_${lv.toLowerCase()}.json`));
      const [
        lv1, lv2, lv3, lv4, lv5, lv6, lv79,
        jN5, jN4, jN3, jN2, jN1,
        hv, hc, hch, hcl, hg, hl, hd, hrd, hox,
        iv, il, ii, ic, ig, idic, ird, iox,
        jox,
        customJson
      ] = await Promise.all([
        ...levelPromises,
        ...jlptPromises,
        fetchJsonSafe("vocab/hsk5_core_vocabulary.json"),
        fetchJsonSafe("vocab/hsk5_collocations.json"),
        fetchJsonSafe("vocab/hsk5_chengyu.json"),
        fetchJsonSafe("vocab/hsk5_cloze.json"),
        fetchJsonSafe("vocab/hsk5_grammar.json"),
        fetchJsonSafe("vocab/hsk5_listening.json"),
        fetchJsonSafe("vocab/hsk5_dictation.json"),
        fetchJsonSafe("vocab/hsk5_reading.json"),
        fetchJsonSafe("vocab/hsk5_ox.json"),
        fetchJsonSafe("ielts/ielts_vocab.json"),
        fetchJsonSafe("ielts/ielts_listening.json"),
        fetchJsonSafe("ielts/ielts_idioms.json"),
        fetchJsonSafe("ielts/ielts_cloze.json"),
        fetchJsonSafe("ielts/ielts_grammar.json"),
        fetchJsonSafe("ielts/ielts_dictation.json"),
        fetchJsonSafe("ielts/ielts_reading.json"),
        fetchJsonSafe("ielts/ielts_ox.json"),
        fetchJsonSafe("jlpt/jlpt_ox.json"),
        fetchJsonSafe("vocab/custom_questions.json")
      ]);

      if (!hskLevelsData) hskLevelsData = {};
      const fetchedLevels = { "1": lv1, "2": lv2, "3": lv3, "4": lv4, "5": lv5, "6": lv6, "7-9": lv79 };
      Object.keys(fetchedLevels).forEach((lv) => {
        if (fetchedLevels[lv]) {
          hskLevelsData[lv] = mergeDatasetObj(hskLevelsData[lv] || {}, fetchedLevels[lv]);
        }
      });

      if (!jlptLevelsData) jlptLevelsData = {};
      const fetchedJlpt = { N5: jN5, N4: jN4, N3: jN3, N2: jN2, N1: jN1 };
      Object.keys(fetchedJlpt).forEach((lv) => {
        if (fetchedJlpt[lv]) {
          jlptLevelsData[lv] = mergeDatasetObj(jlptLevelsData[lv] || {}, fetchedJlpt[lv]);
        }
      });

      const hsk5Individual = {};
      if (Array.isArray(hv)) hsk5Individual.vocab = hv;
      if (Array.isArray(hc)) hsk5Individual.colloc = hc;
      if (Array.isArray(hch)) hsk5Individual.chengyu = hch;
      if (Array.isArray(hcl)) hsk5Individual.cloze = hcl;
      if (Array.isArray(hg)) hsk5Individual.grammar = hg;
      if (Array.isArray(hl)) hsk5Individual.listening = hl;
      if (Array.isArray(hd)) hsk5Individual.dictation = hd;
      if (Array.isArray(hrd)) hsk5Individual.reading = hrd;
      if (Array.isArray(hox)) hsk5Individual.ox = hox;
      if (Object.keys(hsk5Individual).length > 0) {
        hskLevelsData["5"] = mergeDatasetObj(hskLevelsData["5"] || {}, hsk5Individual);
      }

      const ieltsIndividual = {};
      if (Array.isArray(iv)) ieltsIndividual.vocab = iv;
      if (Array.isArray(il)) ieltsIndividual.listening = il;
      if (Array.isArray(ii)) ieltsIndividual.idioms = ii;
      if (Array.isArray(ic)) ieltsIndividual.cloze = ic;
      if (Array.isArray(ig)) ieltsIndividual.grammar = ig;
      if (Array.isArray(idic)) ieltsIndividual.dictation = idic;
      if (Array.isArray(ird)) ieltsIndividual.reading = ird;
      if (Array.isArray(iox)) ieltsIndividual.ox = iox;
      if (Object.keys(ieltsIndividual).length > 0) {
        ieltsData = mergeDatasetObj(ieltsData || {}, ieltsIndividual);
      }

      if (Array.isArray(jox) && jox.length > 0) {
        jlptLevelsData["N2"] = mergeDatasetObj(jlptLevelsData["N2"] || {}, { ox: jox });
      }

      if (customJson && typeof customJson === "object") {
        if (customJson.hskLevels) {
          Object.keys(customJson.hskLevels).forEach((lv) => {
            if (hskLevelsData[lv]) {
              hskLevelsData[lv] = mergeDatasetObj(hskLevelsData[lv], customJson.hskLevels[lv]);
            }
          });
        }
        if (customJson.ielts) {
          ieltsData = mergeDatasetObj(ieltsData, customJson.ielts);
        }
        if (customJson.jlptLevels) {
          Object.keys(customJson.jlptLevels).forEach((lv) => {
            if (jlptLevelsData[lv]) {
              jlptLevelsData[lv] = mergeDatasetObj(jlptLevelsData[lv], customJson.jlptLevels[lv]);
            }
          });
        }
      }

      applySavedCustomJsonPatch();
      if (hskLevelsData[currentHskLevel]) {
        hskData = hskLevelsData[currentHskLevel];
      }
      if (jlptLevelsData[currentJlptLevel]) {
        jlptData = jlptLevelsData[currentJlptLevel];
      }
      if (window.APP_DATA) {
        window.APP_DATA.hskLevels = hskLevelsData;
        window.APP_DATA.hsk = hskLevelsData["5"] || hskData;
        window.APP_DATA.ielts = ieltsData;
        window.APP_DATA.jlptLevels = jlptLevelsData;
        window.APP_DATA.jlpt = jlptLevelsData["N2"] || jlptData;
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  async function loadData(forceFetch = false) {
    if (window.APP_DATA) {
      // 딥카피로 베이스라인 초기화 후 JSON 패치 적용
      hskLevelsData = JSON.parse(JSON.stringify(window.APP_DATA.hskLevels || window.HSK_LEVELS_DATA || {}));
      ieltsData = JSON.parse(JSON.stringify(window.APP_DATA.ielts || {}));
      jlptLevelsData = JSON.parse(JSON.stringify(window.APP_DATA.jlptLevels || window.JLPT_LEVELS_DATA || {}));
      if (!hskLevelsData["5"] && window.APP_DATA.hsk) {
        hskLevelsData["5"] = JSON.parse(JSON.stringify(window.APP_DATA.hsk));
      }
      if (!jlptLevelsData["N2"] && window.APP_DATA.jlpt) {
        jlptLevelsData["N2"] = JSON.parse(JSON.stringify(window.APP_DATA.jlpt));
      }
      applySavedCustomJsonPatch();
      hskData = (hskLevelsData && hskLevelsData[currentHskLevel]) || window.APP_DATA.hsk || {};
      jlptData = (jlptLevelsData && jlptLevelsData[currentJlptLevel]) || window.APP_DATA.jlpt || {};
    } else if (window.HSK_LEVELS_DATA) {
      hskLevelsData = JSON.parse(JSON.stringify(window.HSK_LEVELS_DATA));
      if (window.JLPT_LEVELS_DATA) {
        jlptLevelsData = JSON.parse(JSON.stringify(window.JLPT_LEVELS_DATA));
      }
      applySavedCustomJsonPatch();
      hskData = hskLevelsData[currentHskLevel] || {};
      jlptData = (jlptLevelsData && jlptLevelsData[currentJlptLevel]) || {};
    } else if (window.HSK5_DATA) {
      hskData = JSON.parse(JSON.stringify(window.HSK5_DATA));
    }

    // 소프트웨어 재빌드 없이 외부 .json 파일 변경분이 있으면 실시간 병합
    await syncExternalJsonFiles();
    if (forceFetch) {
      renderModeGrid();
      updateSrsDashboard();
      if (activeNavTab === "study") loadStudyItems();
    }
  }

  // 2. 스마트 오답/마스터(SRS) 진행 상태 관리
  function getMasteryState() {
    try {
      const raw = localStorage.getItem(getMasteryKey());
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function getCurrentMasteryPrefix() {
    if (currentLanguage === "hsk") {
      return currentHskLevel === "5" ? "hsk_" : `hsk${currentHskLevel}_`;
    }
    if (currentLanguage === "jlpt") {
      return `jlpt_${currentJlptLevel}_`;
    }
    return `${currentLanguage}_`;
  }

  function getItemKey(lang, item) {
    if (!item) return "";
    const mainId = item.id || item.word || item.chengyu || item.idiom ||
                   (item.question ? item.question.slice(0, 18) : "") ||
                   (item.sentence ? item.sentence.slice(0, 18) : "");
    if (lang === "hsk" && currentHskLevel !== "5") {
      return `hsk${currentHskLevel}_${mainId}`;
    }
    if (lang === "jlpt") {
      return `jlpt_${currentJlptLevel}_${mainId}`;
    }
    return `${lang}_${mainId}`;
  }

  function updateItemMastery(lang, rawItem, isCorrect) {
    if (!rawItem) return;
    const key = getItemKey(lang, rawItem);
    const mastery = getMasteryState();
    const entry = mastery[key] || { correctCount: 0, wrongCount: 0, status: "new" };

    if (isCorrect) {
      entry.correctCount = (entry.correctCount || 0) + 1;
      entry.status = "mastered"; // 맞춘 문제는 '마스터 완료' (다음 시도 출제 제외)
    } else {
      entry.wrongCount = (entry.wrongCount || 0) + 1;
      entry.status = "review"; // 틀린 문제는 '집중 복습' (다음 시도 우선 출제)
    }
    entry.lastUpdated = Date.now();
    mastery[key] = entry;

    try {
      localStorage.setItem(getMasteryKey(), JSON.stringify(mastery));
    } catch (e) {}

    updateSrsDashboard();
  }

  function updateSrsDashboard() {
    const mastery = getMasteryState();
    let totalItemsCount = 0;

    if (currentLanguage === "hsk") {
      const hskOxLen = (hskData.ox && hskData.ox.length > 0)
        ? hskData.ox.length
        : (hskLevelsData?.["5"]?.ox?.length || window.APP_DATA?.hsk?.ox?.length || 0);
      totalItemsCount = (hskData.vocab?.length || 0) +
                        (hskData.listening?.length || 0) +
                        (hskData.chengyu?.length || 0) +
                        (hskData.cloze?.length || 0) +
                        (hskData.reading?.length || 0) +
                        (hskData.grammar?.length || 0) +
                        (hskData.dictation?.length || 0) +
                        hskOxLen;
    } else if (currentLanguage === "jlpt") {
      const jlptOxLen = (jlptData.ox && jlptData.ox.length > 0)
        ? jlptData.ox.length
        : (jlptLevelsData?.["N2"]?.ox?.length || window.APP_DATA?.jlpt?.ox?.length || 0);
      totalItemsCount = (jlptData.vocab?.length || 0) +
                        (jlptData.listening?.length || 0) +
                        ((jlptData.idioms || jlptData.chengyu)?.length || 0) +
                        (jlptData.cloze?.length || 0) +
                        (jlptData.reading?.length || 0) +
                        (jlptData.grammar?.length || 0) +
                        (jlptData.dictation?.length || 0) +
                        jlptOxLen;
    } else {
      totalItemsCount = (ieltsData.vocab?.length || 0) +
                        (ieltsData.listening?.length || 0) +
                        (ieltsData.idioms?.length || 0) +
                        (ieltsData.cloze?.length || 0) +
                        (ieltsData.reading?.length || 0) +
                        (ieltsData.grammar?.length || 0) +
                        (ieltsData.dictation?.length || 0) +
                        (ieltsData.ox?.length || 0);
    }

    let mastered = 0;
    let review = 0;
    const prefix = getCurrentMasteryPrefix();

    Object.keys(mastery).forEach(k => {
      if (k.startsWith(prefix)) {
        if (mastery[k].status === "mastered") mastered++;
        else if (mastery[k].status === "review") review++;
      }
    });

    const remaining = Math.max(0, totalItemsCount - (mastered + review));

    if (srsMasteredCount) srsMasteredCount.textContent = mastered;
    if (srsReviewCount) srsReviewCount.textContent = review;
    if (srsNewCount) srsNewCount.textContent = remaining;
    syncArchStore({ srsSummary: { mastered, review, newCount: remaining } });
  }

  function resetCurrentLangProgress() {
    const mastery = getMasteryState();
    const prefix = getCurrentMasteryPrefix();
    Object.keys(mastery).forEach(k => {
      if (k.startsWith(prefix)) {
        delete mastery[k];
      }
    });
    localStorage.setItem(getMasteryKey(), JSON.stringify(mastery));
    updateSrsDashboard();
  }

  // 3. 다국어 고음질 음성(TTS) 탐색 및 정렬
  function initVoices() {
    if (!("speechSynthesis" in window)) return;
    const allVoices = window.speechSynthesis.getVoices();
    const t = I18N[currentUiLang] || I18N.ko;

    if (currentLanguage === "hsk") {
      const zhVoices = allVoices.filter(v =>
        v.lang === "zh-CN" || v.lang === "zh_CN" || v.lang.startsWith("zh") || v.lang.includes("cmn")
      );

      function zhScore(v) {
        const name = v.name.toLowerCase();
        if (name.includes("google")) return 100;
        if (name.includes("enhanced") || name.includes("premium")) return 90;
        if (name.includes("tingting")) return 80;
        if (name.includes("mei-jia") || name.includes("sinji")) return 70;
        return 10;
      }

      zhVoices.sort((a, b) => zhScore(b) - zhScore(a));
      availableVoices = zhVoices;

      if (ttsVoiceSelect) {
        ttsVoiceSelect.innerHTML = `<option value="auto">${t.voiceAutoZh}</option>`;
        zhVoices.forEach(v => {
          const opt = document.createElement("option");
          opt.value = v.voiceURI || v.name;
          let label = v.name;
          if (v.name.includes("Google")) label = "Google 번역기 음성 (고음질)";
          else if (v.name.includes("Tingting")) label = "Apple Tingting (원어민 婷婷)";
          else if (v.name.includes("Mei-Jia")) label = "Apple Mei-Jia (미가)";
          opt.textContent = label;
          ttsVoiceSelect.appendChild(opt);
        });
      }
    } else if (currentLanguage === "jlpt") {
      const jaVoices = allVoices.filter(v =>
        v.lang === "ja-JP" || v.lang === "ja_JP" || v.lang.startsWith("ja")
      );

      function jaScore(v) {
        const name = v.name.toLowerCase();
        if (name.includes("google")) return 100;
        if (name.includes("enhanced") || name.includes("premium")) return 95;
        if (name.includes("kyoko") || name.includes("otoya")) return 90;
        if (name.includes("hattori") || name.includes("o-ren")) return 80;
        return 20;
      }

      jaVoices.sort((a, b) => jaScore(b) - jaScore(a));
      availableVoices = jaVoices;

      if (ttsVoiceSelect) {
        ttsVoiceSelect.innerHTML = `<option value="auto">${t.voiceAutoJa || "✨ 최적 일본어 원어민 음성 (자동)"}</option>`;
        jaVoices.forEach(v => {
          const opt = document.createElement("option");
          opt.value = v.voiceURI || v.name;
          let label = v.name;
          if (v.name.includes("Google")) label = "Google 日本語 (고음질)";
          else if (v.name.includes("Kyoko")) label = "Apple Kyoko (일본어 여성 원어민)";
          else if (v.name.includes("Otoya")) label = "Apple Otoya (일본어 남성 원어민)";
          opt.textContent = label;
          ttsVoiceSelect.appendChild(opt);
        });
      }
    } else {
      const enVoices = allVoices.filter(v => v.lang.startsWith("en"));

      function enScore(v) {
        const name = v.name.toLowerCase();
        const lang = v.lang.toLowerCase();
        if (name.includes("google") && lang.includes("us")) return 100;
        if (name.includes("samantha") || name.includes("alex")) return 90;
        if (lang.includes("us")) return 80;
        if (name.includes("daniel") || lang.includes("gb")) return 70;
        if (name.includes("karen") || lang.includes("au")) return 60;
        return 20;
      }

      enVoices.sort((a, b) => enScore(b) - enScore(a));
      availableVoices = enVoices;

      if (ttsVoiceSelect) {
        ttsVoiceSelect.innerHTML = `<option value="auto">${t.voiceAutoEn}</option>`;
        enVoices.forEach(v => {
          const opt = document.createElement("option");
          opt.value = v.voiceURI || v.name;
          let label = v.name;
          if (v.name.includes("Google") && v.lang.includes("US")) label = "Google US English (고음질)";
          else if (v.name.includes("Samantha")) label = "Apple Samantha (미국 원어민)";
          else if (v.name.includes("Alex")) label = "Apple Alex (미국 표준)";
          else if (v.name.includes("Daniel")) label = "Apple Daniel (영국식 UK)";
          opt.textContent = label;
          ttsVoiceSelect.appendChild(opt);
        });
      }
    }

    selectedVoice = availableVoices[0] || null;
  }

  if ("speechSynthesis" in window) {
    initVoices();
    window.speechSynthesis.onvoiceschanged = initVoices;
  }

  ttsVoiceSelect.addEventListener("change", (e) => {
    const val = e.target.value;
    if (val === "auto") {
      selectedVoice = availableVoices[0] || null;
    } else {
      selectedVoice = availableVoices.find(v => (v.voiceURI || v.name) === val) || availableVoices[0];
    }
  });

  // 신 HSK 3.0 급수 선택 핸들러
  function setHskLevel(level) {
    const lv = String(level || "5");
    currentHskLevel = lv;
    localStorage.setItem("preferred_hsk_level", lv);
    stopListeningAudio();

    if (hskLevelsData && hskLevelsData[lv]) {
      hskData = hskLevelsData[lv];
    } else if (window.APP_DATA && window.APP_DATA.hskLevels && window.APP_DATA.hskLevels[lv]) {
      hskLevelsData = window.APP_DATA.hskLevels;
      hskData = hskLevelsData[lv];
    } else if (window.APP_DATA && window.APP_DATA.hsk) {
      hskData = window.APP_DATA.hsk;
    }

    if (hskLevelTabs && hskLevelTabs.length > 0) {
      hskLevelTabs.forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-hsk-level") === lv);
      });
    }

    if (currentLanguage !== "hsk") {
      currentLanguage = "hsk";
      if (langIeltsBtn) langIeltsBtn.classList.remove("active");
      if (langJlptBtn) langJlptBtn.classList.remove("active");
      if (langHskBtn) langHskBtn.classList.add("active");
      document.body.classList.remove("theme-ielts", "theme-jlpt");
      logoBadge.className = "logo-badge";
      if (hskLevelBar) hskLevelBar.style.display = "flex";
      if (jlptLevelBar) jlptLevelBar.style.display = "none";
    }

    applyUiLanguage(currentUiLang);
    updateSrsDashboard();
    syncArchStore({ subject: "jlpt", level: lv });

    if (activeNavTab === "study") {
      loadStudyItems();
    } else if (activeNavTab === "resources") {
      renderResourcesView();
    } else if ((quizView && quizView.classList.contains("active")) || (resultView && resultView.classList.contains("active"))) {
      showView("setup");
    }
  }

  // JLPT 급수 선택 핸들러 (N5 ~ N1)
  function setJlptLevel(level) {
    const lv = String(level || "N2").toUpperCase();
    currentJlptLevel = lv;
    localStorage.setItem("preferred_jlpt_level", lv);
    stopListeningAudio();

    if (jlptLevelsData && jlptLevelsData[lv]) {
      jlptData = jlptLevelsData[lv];
    } else if (window.APP_DATA && window.APP_DATA.jlptLevels && window.APP_DATA.jlptLevels[lv]) {
      jlptLevelsData = window.APP_DATA.jlptLevels;
      jlptData = jlptLevelsData[lv];
    } else if (window.APP_DATA && window.APP_DATA.jlpt) {
      jlptData = window.APP_DATA.jlpt;
    }

    if (jlptLevelTabs && jlptLevelTabs.length > 0) {
      jlptLevelTabs.forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-jlpt-level") === lv);
      });
    }

    if (currentLanguage !== "jlpt") {
      currentLanguage = "jlpt";
      if (langHskBtn) langHskBtn.classList.remove("active");
      if (langIeltsBtn) langIeltsBtn.classList.remove("active");
      if (langJlptBtn) langJlptBtn.classList.add("active");
      document.body.classList.remove("theme-ielts");
      document.body.classList.add("theme-jlpt");
      logoBadge.className = "logo-badge jlpt";
      if (hskLevelBar) hskLevelBar.style.display = "none";
      if (jlptLevelBar) jlptLevelBar.style.display = "flex";
    }

    applyUiLanguage(currentUiLang);
    updateSrsDashboard();
    syncArchStore({ subject: "jlpt", level: lv });

    if (activeNavTab === "study") {
      loadStudyItems();
    } else if (activeNavTab === "resources") {
      renderResourcesView();
    } else if ((quizView && quizView.classList.contains("active")) || (resultView && resultView.classList.contains("active"))) {
      showView("setup");
    }
  }

  // 과목 전환 핸들러
  function setLanguage(lang) {
    currentLanguage = lang;
    stopListeningAudio();

    if (lang === "ielts") {
      if (langHskBtn) langHskBtn.classList.remove("active");
      if (langJlptBtn) langJlptBtn.classList.remove("active");
      if (langIeltsBtn) langIeltsBtn.classList.add("active");
      document.body.classList.remove("theme-jlpt");
      document.body.classList.add("theme-ielts");
      logoBadge.className = "logo-badge ielts";
      if (hskLevelBar) hskLevelBar.style.display = "none";
      if (jlptLevelBar) jlptLevelBar.style.display = "none";
    } else if (lang === "jlpt") {
      if (langHskBtn) langHskBtn.classList.remove("active");
      if (langIeltsBtn) langIeltsBtn.classList.remove("active");
      if (langJlptBtn) langJlptBtn.classList.add("active");
      document.body.classList.remove("theme-ielts");
      document.body.classList.add("theme-jlpt");
      logoBadge.className = "logo-badge jlpt";
      if (hskLevelBar) hskLevelBar.style.display = "none";
      if (jlptLevelBar) jlptLevelBar.style.display = "flex";
      if (jlptLevelsData && jlptLevelsData[currentJlptLevel]) {
        jlptData = jlptLevelsData[currentJlptLevel];
      }
    } else {
      if (langIeltsBtn) langIeltsBtn.classList.remove("active");
      if (langJlptBtn) langJlptBtn.classList.remove("active");
      if (langHskBtn) langHskBtn.classList.add("active");
      document.body.classList.remove("theme-ielts", "theme-jlpt");
      logoBadge.className = "logo-badge";
      if (hskLevelBar) hskLevelBar.style.display = "flex";
      if (jlptLevelBar) jlptLevelBar.style.display = "none";
      if (hskLevelsData && hskLevelsData[currentHskLevel]) {
        hskData = hskLevelsData[currentHskLevel];
      }
    }

    applyUiLanguage(currentUiLang);
    updateSrsDashboard();
    syncArchStore({
      subject: lang,
      level: lang === "jlpt" ? currentJlptLevel : (lang === "hsk" ? currentHskLevel : "ielts")
    });
    if (activeNavTab === "study") {
      showView("study");
    } else if (activeNavTab === "resources") {
      activeResourceCategory = "all";
      resourceSearchQuery = "";
      if (resourcesSearchInput) resourcesSearchInput.value = "";
      showView("resources");
    } else {
      showView("setup");
    }
  }

  function getModeBadgeText(key) {
    const ds = (currentLanguage === "hsk")
      ? hskData
      : (currentLanguage === "jlpt" ? jlptData : ieltsData);
    const u = currentUiLang || "ko";
    if (key === "vocab") {
      const cnt = (ds && ds.vocab) ? ds.vocab.length : 0;
      return u === "zh" ? `${cnt}词` : (u === "en" ? `${cnt} words` : (u === "ja" ? `${cnt}語` : `${cnt}단어`));
    }
    if (key === "grammar") {
      const cnt = (ds && ds.grammar) ? ds.grammar.length : 0;
      return u === "zh" ? `${cnt}语法` : (u === "en" ? `${cnt} rules` : (u === "ja" ? `${cnt}文法` : `${cnt}문법`));
    }
    if (key === "listening") {
      const cnt = (ds && ds.listening) ? ds.listening.length : 0;
      return u === "zh" ? `${cnt}对话` : (u === "en" ? `${cnt} dialogues` : (u === "ja" ? `${cnt}対話` : `${cnt}대화`));
    }
    if (key === "ox") {
      let cnt = (ds && Array.isArray(ds.ox) && ds.ox.length > 0) ? ds.ox.length : 0;
      if (!cnt) {
        if (currentLanguage === "hsk") cnt = hskLevelsData?.["5"]?.ox?.length || window.APP_DATA?.hsk?.ox?.length || 0;
        else if (currentLanguage === "jlpt") cnt = jlptLevelsData?.["N2"]?.ox?.length || window.APP_DATA?.jlpt?.ox?.length || 0;
      }
      return u === "zh" ? `${cnt}题` : (u === "en" ? `${cnt} Qs` : (u === "ja" ? `${cnt}問` : `${cnt}문제`));
    }
    return "";
  }

  function renderModeGrid() {
    const modes = modeConfigs[currentLanguage].modes;
    modeGrid.innerHTML = "";
    Object.keys(modes).forEach((key) => {
      const m = modes[key];
      const badgeTxt = getModeBadgeText(key);
      const badgeHtml = badgeTxt
        ? ` <span class="mode-count-badge" id="count-badge-${key}">${escapeHtml(badgeTxt)}</span>`
        : "";
      const card = document.createElement("div");
      card.className = `mode-card ${key === currentMode ? "active" : ""}`;
      card.setAttribute("data-mode", key);
      card.innerHTML = `
        <div class="mode-icon">${m.icon}</div>
        <div class="mode-info">
          <div class="mode-name">${escapeHtml(m.name)}${badgeHtml}</div>
          <div class="mode-desc">${escapeHtml(m.desc)}</div>
        </div>
      `;
      card.addEventListener("click", () => {
        document.querySelectorAll(".mode-card").forEach(c => c.classList.remove("active"));
        card.classList.add("active");
        currentMode = key;
        // 딕테이션 모드 선택 시 입문 부담을 줄이기 위해 기본 난이도를 '하(초급)'로 자동 세팅 (언제든 중/상으로 변경 가능)
        if (key === "dictation") {
          currentDifficulty = "하";
          diffBtns.forEach(b => {
            b.classList.toggle("active", b.getAttribute("data-diff") === "하");
          });
        } else if (key === "ox") {
          // OX 퀴즈 모드 선택 시 단어·문법·속담 15문제 전체를 바로 풀 수 있도록 기본 15문제로 자동 세팅 (언제든 5/10/15/전체 변경 가능)
          questionCount = 15;
          countBtns.forEach(b => {
            b.classList.toggle("active", b.getAttribute("data-count") === "15");
          });
        }
      });
      modeGrid.appendChild(card);
    });
  }

  // 발음 재생 (빈칸 기호 제거 및 세션 토큰으로 충돌 방지)
  function playAudio(text, targetBtn, customRate) {
    if (!text || !("speechSynthesis" in window)) return;

    stopListeningAudio();
    const mySession = ++speechSessionId;

    let cleanText = text.replace(/____|\[\s*____\s*\]|【|】/g, " ").trim();
    if (currentLanguage === "jlpt") {
      // 일본어 TTS 시 로마자 병기 괄호 "(romaji)" 제거하여 순수 일본어 발음만 읽도록 정리
      cleanText = cleanText.replace(/\([a-zA-Z\s'-]+\)/g, "").trim();
    }
    if (!cleanText) return;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = (currentLanguage === "hsk")
      ? "zh-CN"
      : (currentLanguage === "jlpt" ? "ja-JP" : "en-US");
    utterance.rate = customRate || ttsSpeed;
    if (selectedVoice) utterance.voice = selectedVoice;

    const btn = targetBtn || ttsBtn;
    if (btn) btn.classList.add("playing");
    utterance.onend = () => {
      if (mySession === speechSessionId && btn) btn.classList.remove("playing");
    };
    utterance.onerror = () => {
      if (mySession === speechSessionId && btn) btn.classList.remove("playing");
    };

    window.speechSynthesis.speak(utterance);
  }

  // Web Audio API 기반 정답 / 오답 효과음 신시사이저
  let audioContext = null;

  function getAudioCtx() {
    if (!audioContext) {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (AudioCtxClass) {
        audioContext = new AudioCtxClass();
      }
    }
    if (audioContext && audioContext.state === "suspended") {
      audioContext.resume();
    }
    return audioContext;
  }

  function playCorrectSound() {
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;

      const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
      const now = ctx.currentTime;

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);

        gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.32);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.33);
      });
    } catch (e) {
      console.warn("오디오 재생 오류:", e);
    }
  }

  function playWrongSound() {
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;

      const notes = [220.0, 164.81]; // A3 -> E3
      const now = ctx.currentTime;

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);

        gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.25);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.26);
      });
    } catch (e) {
      console.warn("오디오 재생 오류:", e);
    }
  }

  // 4. 실전 듣기(Listening) 순차 발음 및 일시정지 엔진
  function prepareListening(q) {
    stopListeningAudio();
    listeningSegments = [];

    if (q.dialogue && q.dialogue.length > 0) {
      q.dialogue.forEach(d => {
        listeningSegments.push({
          role: d.speaker,
          text: `${d.speaker}: ${d.text}`
        });
      });
    }
    if (q.questionText) {
      listeningSegments.push({
        role: (currentLanguage === "hsk" ? "질문" : (currentLanguage === "jlpt" ? "질문" : "Question")),
        text: (currentLanguage === "hsk" ? "问题：" : (currentLanguage === "jlpt" ? "質問：" : "Question: ")) + q.questionText
      });
    }

    currentSegmentIdx = 0;
    isListeningPlaying = false;
    isListeningPaused = false;
    updatePlayerUI("idle");
  }

  function playListeningFromCurrent() {
    if (!listeningSegments || listeningSegments.length === 0) return;
    if (currentSegmentIdx >= listeningSegments.length) {
      currentSegmentIdx = 0;
    }

    clearTimeout(dialogueTimer);
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    speechSessionId++;
    isListeningPlaying = true;
    isListeningPaused = false;
    updatePlayerUI("playing");
    playNextSegment(speechSessionId);
  }

  function playNextSegment(sessionId) {
    if (sessionId !== speechSessionId || !isListeningPlaying || isListeningPaused) return;

    if (currentSegmentIdx >= listeningSegments.length) {
      isListeningPlaying = false;
      isListeningPaused = false;
      updatePlayerUI("finished");
      return;
    }

    const seg = listeningSegments[currentSegmentIdx];
    const roleLabel = (currentLanguage === "hsk" || currentLanguage === "jlpt")
      ? `${seg.role} 청취 중...`
      : `Listening to ${seg.role}...`;
    listeningStatusText.textContent = `🎧 ${roleLabel} (${currentSegmentIdx + 1}/${listeningSegments.length})`;

    if (!("speechSynthesis" in window)) {
      isListeningPlaying = false;
      updatePlayerUI("finished");
      return;
    }

    const utterance = new SpeechSynthesisUtterance(seg.text);
    utterance.lang = (currentLanguage === "hsk")
      ? "zh-CN"
      : (currentLanguage === "jlpt" ? "ja-JP" : "en-US");
    utterance.rate = ttsSpeed;
    if (selectedVoice) utterance.voice = selectedVoice;

    utterance.onend = () => {
      if (sessionId !== speechSessionId || !isListeningPlaying || isListeningPaused) return;
      currentSegmentIdx++;
      const delay = (currentSegmentIdx === listeningSegments.length - 1) ? 700 : 500;
      dialogueTimer = setTimeout(() => {
        playNextSegment(sessionId);
      }, delay);
    };

    utterance.onerror = (ev) => {
      if (sessionId !== speechSessionId || !isListeningPlaying || isListeningPaused) return;
      if (ev && (ev.error === "canceled" || ev.error === "interrupted")) return;
      currentSegmentIdx++;
      playNextSegment(sessionId);
    };

    window.speechSynthesis.speak(utterance);
  }

  function pauseListeningAudio() {
    if (!isListeningPlaying) return;
    speechSessionId++;
    isListeningPaused = true;
    clearTimeout(dialogueTimer);
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    updatePlayerUI("paused");
  }

  function resumeListeningAudio() {
    if (!isListeningPaused) return;
    speechSessionId++;
    isListeningPaused = false;
    isListeningPlaying = true;
    updatePlayerUI("playing");
    playNextSegment(speechSessionId);
  }

  function stopListeningAudio() {
    speechSessionId++;
    isListeningPlaying = false;
    isListeningPaused = false;
    clearTimeout(dialogueTimer);
    clearTimeout(autoTtsTimer);
    stopDictationRecording(false);
    if (ttsBtn) ttsBtn.classList.remove("playing");
    if (expAudioBtn) expAudioBtn.classList.remove("playing");
    if (dictationListenBtn) dictationListenBtn.classList.remove("playing");
    if (dictationSlowBtn) dictationSlowBtn.classList.remove("playing");
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    updatePlayerUI("idle");
  }

  function updatePlayerUI(state) {
    const t = I18N[currentUiLang] || I18N.ko;
    if (state === "playing") {
      audioWavesWrap.className = "audio-waves-wrap";
      playPauseIcon.textContent = "⏸️";
      playPauseLabel.textContent = t.listeningPause;
    } else if (state === "paused") {
      audioWavesWrap.className = "audio-waves-wrap paused";
      playPauseIcon.textContent = "▶️";
      playPauseLabel.textContent = t.listeningResume;
      listeningStatusText.textContent = t.listeningPausedStatus;
    } else if (state === "finished") {
      audioWavesWrap.className = "audio-waves-wrap stopped";
      playPauseIcon.textContent = "▶️";
      playPauseLabel.textContent = t.listeningReplay;
      listeningStatusText.textContent = t.listeningFinishedStatus;
    } else if (state === "idle") {
      audioWavesWrap.className = "audio-waves-wrap stopped";
      playPauseIcon.textContent = "▶️";
      playPauseLabel.textContent = t.listeningPlay;
      listeningStatusText.textContent = t.listeningInstruction;
    }
  }

  // 5. 난이도 및 SRS(오답 반복 / 맞춘 문제 제외) 정밀 필터링 엔진
  function filterByDifficultyAndSrs(items, diff, requestedCount) {
    if (!items || items.length === 0) return [];
    const mastery = getMasteryState();

    // 난이도 계층 분리: 1순위(선택 난이도) -> 2순위(인접 난이도) -> 3순위(나머지 난이도)
    const tier1 = items.filter(it => it.difficulty === diff);
    let tier2 = [];
    let tier3 = [];
    if (diff === "하") {
      tier2 = items.filter(it => it.difficulty === "중");
      tier3 = items.filter(it => it.difficulty !== "하" && it.difficulty !== "중");
    } else if (diff === "상") {
      tier2 = items.filter(it => it.difficulty === "중");
      tier3 = items.filter(it => it.difficulty !== "상" && it.difficulty !== "중");
    } else {
      tier2 = items.filter(it => it.difficulty === "하" || it.difficulty === "상");
      tier3 = items.filter(it => it.difficulty !== "중" && it.difficulty !== "하" && it.difficulty !== "상");
    }

    function splitBySrs(list) {
      const review = [];
      const fresh = [];
      const mastered = [];
      list.forEach(it => {
        const k = getItemKey(currentLanguage, it);
        const st = mastery[k] ? mastery[k].status : "new";
        if (st === "review") {
          review.push({ ...it, _isReview: true });
        } else if (st === "mastered") {
          mastered.push({ ...it, _isReview: false });
        } else {
          fresh.push({ ...it, _isReview: false });
        }
      });
      return {
        review: shuffle(review),
        fresh: shuffle(fresh),
        mastered: shuffle(mastered)
      };
    }

    const s1 = splitBySrs(tier1);
    const s2 = splitBySrs(tier2);
    const s3 = splitBySrs(tier3);

    // '전체 풀기' 선택 시: 선택된 난이도(tier1) 문제를 우선 출제하여 다른 난이도가 섞여 난이도가 급상승하는 현상 방지
    if (requestedCount === "all") {
      let allPool = [...s1.review, ...s1.fresh, ...s1.mastered];
      if (allPool.length === 0) {
        allPool = [...s2.review, ...s2.fresh, ...s3.review, ...s3.fresh, ...s2.mastered, ...s3.mastered];
      }
      const uniqueAll = [];
      const seenAll = new Set();
      for (const item of allPool) {
        const key = getItemKey(currentLanguage, item);
        if (!seenAll.has(key)) {
          seenAll.add(key);
          uniqueAll.push(item);
        }
      }
      return uniqueAll;
    }

    const need = requestedCount;

    // 우선순위 큐: 선택된 난이도(tier1) 내에서 복습 -> 신규 -> 마스터 순으로 먼저 채우고,
    // 해당 난이도 전체 문항 수가 요청 개수보다 부족할 때만 인접 난이도(tier2)로 확장
    const priorityBuckets = [
      s1.review,
      s1.fresh,
      s1.mastered,
      s2.review,
      s2.fresh,
      s2.mastered,
      s3.review,
      s3.fresh,
      s3.mastered
    ];

    const selected = [];
    const seen = new Set();

    for (const bucket of priorityBuckets) {
      for (const item of bucket) {
        if (selected.length >= need) break;
        const key = getItemKey(currentLanguage, item);
        if (!seen.has(key)) {
          seen.add(key);
          selected.push(item);
        }
      }
      if (selected.length >= need) break;
    }

    return selected;
  }

  function resolveGrammarAnswer(item) {
    if (!item || !Array.isArray(item.options)) return "";
    if (typeof item.answer === "string" && item.options.includes(item.answer)) {
      return item.answer;
    }
    const num = Number(item.answer);
    if (!Number.isNaN(num)) {
      if (num >= 1 && num <= item.options.length) return item.options[num - 1];
      if (num === 0 && item.options.length > 0) return item.options[0];
    }
    return item.options[0] || "";
  }

  // 6. 문제 생성 엔진 (HSK & IELTS 다국어 분기 - 정답 노출 완벽 차단 + JSON 해설 100% 연동)
  function buildQuestions(lang, mode, count, diff) {
    let rawItems = [];
    const lvKo = getHskLevelLabel(currentHskLevel, "ko");

    if (lang === "hsk") {
      if (mode === "vocab") {
        const filtered = filterByDifficultyAndSrs(hskData.vocab, diff, count);
        let items = [];
        filtered.forEach(item => {
          const isReverse = Math.random() < 0.5;
          const exampleTranslation = item.translation
            ? `${item.translation} (뜻: ${item.meaning})`
            : `[뜻] ${item.meaning}`;
          const itemColloc = item.collocation || `단어: ${item.word} [${item.pinyin}] - ${item.pos || "어휘"}`;
          const itemDetail = item.explanation || item.detail || item.tip || `신 HSK ${lvKo} 필수 빈출 어휘입니다. 예문과 함께 기억해 두세요.`;

          if (isReverse) {
            const wrongPool = hskData.vocab.filter(v => v.word !== item.word).map(v => v.word);
            const options = shuffle([item.word, ...sampleArray(wrongPool, 3)]);
            items.push({
              type: "vocab",
              rawItem: item,
              isReview: Boolean(item._isReview),
              difficulty: item.difficulty || diff,
              category: `어휘 (${item.pos || "단어"}) [한국어➔중국어]`,
              chinese: item.meaning,
              pinyin: "",
              // 정답 선택 전에는 중국어 단어 발음이 재생되어 정답이 스포일러되지 않도록 차단
              speechText: "",
              postAnswerSpeechText: item.word,
              postAnswerPinyin: `${item.word} [${item.pinyin}]`,
              promptKey: "hsk_vocab_reverse",
              prompt: "제시된 뜻을 가진 중국어 단어를 고르세요.",
              options: options,
              answer: item.word,
              collocation: itemColloc,
              detail: itemDetail,
              exampleCn: item.example || item.word,
              exampleKr: exampleTranslation
            });
          } else {
            const wrongPool = hskData.vocab.filter(v => v.meaning !== item.meaning).map(v => v.meaning);
            const options = shuffle([item.meaning, ...sampleArray(wrongPool, 3)]);
            items.push({
              type: "vocab",
              rawItem: item,
              isReview: Boolean(item._isReview),
              difficulty: item.difficulty || diff,
              category: `어휘 (${item.pos || "단어"})`,
              chinese: item.word,
              pinyin: item.pinyin,
              speechText: item.word,
              promptKey: "hsk_vocab_meaning",
              prompt: "다음 한자 단어의 올바른 한국어 뜻을 고르세요.",
              options: options,
              answer: item.meaning,
              collocation: itemColloc,
              detail: itemDetail,
              exampleCn: item.example || item.word,
              exampleKr: exampleTranslation
            });
          }
        });
        rawItems = items;
      } else if (mode === "listening") {
        const filtered = filterByDifficultyAndSrs(hskData.listening, diff, count);
        rawItems = filtered.map(item => {
          return {
            type: "listening",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: item.category,
            chinese: item.question,
            pinyin: "",
            speechText: item.audioText,
            promptKey: "hsk_listening",
            prompt: "🎧 대화와 질문을 잘 듣고, 알맞은 답을 고르세요.",
            options: shuffle([...item.options]),
            answer: item.answer,
            dialogue: item.dialogue,
            questionText: item.question,
            collocation: item.collocation || `출제 영역: ${item.category}`,
            detail: item.tip || item.explanation || item.detail || "",
            translation: item.translation,
            exampleCn: item.audioText,
            exampleKr: item.translation
          };
        });
      } else if (mode === "chengyu") {
        const filtered = filterByDifficultyAndSrs(hskData.chengyu, diff, count);
        rawItems = filtered.map((item, idx) => {
          const isCloze = (idx % 2 === 0);
          const fullExampleCn = item.example || (item.sentence ? item.sentence.replace("____", item.chengyu) : item.chengyu);
          const fullExampleKr = item.translation
            ? `${item.translation} (성어 뜻: ${item.meaning})`
            : `[성어 의미] ${item.meaning}`;
          const chengyuDetail = item.explanation || item.detail || `의미: ${item.meaning} (신 HSK ${lvKo} 필수 성어)`;

          if (isCloze && item.sentence) {
            const wrongPool = hskData.chengyu.filter(c => c.chengyu !== item.chengyu).map(c => `${c.chengyu} (${c.pinyin})`);
            const correctVal = `${item.chengyu} (${item.pinyin})`;
            const options = shuffle([correctVal, ...sampleArray(wrongPool, 3)]);
            return {
              type: "chengyu_cloze",
              rawItem: item,
              isReview: Boolean(item._isReview),
              difficulty: item.difficulty || diff,
              category: "사자성어 문맥 빈칸",
              chinese: item.sentence,
              // 문제 풀이 중 정답 성어가 중간(#main-pinyin)에 노출되지 않도록 빈 문자열 유지
              pinyin: "",
              postAnswerPinyin: `${item.chengyu} [${item.pinyin}]`,
              // 문제 풀이 중에는 빈칸 문장을 읽고, 정답 선택 후 완성 문장 발음 지원
              speechText: item.sentence,
              postAnswerSpeechText: fullExampleCn,
              promptKey: "hsk_chengyu_cloze",
              prompt: "문맥의 빈칸 [ ____ ] 에 가장 어울리는 사자성어를 고르세요.",
              options: options,
              answer: correctVal,
              collocation: item.collocation || `성어 배합: ${item.chengyu} [${item.pinyin}]`,
              detail: chengyuDetail,
              exampleCn: fullExampleCn,
              exampleKr: fullExampleKr
            };
          } else {
            const wrongPool = hskData.chengyu.filter(c => c.meaning !== item.meaning).map(c => c.meaning);
            const options = shuffle([item.meaning, ...sampleArray(wrongPool, 3)]);
            return {
              type: "chengyu_meaning",
              rawItem: item,
              isReview: Boolean(item._isReview),
              difficulty: item.difficulty || diff,
              category: "사자성어 뜻",
              chinese: item.chengyu,
              pinyin: item.pinyin,
              speechText: item.chengyu,
              promptKey: "hsk_chengyu_meaning",
              prompt: "다음 사자성어의 한국어 의미로 알맞은 것을 고르세요.",
              options: options,
              answer: item.meaning,
              collocation: item.collocation || `성어: ${item.chengyu} [${item.pinyin}]`,
              detail: chengyuDetail,
              exampleCn: fullExampleCn,
              exampleKr: fullExampleKr
            };
          }
        });
      } else if (mode === "cloze") {
        const filtered = filterByDifficultyAndSrs(hskData.cloze, diff, count);
        rawItems = filtered.map(item => {
          const fullSentence = item.sentence.replace("____", item.answer);
          return {
            type: "cloze",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: "독해 1부분 빈칸 搭配",
            chinese: item.sentence,
            pinyin: "",
            postAnswerPinyin: `${item.answer} [${item.pinyin || ""}]`,
            speechText: item.sentence,
            postAnswerSpeechText: fullSentence,
            promptKey: "hsk_cloze",
            prompt: "문맥과 어휘 짝꿍(搭配)을 고려하여 빈칸에 들어갈 단어를 고르세요.",
            options: shuffle([...item.options]),
            answer: item.answer,
            collocation: item.collocation,
            detail: item.explanation,
            exampleCn: fullSentence,
            exampleKr: item.translation
          };
        });
      } else if (mode === "grammar") {
        const filtered = filterByDifficultyAndSrs(hskData.grammar, diff, count);
        rawItems = filtered.map(item => {
          const correctVal = resolveGrammarAnswer(item);
          const modelSentence = item.example || correctVal;
          const modelTranslation = item.translation || `${item.category} 공식이 적용된 모범 문장입니다.`;
          return {
            type: "grammar",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: `문법: ${item.category}`,
            chinese: item.question,
            pinyin: "",
            // 문제 풀이 전 정답 문장이 음성으로 읽혀 정답이 노출되지 않도록 차단
            speechText: "",
            postAnswerSpeechText: modelSentence,
            promptKey: "hsk_grammar",
            prompt: "문법 규칙과 어순에 맞는 가장 올바른 보기를 고르세요.",
            options: shuffle([...item.options]),
            answer: correctVal,
            collocation: item.collocation || `핵심 문법: ${item.category}`,
            detail: item.explanation || item.detail || "",
            exampleCn: modelSentence,
            exampleKr: modelTranslation
          };
        });
      } else if (mode === "reading") {
        const filtered = filterByDifficultyAndSrs(hskData.reading, diff, count);
        rawItems = filtered.map(item => {
          return {
            type: "reading",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: item.category || "독해 2·3부분 장문 독해",
            title: item.title,
            passage: item.passage,
            lineCount: item.lineCount || item.passage.split("\n").length,
            chinese: item.question,
            pinyin: "",
            speechText: item.passage,
            questionText: item.question,
            promptKey: "hsk_reading",
            prompt: "지문을 주의 깊게 읽고 가장 알맞은 보기를 고르세요.",
            options: shuffle([...item.options]),
            answer: item.answer,
            keySentence: item.keySentence,
            collocation: item.collocation,
            detail: item.explanation,
            translation: item.translation,
            exampleCn: `[지문 핵심 단서]\n${item.keySentence || item.title}`,
            exampleKr: item.translation
          };
        });
      } else if (mode === "dictation") {
        const pool = (hskData.dictation && hskData.dictation.length > 0) ? hskData.dictation : hskData.vocab;
        const filtered = filterByDifficultyAndSrs(pool, diff, count);
        rawItems = filtered.map(item => {
          const targetSentence = item.sentence || item.example || item.word;
          const pinyin = item.pinyin || "";
          const translation = item.translation || item.meaning || "";
          return {
            type: "dictation",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: "🎙️ 중국어 말하기 딕테이션 (口语跟读)",
            chinese: targetSentence,
            pinyin: pinyin,
            translation: translation,
            speechText: targetSentence,
            options: [],
            answer: targetSentence,
            collocation: `핵심 표현: ${item.keyPoint || pinyin || targetSentence}`,
            detail: `병음: ${pinyin} — 원어민 발음과 성조를 듣고 똑같이 따라 말해 보세요.`,
            exampleCn: targetSentence,
            exampleKr: `${translation} (${pinyin})`
          };
        });
      } else if (mode === "ox") {
        const fallbackHskOx = hskLevelsData?.["5"]?.ox || window.APP_DATA?.hsk?.ox || [];
        const pool = (hskData.ox && hskData.ox.length > 0) ? hskData.ox : fallbackHskOx;
        const oxCount = (count === "all") ? (pool.length || 15) : count;
        const filtered = filterByDifficultyAndSrs(pool, diff, oxCount);
        rawItems = filtered.map(item => {
          const normAns = String(item.answer || "O").trim().toUpperCase() === "X" ? "X" : "O";
          const domainTag = item.domain ? `[${item.domain}] ` : "";
          return {
            type: "ox",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: item.category || `⭕ HSK OX 퀴즈 · ${item.domain || "통합"}`,
            chinese: item.question,
            pinyin: item.target ? `${domainTag}핵심 포인트: ${item.target}` : "",
            postAnswerPinyin: item.pinyin || "",
            speechText: item.speechText || "",
            postAnswerSpeechText: item.postAnswerSpeechText || item.example || "",
            promptKey: "hsk_ox",
            prompt: "위 설명 또는 문장이 맞으면 O, 틀리면 X를 고르세요.",
            options: ["O", "X"],
            _shuffled: true,
            answer: normAns,
            collocation: item.collocation || item.target || "-",
            detail: item.explanation || "",
            exampleCn: item.example || item.target || "-",
            exampleKr: item.translation || "-"
          };
        });
      } else if (mode === "mixed") {
        const perMode = (count === "all") ? "all" : Math.max(2, Math.ceil(count / 8) + 1);
        const l = buildQuestions("hsk", "listening", perMode, diff);
        const v = buildQuestions("hsk", "vocab", perMode, diff);
        const ch = buildQuestions("hsk", "chengyu", perMode, diff);
        const cl = buildQuestions("hsk", "cloze", perMode, diff);
        const r = buildQuestions("hsk", "reading", perMode, diff);
        const g = buildQuestions("hsk", "grammar", perMode, diff);
        const d = buildQuestions("hsk", "dictation", perMode, diff);
        const ox = buildQuestions("hsk", "ox", perMode, diff);
        const combined = [...l, ...v, ...ch, ...cl, ...r, ...g, ...d, ...ox];
        // 오답 복습(isReview) 문제를 최우선 배치하고 나머지를 무작위 셔플
        const rev = shuffle(combined.filter(q => q.isReview));
        const rest = shuffle(combined.filter(q => !q.isReview));
        rawItems = [...rev, ...rest];
      }
    } else {
      // IELTS 영어 분기
      if (mode === "vocab") {
        const filtered = filterByDifficultyAndSrs(ieltsData.vocab, diff, count);
        let items = [];
        filtered.forEach(item => {
          const isReverse = Math.random() < 0.5;
          if (isReverse) {
            const wrongPool = ieltsData.vocab.filter(v => v.word !== item.word).map(v => v.word);
            const options = shuffle([item.word, ...sampleArray(wrongPool, 3)]);
            items.push({
              type: "vocab",
              rawItem: item,
              isReview: Boolean(item._isReview),
              difficulty: item.difficulty || diff,
              category: `IELTS Academic Vocab (${item.pos || "word"}) [뜻➔단어]`,
              chinese: item.meaning,
              pinyin: `Synonyms: ${item.synonym || "-"}`,
              // 정답 선택 전 영단어 발음이 재생되어 정답이 노출되지 않도록 차단
              speechText: "",
              postAnswerSpeechText: item.word,
              promptKey: "ielts_vocab_reverse",
              prompt: "Select the correct academic word that matches the meaning:",
              options: options,
              answer: item.word,
              collocation: `Word: ${item.word} (${item.pos}) | Synonyms: ${item.synonym || "-"}`,
              detail: "Essential Academic Vocabulary for IELTS Reading & Writing Band 7.0+",
              exampleCn: item.example,
              exampleKr: item.translation
            });
          } else {
            const wrongPool = ieltsData.vocab.filter(v => v.meaning !== item.meaning).map(v => v.meaning);
            const options = shuffle([item.meaning, ...sampleArray(wrongPool, 3)]);
            items.push({
              type: "vocab",
              rawItem: item,
              isReview: Boolean(item._isReview),
              difficulty: item.difficulty || diff,
              category: `IELTS Academic Vocab (${item.pos || "word"}) [단어➔뜻]`,
              chinese: item.word,
              pinyin: `Synonyms: ${item.synonym || "-"}`,
              speechText: item.word,
              promptKey: "ielts_vocab_meaning",
              prompt: "Select the correct Korean meaning for this academic word:",
              options: options,
              answer: item.meaning,
              collocation: `Word: ${item.word} (${item.pos}) | Synonyms: ${item.synonym || "-"}`,
              detail: "Essential Academic Vocabulary for IELTS Reading & Writing Band 7.0+",
              exampleCn: item.example,
              exampleKr: item.translation
            });
          }
        });
        rawItems = items;
      } else if (mode === "listening") {
        const filtered = filterByDifficultyAndSrs(ieltsData.listening, diff, count);
        rawItems = filtered.map(item => {
          return {
            type: "listening",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: `IELTS Listening ${item.category}`,
            chinese: item.question,
            pinyin: "",
            speechText: item.audioText,
            promptKey: "ielts_listening",
            prompt: "🎧 Listen carefully to the audio and select the most accurate answer:",
            options: shuffle([...item.options]),
            answer: item.answer,
            dialogue: item.dialogue,
            questionText: item.question,
            collocation: `Test Section: ${item.category}`,
            detail: item.tip,
            translation: item.translation,
            exampleCn: item.audioText,
            exampleKr: item.translation
          };
        });
      } else if (mode === "chengyu") {
        const filtered = filterByDifficultyAndSrs(ieltsData.idioms, diff, count);
        rawItems = filtered.map((item, idx) => {
          const isCloze = (idx % 2 === 0);
          const fullExampleCn = item.example || (item.sentence ? item.sentence.replace("____", item.idiom) : item.idiom);
          if (isCloze && item.sentence) {
            const wrongPool = ieltsData.idioms.filter(c => c.idiom !== item.idiom).map(c => c.idiom);
            const options = shuffle([item.idiom, ...sampleArray(wrongPool, 3)]);
            return {
              type: "chengyu_cloze",
              rawItem: item,
              isReview: Boolean(item._isReview),
              difficulty: item.difficulty || diff,
              category: "IELTS Idioms & Phrases (Context)",
              chinese: item.sentence,
              // 문제 풀이 중 정답 숙어가 중간(#main-pinyin)에 노출되지 않도록 빈 문자열 유지
              pinyin: "",
              postAnswerPinyin: `Idiom: ${item.idiom}`,
              speechText: item.sentence,
              postAnswerSpeechText: fullExampleCn,
              promptKey: "ielts_idiom_cloze",
              prompt: "Choose the most appropriate idiom to fill in the blank [ ____ ]:",
              options: options,
              answer: item.idiom,
              collocation: `Idiom: ${item.idiom}`,
              detail: `Meaning: ${item.meaning} (High-scoring expression for IELTS Speaking & Writing)`,
              exampleCn: fullExampleCn,
              exampleKr: item.translation || `의미: ${item.meaning}`
            };
          } else {
            const wrongPool = ieltsData.idioms.filter(c => c.meaning !== item.meaning).map(c => c.meaning);
            const options = shuffle([item.meaning, ...sampleArray(wrongPool, 3)]);
            return {
              type: "chengyu_meaning",
              rawItem: item,
              isReview: Boolean(item._isReview),
              difficulty: item.difficulty || diff,
              category: "IELTS Idioms & Phrases (Meaning)",
              chinese: item.idiom,
              pinyin: "",
              speechText: item.idiom,
              promptKey: "ielts_idiom_meaning",
              prompt: "Select the correct Korean meaning for this academic idiom:",
              options: options,
              answer: item.meaning,
              collocation: `Idiom: ${item.idiom}`,
              detail: "High-scoring expression for IELTS Speaking & Writing Band 7.0+",
              exampleCn: fullExampleCn,
              exampleKr: item.translation || item.meaning
            };
          }
        });
      } else if (mode === "cloze") {
        const filtered = filterByDifficultyAndSrs(ieltsData.cloze, diff, count);
        rawItems = filtered.map(item => {
          const fullSentence = item.sentence.replace("____", item.answer);
          return {
            type: "cloze",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: "IELTS Academic Collocation",
            chinese: item.sentence,
            // 문제 풀이 중 정답이 중간(#main-pinyin)에 노출되지 않도록 빈 문자열 유지
            pinyin: "",
            postAnswerPinyin: `Collocation: ${item.collocation}`,
            speechText: item.sentence,
            postAnswerSpeechText: fullSentence,
            promptKey: "ielts_cloze",
            prompt: "Select the natural academic collocation for the blank:",
            options: shuffle([...item.options]),
            answer: item.answer,
            collocation: item.collocation,
            detail: item.explanation,
            exampleCn: fullSentence,
            exampleKr: item.translation
          };
        });
      } else if (mode === "grammar") {
        const filtered = filterByDifficultyAndSrs(ieltsData.grammar, diff, count);
        rawItems = filtered.map(item => {
          const correctVal = item.options[item.answer - 1];
          const modelSentence = item.example || correctVal;
          const modelTranslation = item.translation || `${item.category} model sentence for IELTS Writing.`;
          return {
            type: "grammar",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: `Grammar: ${item.category}`,
            chinese: item.question,
            pinyin: "",
            // 문제 풀이 전 정답 문장이 음성으로 읽혀 정답이 노출되지 않도록 차단
            speechText: "",
            postAnswerSpeechText: modelSentence,
            promptKey: "ielts_grammar",
            prompt: "Choose the sentence with flawless academic grammar and structure:",
            options: shuffle([...item.options]),
            answer: correctVal,
            collocation: `Structure: ${item.category}`,
            detail: item.explanation,
            exampleCn: modelSentence,
            exampleKr: modelTranslation
          };
        });
      } else if (mode === "reading") {
        const filtered = filterByDifficultyAndSrs(ieltsData.reading, diff, count);
        rawItems = filtered.map(item => {
          return {
            type: "reading",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: item.category || "IELTS Reading",
            title: item.title,
            passage: item.passage,
            lineCount: item.lineCount || item.passage.split("\n").length,
            chinese: item.question,
            pinyin: "",
            speechText: item.passage,
            questionText: item.question,
            promptKey: "ielts_reading",
            prompt: "Read the passage carefully and choose the correct option:",
            options: shuffle([...item.options]),
            answer: item.answer,
            keySentence: item.keySentence,
            collocation: item.collocation,
            detail: item.explanation,
            translation: item.translation,
            exampleCn: `[Key Paraphrasing Clue]\n${item.keySentence || item.title}`,
            exampleKr: item.translation
          };
        });
      } else if (mode === "dictation") {
        const pool = (ieltsData.dictation && ieltsData.dictation.length > 0) ? ieltsData.dictation : ieltsData.vocab;
        const filtered = filterByDifficultyAndSrs(pool, diff, count);
        rawItems = filtered.map(item => {
          const targetSentence = item.sentence || item.example || item.word;
          const phonetics = item.phonetics || item.keyPoint || "";
          const translation = item.translation || item.meaning || "";
          return {
            type: "dictation",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: "🎙️ IELTS Speaking Dictation",
            chinese: targetSentence,
            pinyin: phonetics,
            translation: translation,
            speechText: targetSentence,
            options: [],
            answer: targetSentence,
            collocation: `Key Expression: ${item.keyPoint || phonetics || targetSentence}`,
            detail: `핵심 구문: ${phonetics} — 원어민 억양과 강세를 듣고 똑같이 따라 말해 보세요.`,
            exampleCn: targetSentence,
            exampleKr: translation
          };
        });
      } else if (mode === "ox") {
        const pool = ieltsData.ox || window.APP_DATA?.ielts?.ox || [];
        const oxCount = (count === "all") ? (pool.length || 15) : count;
        const filtered = filterByDifficultyAndSrs(pool, diff, oxCount);
        rawItems = filtered.map(item => {
          const normAns = String(item.answer || "O").trim().toUpperCase() === "X" ? "X" : "O";
          const domainTag = item.domain ? `[${item.domain}] ` : "";
          return {
            type: "ox",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: item.category || `⭕ IELTS OX Quiz · ${item.domain || "Integrated"}`,
            chinese: item.question,
            pinyin: item.target ? `${domainTag}Key Target: ${item.target}` : "",
            postAnswerPinyin: item.pinyin || "",
            speechText: item.speechText || "",
            postAnswerSpeechText: item.postAnswerSpeechText || item.example || "",
            promptKey: "ielts_ox",
            prompt: "위 설명 또는 영어 문장이 맞으면 O, 틀리면 X를 고르세요.",
            options: ["O", "X"],
            _shuffled: true,
            answer: normAns,
            collocation: item.collocation || item.target || "-",
            detail: item.explanation || "",
            exampleCn: item.example || item.target || "-",
            exampleKr: item.translation || "-"
          };
        });
      } else if (mode === "mixed") {
        const perMode = (count === "all") ? "all" : Math.max(2, Math.ceil(count / 8) + 1);
        const l = buildQuestions("ielts", "listening", perMode, diff);
        const v = buildQuestions("ielts", "vocab", perMode, diff);
        const id = buildQuestions("ielts", "chengyu", perMode, diff);
        const cl = buildQuestions("ielts", "cloze", perMode, diff);
        const r = buildQuestions("ielts", "reading", perMode, diff);
        const g = buildQuestions("ielts", "grammar", perMode, diff);
        const d = buildQuestions("ielts", "dictation", perMode, diff);
        const ox = buildQuestions("ielts", "ox", perMode, diff);
        const combined = [...l, ...v, ...id, ...cl, ...r, ...g, ...d, ...ox];
        const rev = shuffle(combined.filter(q => q.isReview));
        const rest = shuffle(combined.filter(q => !q.isReview));
        rawItems = [...rev, ...rest];
      }
    }

    if (lang === "jlpt") {
      const ds = jlptData || {};
      const idiomPool = ds.idioms || ds.chengyu || [];
      if (mode === "vocab") {
        const filtered = filterByDifficultyAndSrs(ds.vocab || [], diff, count);
        let items = [];
        filtered.forEach(item => {
          const isReverse = Math.random() < 0.5;
          const exampleTranslation = item.translation
            ? `${item.translation} (뜻: ${item.meaning})`
            : `[뜻] ${item.meaning}`;
          const itemColloc = item.collocation || `어휘: ${item.word} [${item.pinyin || ""}] - ${item.pos || "단어"}`;
          const itemDetail = item.explanation || item.detail || item.tip || `JLPT ${currentJlptLevel} 필수 어휘입니다. 후리가나 발음 및 예문과 함께 기억해 두세요.`;

          if (isReverse) {
            const wrongPool = (ds.vocab || []).filter(v => v.word !== item.word).map(v => v.word);
            const options = shuffle([item.word, ...sampleArray(wrongPool, 3)]);
            items.push({
              type: "vocab",
              rawItem: item,
              isReview: Boolean(item._isReview),
              difficulty: item.difficulty || diff,
              category: `JLPT ${currentJlptLevel} 문자·어휘 (${item.pos || "단어"}) [뜻➔일본어]`,
              chinese: item.meaning,
              pinyin: "",
              speechText: "",
              postAnswerSpeechText: item.word,
              postAnswerPinyin: `${item.word} [${item.pinyin || ""}]`,
              promptKey: "jlpt_vocab_reverse",
              prompt: "제시된 뜻을 가진 올바른 일본어 어휘를 고르세요.",
              options: options,
              answer: item.word,
              collocation: itemColloc,
              detail: itemDetail,
              exampleCn: item.example || item.word,
              exampleKr: exampleTranslation
            });
          } else {
            const wrongPool = (ds.vocab || []).filter(v => v.meaning !== item.meaning).map(v => v.meaning);
            const options = shuffle([item.meaning, ...sampleArray(wrongPool, 3)]);
            items.push({
              type: "vocab",
              rawItem: item,
              isReview: Boolean(item._isReview),
              difficulty: item.difficulty || diff,
              category: `JLPT ${currentJlptLevel} 문자·어휘 (${item.pos || "단어"})`,
              chinese: item.word,
              pinyin: item.pinyin || "",
              speechText: item.word,
              promptKey: "jlpt_vocab_meaning",
              prompt: "다음 일본어 어휘의 올바른 한국어 뜻을 고르세요.",
              options: options,
              answer: item.meaning,
              collocation: itemColloc,
              detail: itemDetail,
              exampleCn: item.example || item.word,
              exampleKr: exampleTranslation
            });
          }
        });
        rawItems = items;
      } else if (mode === "listening") {
        const filtered = filterByDifficultyAndSrs(ds.listening || [], diff, count);
        rawItems = filtered.map(item => {
          return {
            type: "listening",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: `JLPT ${currentJlptLevel} 청해 (${item.category || "실전 대화"})`,
            chinese: item.question,
            pinyin: "",
            speechText: item.audioText,
            promptKey: "jlpt_listening",
            prompt: "🎧 일본어 대화와 질문을 잘 듣고 가장 알맞은 답을 고르세요.",
            options: shuffle([...(item.options || [])]),
            answer: item.answer,
            dialogue: item.dialogue,
            questionText: item.question,
            collocation: item.collocation || `청해 영역: ${item.category || "일상·비즈니스 회화"}`,
            detail: item.tip || item.explanation || "",
            translation: item.translation,
            exampleCn: item.audioText,
            exampleKr: item.translation
          };
        });
      } else if (mode === "chengyu") {
        const filtered = filterByDifficultyAndSrs(idiomPool, diff, count);
        rawItems = filtered.map((item, idx) => {
          const expr = item.idiom || item.chengyu || item.word || "";
          const isCloze = (idx % 2 === 0);
          const fullExampleCn = item.example || (item.sentence ? item.sentence.replace("____", expr) : expr);
          if (isCloze && item.sentence) {
            const wrongPool = idiomPool.filter(c => (c.idiom || c.chengyu) !== expr).map(c => c.idiom || c.chengyu);
            const options = shuffle([expr, ...sampleArray(wrongPool, 3)]);
            return {
              type: "chengyu_cloze",
              rawItem: item,
              isReview: Boolean(item._isReview),
              difficulty: item.difficulty || diff,
              category: `JLPT ${currentJlptLevel} 관용구·속담 (문맥 빈칸)`,
              chinese: item.sentence,
              pinyin: "",
              postAnswerPinyin: `${expr} [${item.pinyin || ""}]`,
              speechText: item.sentence,
              postAnswerSpeechText: fullExampleCn,
              promptKey: "jlpt_idiom_cloze",
              prompt: "문맥의 빈칸 [ ____ ] 에 가장 어울리는 일본어 관용표현을 고르세요.",
              options: options,
              answer: expr,
              collocation: `관용표현: ${expr} (${item.pinyin || ""})`,
              detail: item.explanation || `의미: ${item.meaning} (JLPT 필수 관용표현)`,
              exampleCn: fullExampleCn,
              exampleKr: item.translation || `의미: ${item.meaning}`
            };
          } else {
            const wrongPool = idiomPool.filter(c => c.meaning !== item.meaning).map(c => c.meaning);
            const options = shuffle([item.meaning, ...sampleArray(wrongPool, 3)]);
            return {
              type: "chengyu_meaning",
              rawItem: item,
              isReview: Boolean(item._isReview),
              difficulty: item.difficulty || diff,
              category: `JLPT ${currentJlptLevel} 관용구·속담 (의미 파악)`,
              chinese: expr,
              pinyin: item.pinyin || "",
              speechText: expr,
              promptKey: "jlpt_idiom_meaning",
              prompt: "다음 일본어 관용구·속담의 올바른 의미를 고르세요.",
              options: options,
              answer: item.meaning,
              collocation: `관용표현: ${expr} (${item.pinyin || ""})`,
              detail: item.explanation || `JLPT 빈출 관용표현입니다.`,
              exampleCn: fullExampleCn,
              exampleKr: item.translation || item.meaning
            };
          }
        });
      } else if (mode === "cloze") {
        const filtered = filterByDifficultyAndSrs(ds.cloze || [], diff, count);
        rawItems = filtered.map(item => {
          const fullSentence = item.sentence.replace("____", item.answer);
          return {
            type: "cloze",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: `JLPT ${currentJlptLevel} 연어·빈칸 완성 (共起表現)`,
            chinese: item.sentence,
            pinyin: "",
            postAnswerPinyin: `연어: ${item.collocation || item.answer}`,
            speechText: item.sentence,
            postAnswerSpeechText: fullSentence,
            promptKey: "jlpt_cloze",
            prompt: "문맥과 자연스러운 일본어 연어(共起表現)를 고려해 빈칸에 들어갈 말을 고르세요.",
            options: shuffle([...(item.options || [])]),
            answer: item.answer,
            collocation: item.collocation,
            detail: item.explanation,
            exampleCn: fullSentence,
            exampleKr: item.translation
          };
        });
      } else if (mode === "grammar") {
        const filtered = filterByDifficultyAndSrs(ds.grammar || [], diff, count);
        rawItems = filtered.map(item => {
          const correctVal = resolveGrammarAnswer(item);
          const modelSentence = item.example || correctVal;
          const modelTranslation = item.translation || `${item.category} 문형이 적용된 모범 문장입니다.`;
          return {
            type: "grammar",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: `JLPT ${currentJlptLevel} 문법: ${item.category}`,
            chinese: item.question,
            pinyin: "",
            speechText: "",
            postAnswerSpeechText: modelSentence,
            promptKey: "jlpt_grammar",
            prompt: "일본어 문법 규칙과 문맥에 가장 알맞은 문장을 고르세요.",
            options: shuffle([...(item.options || [])]),
            answer: correctVal,
            collocation: `핵심 문형: ${item.category}`,
            detail: item.explanation || "",
            exampleCn: modelSentence,
            exampleKr: modelTranslation
          };
        });
      } else if (mode === "reading") {
        const filtered = filterByDifficultyAndSrs(ds.reading || [], diff, count);
        rawItems = filtered.map(item => {
          return {
            type: "reading",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: item.category || `JLPT ${currentJlptLevel} 독해`,
            title: item.title,
            passage: item.passage,
            lineCount: item.lineCount || item.passage.split("\n").length,
            chinese: item.question,
            pinyin: "",
            speechText: item.passage,
            questionText: item.question,
            promptKey: "jlpt_reading",
            prompt: "일본어 지문을 주의 깊게 읽고 질문에 가장 알맞은 보기를 고르세요.",
            options: shuffle([...(item.options || [])]),
            answer: item.answer,
            keySentence: item.keySentence,
            collocation: item.collocation,
            detail: item.explanation,
            translation: item.translation,
            exampleCn: `[지문 핵심 단서]\n${item.keySentence || item.title}`,
            exampleKr: item.translation
          };
        });
      } else if (mode === "dictation") {
        const pool = (ds.dictation && ds.dictation.length > 0) ? ds.dictation : (ds.vocab || []);
        const filtered = filterByDifficultyAndSrs(pool, diff, count);
        rawItems = filtered.map(item => {
          const targetSentence = item.sentence || item.example || item.word;
          const phonetics = item.phonetics || item.pinyin || item.keyPoint || "";
          const translation = item.translation || item.meaning || "";
          return {
            type: "dictation",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: `🎙️ JLPT ${currentJlptLevel} 일본어 말하기 딕테이션`,
            chinese: targetSentence,
            pinyin: phonetics,
            translation: translation,
            speechText: targetSentence,
            options: [],
            answer: targetSentence,
            collocation: `핵심 표현: ${item.keyPoint || phonetics || targetSentence}`,
            detail: `발음 가이드: ${phonetics} — 일본어 원어민 억양과 박자(모라)를 듣고 똑같이 따라 말해 보세요.`,
            exampleCn: targetSentence,
            exampleKr: translation
          };
        });
      } else if (mode === "ox") {
        const fallbackJlptOx = jlptLevelsData?.["N2"]?.ox || window.APP_DATA?.jlpt?.ox || [];
        const pool = (ds.ox && ds.ox.length > 0) ? ds.ox : fallbackJlptOx;
        const oxCount = (count === "all") ? (pool.length || 15) : count;
        const filtered = filterByDifficultyAndSrs(pool, diff, oxCount);
        rawItems = filtered.map(item => {
          const normAns = String(item.answer || "O").trim().toUpperCase() === "X" ? "X" : "O";
          const domainTag = item.domain ? `[${item.domain}] ` : "";
          return {
            type: "ox",
            rawItem: item,
            isReview: Boolean(item._isReview),
            difficulty: item.difficulty || diff,
            category: item.category || `⭕ JLPT ${currentJlptLevel} OX 퀴즈 · ${item.domain || "통합"}`,
            chinese: item.question,
            pinyin: item.target ? `${domainTag}핵심 포인트: ${item.target}` : "",
            postAnswerPinyin: item.pinyin || "",
            speechText: item.speechText || "",
            postAnswerSpeechText: item.postAnswerSpeechText || item.example || "",
            promptKey: "jlpt_ox",
            prompt: "위 설명 또는 일본어 문장이 맞으면 O, 틀리면 X를 고르세요.",
            options: ["O", "X"],
            _shuffled: true,
            answer: normAns,
            collocation: item.collocation || item.target || "-",
            detail: item.explanation || "",
            exampleCn: item.example || item.target || "-",
            exampleKr: item.translation || "-"
          };
        });
      } else if (mode === "mixed") {
        const perMode = (count === "all") ? "all" : Math.max(2, Math.ceil(count / 8) + 1);
        const l = buildQuestions("jlpt", "listening", perMode, diff);
        const v = buildQuestions("jlpt", "vocab", perMode, diff);
        const id = buildQuestions("jlpt", "chengyu", perMode, diff);
        const cl = buildQuestions("jlpt", "cloze", perMode, diff);
        const r = buildQuestions("jlpt", "reading", perMode, diff);
        const g = buildQuestions("jlpt", "grammar", perMode, diff);
        const d = buildQuestions("jlpt", "dictation", perMode, diff);
        const ox = buildQuestions("jlpt", "ox", perMode, diff);
        const combined = [...l, ...v, ...id, ...cl, ...r, ...g, ...d, ...ox];
        const rev = shuffle(combined.filter(q => q.isReview));
        const rest = shuffle(combined.filter(q => !q.isReview));
        rawItems = [...rev, ...rest];
      }
    }

    if (count !== "all" && rawItems.length > count) {
      rawItems = rawItems.slice(0, count);
    }
    return shuffle(rawItems);
  }

  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function sampleArray(arr, n) {
    const s = shuffle(arr);
    return s.slice(0, n);
  }

  // 7. 화면 렌더링 및 문제별 타이머 & 타임아웃 힌트 엔진
  function playHintSound() {
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      [440.0, 554.37].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.1);
        gain.gain.setValueAtTime(0.001, now + idx * 0.1);
        gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.1 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.1 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.1);
        osc.stop(now + idx * 0.1 + 0.26);
      });
    } catch (e) {}
  }

  function buildQuestionHint(q, uiLang) {
    if (!q) return "";
    const rows = [];
    const raw = q.rawItem || {};
    const addRow = (label, val) => {
      if (!val) return;
      rows.push(
        `<div class="timer-hint-row"><span class="timer-hint-label">${escapeHtml(label)}</span><span class="timer-hint-val">${escapeHtml(String(val))}</span></div>`
      );
    };

    if (q.type === "vocab") {
      const targetWord = raw.word || q.answer || "";
      if (q.postAnswerSpeechText) {
        // 역방향 (뜻 -> 단어 선택)
        const firstChar = targetWord ? targetWord.charAt(0) : "";
        if (currentLanguage === "hsk") {
          addRow("💡 발음(병음) 단서:", raw.pinyin || q.pinyin || "-");
          addRow("🔤 글자 수 & 첫 글자:", `총 ${targetWord.length}글자 · 첫 글자 「${firstChar}...」 (${raw.pos || "어휘"})`);
        } else {
          addRow("💡 유의어 & 품사:", `${raw.synonym || "-"} (${raw.pos || "word"})`);
          addRow("🔤 철자 힌트:", `총 ${targetWord.length}글자 · "${firstChar}..." 로 시작`);
        }
        if (raw.example && targetWord) {
          const maskedEx = raw.example.split(targetWord).join("____");
          addRow("📖 문맥 예문 힌트:", maskedEx);
        }
      } else {
        // 정방향 (단어 -> 뜻 선택)
        if (currentLanguage === "hsk") {
          addRow("💡 병음 & 품사:", `${raw.pinyin || q.pinyin || "-"} (${raw.pos || "어휘"})`);
        } else {
          addRow("💡 유의어(Synonyms):", `${raw.synonym || "-"} (${raw.pos || "word"})`);
        }
        if (raw.example) {
          addRow("📖 실전 예문 문맥:", raw.example);
        }
        if (q.answer) {
          const firstHint = String(q.answer).trim().slice(0, 2);
          addRow("🔑 의미 초성/시작 힌트:", `「${firstHint}...」 관련 의미`);
        }
      }
    } else if (q.type === "listening") {
      addRow("❓ 질문 원문 공개:", q.questionText || q.chinese || "-");
      if (q.dialogue && q.dialogue.length > 0) {
        const lastTurn = q.dialogue[q.dialogue.length - 1];
        addRow("🎧 핵심 대화 단서:", `${lastTurn.speaker}: ${lastTurn.text}`);
      }
      if (q.detail || raw.tip) {
        addRow("📌 청취 공략 포인트:", q.detail || raw.tip);
      }
    } else if (q.type === "chengyu_cloze") {
      addRow("💡 빈칸 표현의 핵심 의미:", raw.meaning || "-");
      if (currentLanguage === "hsk" && raw.pinyin) {
        addRow("🗣️ 성어 병음 단서:", raw.pinyin);
      } else if (raw.idiom) {
        const firstWord = raw.idiom.split(/\s+/)[0] || "";
        addRow("🔤 첫 단어 단서:", `"${firstWord} ..."` );
      }
      if (raw.translation) {
        addRow("🇰🇷 문장 전체 해석:", raw.translation);
      }
    } else if (q.type === "chengyu_meaning") {
      if (raw.pinyin) {
        addRow("🗣️ 발음(병음):", raw.pinyin);
      }
      addRow("📖 문맥 활용 예문:", q.exampleCn || raw.example || raw.sentence || "-");
      if (q.answer) {
        addRow("🔑 의미 힌트:", `「${String(q.answer).trim().slice(0, 3)}...」`);
      }
    } else if (q.type === "cloze") {
      const maskedColloc = q.answer
        ? String(q.collocation || "").split(q.answer).join("____")
        : (q.collocation || "-");
      addRow("🔗 핵심 짝꿍(搭配) 구조:", maskedColloc);
      if (q.detail || raw.explanation) {
        addRow("📌 호응 공략 힌트:", q.detail || raw.explanation);
      }
      if (q.exampleKr || raw.translation) {
        addRow("🇰🇷 문장 의미:", q.exampleKr || raw.translation);
      }
    } else if (q.type === "reading") {
      if (q.keySentence) {
        addRow("🎯 지문 내 정답 단서 문장:", q.keySentence);
      }
      if (q.collocation) {
        addRow("🔗 핵심 어휘/패러프레이징:", q.collocation);
      }
      if (q.detail) {
        addRow("📌 독해 공략 힌트:", q.detail);
      }
    } else if (q.type === "grammar") {
      addRow("📑 적용 문법 공식:", q.collocation || raw.category || "-");
      if (q.detail || raw.explanation) {
        addRow("📌 어순 & 구문 힌트:", q.detail || raw.explanation);
      }
      if (q.exampleKr || raw.translation) {
        addRow("🇰🇷 완성 문장 해석:", q.exampleKr || raw.translation);
      }
    } else if (q.type === "dictation") {
      addRow("🇰🇷 문장 의미:", q.translation || "-");
      if (q.pinyin) {
        addRow("🗣️ 발음/병음 가이드:", q.pinyin);
      }
      addRow("👁️ 정답 원문 힌트:", q.chinese || "-");
    } else if (q.type === "ox") {
      addRow("🎯 출제 영역 & 대상:", `${raw.domain || "통합"} · ${raw.target || "-"}`);
      if (q.collocation) {
        addRow("🔗 핵심 규칙/연어:", q.collocation);
      }
      if (q.exampleCn && q.exampleKr) {
        addRow("📖 표준 예문 단서:", `${q.exampleCn} (${q.exampleKr})`);
      }
    } else {
      addRow("💡 핵심 포인트:", q.collocation || "-");
      addRow("📌 풀이 힌트:", q.detail || "-");
    }

    if (rows.length === 0) {
      addRow("💡 풀이 힌트:", q.detail || q.collocation || q.exampleKr || "문맥과 호응 관계를 다시 확인해 보세요.");
    }
    return rows.join("");
  }

  function stopQuestionTimer(isTimeout = false) {
    if (questionTimerInterval) {
      clearInterval(questionTimerInterval);
      questionTimerInterval = null;
    }
    if (quizTimerBadge) {
      if (isTimeout) {
        quizTimerBadge.className = "timer-badge timeout";
      } else if (answered) {
        quizTimerBadge.className = "timer-badge paused";
      } else {
        quizTimerBadge.className = "timer-badge";
      }
    }
    if (timerBarFill && isTimeout) {
      timerBarFill.style.width = "0%";
      timerBarFill.className = "timer-bar-fill timeout";
    }
  }

  function triggerQuestionTimeoutHint(targetQuestion) {
    const q = targetQuestion || questions[currentIndex];
    if (!q || answered) return;

    questionTimerExpired = true;
    questionRemainingSeconds = 0;
    if (timerDisplay) timerDisplay.textContent = "00:00";
    stopQuestionTimer(true);
    playHintSound();

    const t = I18N[currentUiLang] || I18N.ko;
    const diff = q.difficulty || currentDifficulty || "중";
    const limitSec = getQuestionTimeLimit(diff);

    if (timerHintBadge && t.timerHintBadge) {
      timerHintBadge.textContent = t.timerHintBadge;
    }
    if (timerHintLimitInfo && t.timerHintLimitInfo) {
      timerHintLimitInfo.textContent = t.timerHintLimitInfo(diff, limitSec);
    }
    if (timerHintContent) {
      timerHintContent.innerHTML = buildQuestionHint(q, currentUiLang);
    }
    if (timerHintBox) {
      timerHintBox.classList.remove("hidden");
    }

    // 딕테이션 모드에서는 원문/병음 힌트 박스도 함께 자동 오픈
    if (q.type === "dictation" && dictationHintBox) {
      dictationHintBox.classList.remove("hidden");
      if (dictationHintLabel) {
        dictationHintLabel.textContent = "힌트 숨기기";
      }
    }

    // 장문 독해 모드에서는 지문 내 핵심 단서 문장(keySentence) 줄을 하이라이트하여 위치 안내
    if (q.type === "reading" && q.keySentence && readingPassageBody) {
      const keySent = q.keySentence.trim();
      const lineElements = readingPassageBody.querySelectorAll(".reading-line");
      let firstMatch = null;
      lineElements.forEach(lineElem => {
        const textSpan = lineElem.querySelector(".reading-line-text");
        if (textSpan && textSpan.textContent.includes(keySent)) {
          lineElem.classList.add("highlighted");
          if (!firstMatch) firstMatch = lineElem;
        }
      });
      if (firstMatch && typeof firstMatch.scrollIntoView === "function") {
        firstMatch.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }

  function startQuestionTimer(q) {
    stopQuestionTimer(false);
    const diff = (q && q.difficulty) || currentDifficulty || "중";
    questionTimeLimit = getQuestionTimeLimit(diff);
    questionRemainingSeconds = questionTimeLimit;
    questionTimerExpired = false;
    syncArchStore({
      timer: {
        limit: questionTimeLimit,
        remaining: questionRemainingSeconds,
        expired: false,
        mode: (q && q.type) || currentMode
      }
    });

    if (timerHintBox) timerHintBox.classList.add("hidden");
    if (timerHintContent) timerHintContent.innerHTML = "";
    if (timerDisplay) timerDisplay.textContent = formatTimerMMSS(questionRemainingSeconds);
    if (quizTimerBadge) quizTimerBadge.className = "timer-badge";
    if (timerBarFill) {
      timerBarFill.style.width = "100%";
      timerBarFill.className = "timer-bar-fill";
    }

    questionTimerInterval = setInterval(() => {
      if (answered || !quizView || !quizView.classList.contains("active")) {
        stopQuestionTimer(false);
        return;
      }

      questionRemainingSeconds = Math.max(0, questionRemainingSeconds - 1);
      if (timerDisplay) {
        timerDisplay.textContent = formatTimerMMSS(questionRemainingSeconds);
      }

      const pct = Math.max(0, (questionRemainingSeconds / questionTimeLimit) * 100);
      if (timerBarFill) {
        timerBarFill.style.width = `${pct}%`;
      }

      const warnThreshold = Math.min(15, Math.ceil(questionTimeLimit * 0.25));
      if (questionRemainingSeconds <= 5 && questionRemainingSeconds > 0) {
        if (quizTimerBadge) quizTimerBadge.className = "timer-badge danger";
        if (timerBarFill) timerBarFill.className = "timer-bar-fill danger";
      } else if (questionRemainingSeconds <= warnThreshold && questionRemainingSeconds > 0) {
        if (quizTimerBadge) quizTimerBadge.className = "timer-badge warning";
        if (timerBarFill) timerBarFill.className = "timer-bar-fill warning";
      }

      if (questionRemainingSeconds <= 0) {
        triggerQuestionTimeoutHint(q);
      }
    }, 1000);
  }

  // 자동화 QA 테스트를 위한 타이머 상태 및 제어 인터페이스 노출
  window.__HSK5_TIMER_TEST__ = {
    getQuestionTimeLimit,
    formatTimerMMSS,
    buildQuestionHint,
    startQuestionTimer,
    stopQuestionTimer,
    triggerQuestionTimeoutHint,
    getTimerState: () => ({
      limit: questionTimeLimit,
      remaining: questionRemainingSeconds,
      expired: questionTimerExpired
    })
  };

  function showView(viewId) {
    if (viewId !== "quiz") {
      stopQuestionTimer(false);
    }
    if (viewId !== "study") {
      stopStudyAutoplay();
    }
    setupView.classList.remove("active");
    quizView.classList.remove("active");
    resultView.classList.remove("active");
    if (studyView) studyView.classList.remove("active");
    if (resourcesView) resourcesView.classList.remove("active");

    if (viewId === "setup") {
      activeNavTab = "quiz";
      updateNavTabsUI();
      updateSrsDashboard();
      setupView.classList.add("active");
    }
    if (viewId === "quiz") {
      activeNavTab = "quiz";
      updateNavTabsUI();
      quizView.classList.add("active");
    }
    if (viewId === "result") {
      activeNavTab = "quiz";
      updateNavTabsUI();
      resultView.classList.add("active");
    }
    if (viewId === "study") {
      activeNavTab = "study";
      updateNavTabsUI();
      if (studyView) studyView.classList.add("active");
      loadStudyItems();
    }
    if (viewId === "resources") {
      activeNavTab = "resources";
      updateNavTabsUI();
      if (resourcesView) resourcesView.classList.add("active");
      renderResourcesView();
    }
    syncArchStore({ navMode: activeNavTab });
  }

  function updateNavTabsUI() {
    if (navModeStudy) navModeStudy.classList.toggle("active", activeNavTab === "study");
    if (navModeQuiz) navModeQuiz.classList.toggle("active", activeNavTab === "quiz");
    if (navModeResources) navModeResources.classList.toggle("active", activeNavTab === "resources");
  }

  // ==========================================
  // 공부 모드 (Study & Flashcard) 로직
  // ==========================================

  // 백엔드 API 우선 호출 (실패 시 프론트엔드 내장 데이터 동기 폴백)
  async function fetchStudyItemsFromApi(subject, mode, diff) {
    try {
      const url = `/api/study/items?subject=${encodeURIComponent(subject)}&mode=${encodeURIComponent(mode)}&diff=${encodeURIComponent(diff)}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        if (json && Array.isArray(json.items) && json.items.length > 0) {
          console.log(`[Study API] Loaded ${json.items.length} items from backend (${url})`);
          return json.items;
        }
      }
    } catch (e) {
      // 프론트엔드 로컬 데이터로 원활하게 자동 폴백
    }

    // 폴백: 로컬 hskData / ieltsData / jlptData 사용
    const dataset = (subject === "hsk")
      ? hskData
      : (subject === "jlpt" ? jlptData : ieltsData);
    let list = [];
    if (mode === "vocab") list = dataset.vocab || [];
    else if (mode === "grammar") list = dataset.grammar || [];
    else if (mode === "listening") list = dataset.listening || [];
    else if (mode === "chengyu") {
      list = (subject === "hsk")
        ? (dataset.chengyu || [])
        : (dataset.idioms || dataset.chengyu || []);
    }

    if (diff && diff !== "all") {
      list = list.filter(item => item.difficulty === diff);
    }
    return list;
  }

  async function loadStudyItems() {
    stopListeningAudio();
    isCardFlipped = false;
    if (flashcard) flashcard.classList.remove("flipped");

    const items = await fetchStudyItemsFromApi(currentLanguage, studyCategory, studyDifficulty);
    studyItems = items ? [...items] : [];
    studyCurrentIndex = 0;
    renderCurrentStudyCard();
  }

  function getListeningDialogueText(item) {
    if (!item) return "";
    if (item.dialogue && Array.isArray(item.dialogue) && item.dialogue.length > 0) {
      return item.dialogue.map(d => `${d.speaker}: ${d.text}`).join("  ");
    }
    return item.audioText || item.question || "";
  }

  function renderCurrentStudyCard() {
    if (!studyItems || studyItems.length === 0) {
      if (studyItemCounter) studyItemCounter.textContent = "0 / 0";
      if (cardPrimaryText) cardPrimaryText.textContent = "-";
      if (cardSecondaryText) cardSecondaryText.textContent = "";
      if (cardPosBadge) cardPosBadge.style.display = "none";
      if (cardMeaningKo) cardMeaningKo.textContent = "표시할 데이터가 없습니다.";
      if (cardMeaningEn) cardMeaningEn.textContent = "-";
      if (cardMeaningZh) cardMeaningZh.textContent = "-";
      if (cardExampleBox) cardExampleBox.style.display = "none";
      if (cardGrammarBox) cardGrammarBox.style.display = "none";
      return;
    }

    if (studyCurrentIndex < 0) studyCurrentIndex = 0;
    if (studyCurrentIndex >= studyItems.length) studyCurrentIndex = studyItems.length - 1;

    const item = studyItems[studyCurrentIndex];
    if (studyItemCounter) {
      studyItemCounter.textContent = `${studyCurrentIndex + 1} / ${studyItems.length}`;
    }

    // 난이도 배지
    const diff = item.difficulty || "중";
    const dInfo = getDiffInfo(diff, currentUiLang);
    if (cardDiffBadge) {
      cardDiffBadge.textContent = dInfo.label;
      cardDiffBadge.className = `card-badge ${dInfo.cls}`;
    }

    // 과목/카테고리 태그
    const lvKo = getHskLevelLabel(currentHskLevel, "ko");
    if (cardCatBadge) {
      let catName = "";
      if (studyCategory === "vocab") {
        catName = (currentLanguage === "hsk")
          ? `신 HSK ${lvKo} 필수 어휘`
          : (currentLanguage === "jlpt" ? `JLPT ${currentJlptLevel} 문자·어휘` : "IELTS 핵심 어휘");
      } else if (studyCategory === "grammar") {
        catName = (currentLanguage === "hsk")
          ? `신 HSK ${lvKo} 필수 문법`
          : (currentLanguage === "jlpt" ? `JLPT ${currentJlptLevel} 필수 문법` : "IELTS 라이팅 문법");
      } else if (studyCategory === "listening") {
        catName = (currentLanguage === "hsk")
          ? `신 HSK ${lvKo} 실전 듣기`
          : (currentLanguage === "jlpt" ? `JLPT ${currentJlptLevel} 실전 청해` : "IELTS 실전 리스닝");
      } else {
        catName = (currentLanguage === "hsk")
          ? `신 HSK ${lvKo} 사자성어`
          : (currentLanguage === "jlpt" ? `JLPT ${currentJlptLevel} 관용구·속담` : "IELTS 필수 관용구");
      }
      cardCatBadge.textContent = catName;
    }

    // 앞면 렌더링
    if (studyCategory === "vocab") {
      cardPrimaryText.textContent = item.word || "";
      cardSecondaryText.textContent = (currentLanguage === "hsk" || currentLanguage === "jlpt")
        ? (item.pinyin || "")
        : (item.synonym ? `Synonym: ${item.synonym}` : "");
      cardSecondaryText.style.display = (cardSecondaryText.textContent ? "block" : "none");

      if (item.pos) {
        cardPosBadge.style.display = "inline-block";
        cardPosBadge.textContent = item.pos;
      } else {
        cardPosBadge.style.display = "none";
      }
    } else if (studyCategory === "chengyu") {
      cardPrimaryText.textContent = item.chengyu || item.idiom || "";
      cardSecondaryText.textContent = (currentLanguage === "hsk" || currentLanguage === "jlpt") ? (item.pinyin || "") : "";
      cardSecondaryText.style.display = (cardSecondaryText.textContent ? "block" : "none");
      cardPosBadge.style.display = "inline-block";
      cardPosBadge.textContent = (currentLanguage === "hsk")
        ? "사자성어"
        : (currentLanguage === "jlpt" ? "관용구·속담" : "Idiom");
    } else if (studyCategory === "grammar") {
      cardPrimaryText.textContent = item.category || "";
      cardSecondaryText.textContent = item.example || item.question || "";
      cardSecondaryText.style.display = (cardSecondaryText.textContent ? "block" : "none");
      cardPosBadge.style.display = "inline-block";
      cardPosBadge.textContent = "핵심 어법";
    } else if (studyCategory === "listening") {
      const dlgText = getListeningDialogueText(item);
      cardPrimaryText.textContent = item.question || dlgText;
      cardSecondaryText.textContent = dlgText;
      cardSecondaryText.style.display = (cardSecondaryText.textContent ? "block" : "none");
      cardPosBadge.style.display = "inline-block";
      cardPosBadge.textContent = item.category || "실전 듣기";
    }

    // 뒷면 렌더링: 다국어 뜻 (한국어 / 영어 / 중국어)
    if (studyCategory === "listening") {
      const dlgText = getListeningDialogueText(item);
      if (cardMeaningKo) cardMeaningKo.textContent = `정답: ${item.answer || "-"}`;
      if (cardMeaningEn) cardMeaningEn.textContent = item.translation || "-";
      if (cardMeaningZh) cardMeaningZh.textContent = dlgText || "-";

      if (cardExampleBox) cardExampleBox.style.display = "block";
      if (cardExampleOrig) cardExampleOrig.textContent = dlgText;
      if (cardExampleTrans) cardExampleTrans.textContent = item.translation || "";

      if (item.tip) {
        if (cardGrammarBox) cardGrammarBox.style.display = "block";
        if (cardGrammarExp) cardGrammarExp.textContent = item.tip;
      } else {
        if (cardGrammarBox) cardGrammarBox.style.display = "none";
      }
    } else {
      if (cardMeaningKo) {
        cardMeaningKo.textContent = item.meaning || item.translation || item.category || "";
      }
      if (cardMeaningEn) {
        cardMeaningEn.textContent = item.meaning_en || item.category_en || item.synonym || "-";
      }
      if (cardMeaningZh) {
        cardMeaningZh.textContent = item.meaning_zh || item.category_zh || item.word || item.chengyu || "-";
      }

      // 예문 렌더링
      const origSentence = item.example || item.sentence || "";
      const transSentence = item.translation || "";
      if (origSentence) {
        if (cardExampleBox) cardExampleBox.style.display = "block";
        if (cardExampleOrig) cardExampleOrig.textContent = origSentence;
        if (cardExampleTrans) {
          const trans = (currentUiLang === "en")
            ? (item.translation_en || transSentence)
            : (currentUiLang === "zh")
              ? (item.translation_zh || transSentence)
              : transSentence;
          cardExampleTrans.textContent = trans;
        }
      } else {
        if (cardExampleBox) cardExampleBox.style.display = "none";
      }

      // 문법 공식 / 상세 해설 렌더링
      if (item.explanation || item.explanation_en || item.explanation_zh) {
        if (cardGrammarBox) cardGrammarBox.style.display = "block";
        if (cardGrammarExp) {
          const exp = (currentUiLang === "en")
            ? (item.explanation_en || item.explanation)
            : (currentUiLang === "zh")
              ? (item.explanation_zh || item.explanation)
              : (item.explanation || "");
          cardGrammarExp.textContent = exp;
        }
      } else {
        if (cardGrammarBox) cardGrammarBox.style.display = "none";
      }
    }

    // 뒤집기 상태 초기화
    isCardFlipped = false;
    if (flashcard) flashcard.classList.remove("flipped");

    // 이전/다음 버튼 활성/비활성 처리
    if (studyPrevBtn) studyPrevBtn.disabled = (studyCurrentIndex === 0);
    if (studyNextBtn) studyNextBtn.disabled = (studyCurrentIndex >= studyItems.length - 1);

    // 자동 발음 활성화 상태라면 앞면 단어 읽어주기
    if (autoTTS && activeNavTab === "study") {
      let speechWord = "";
      if (studyCategory === "grammar") {
        speechWord = item.example || item.category || "";
      } else if (studyCategory === "listening") {
        speechWord = getListeningDialogueText(item);
      } else {
        speechWord = item.word || item.chengyu || item.idiom || "";
      }
      if (speechWord) {
        playAudio(speechWord, cardFrontAudioBtn);
      }
    }
  }

  function toggleCardFlip() {
    isCardFlipped = !isCardFlipped;
    if (flashcard) {
      flashcard.classList.toggle("flipped", isCardFlipped);
    }
    if (isCardFlipped && autoTTS && activeNavTab === "study") {
      const item = studyItems[studyCurrentIndex];
      if (item) {
        const backSpeech = (studyCategory === "listening")
          ? (item.question || getListeningDialogueText(item))
          : (item.example || "");
        if (backSpeech) {
          playAudio(backSpeech, cardBackAudioBtn);
        }
      }
    }
  }

  function goPrevStudyCard() {
    if (studyCurrentIndex > 0) {
      studyCurrentIndex--;
      renderCurrentStudyCard();
    }
  }

  function goNextStudyCard() {
    if (studyCurrentIndex < studyItems.length - 1) {
      studyCurrentIndex++;
      renderCurrentStudyCard();
    } else if (isStudyAutoplay) {
      stopStudyAutoplay();
    }
  }

  function shuffleStudyCards() {
    if (!studyItems || studyItems.length <= 1) return;
    studyItems = shuffle([...studyItems]);
    studyCurrentIndex = 0;
    renderCurrentStudyCard();
  }

  function toggleStudyAutoplay() {
    if (isStudyAutoplay) {
      stopStudyAutoplay();
    } else {
      startStudyAutoplay();
    }
  }

  function startStudyAutoplay() {
    isStudyAutoplay = true;
    const t = I18N[currentUiLang] || I18N.ko;
    if (studyAutoplayText) studyAutoplayText.textContent = t.studyAutoplayOn;
    if (studyAutoplayBtn) studyAutoplayBtn.classList.add("active");

    if (studyAutoplayTimer) clearInterval(studyAutoplayTimer);
    studyAutoplayTimer = setInterval(() => {
      if (!isCardFlipped) {
        toggleCardFlip();
      } else {
        if (studyCurrentIndex >= studyItems.length - 1) {
          stopStudyAutoplay();
        } else {
          goNextStudyCard();
        }
      }
    }, 3500);
  }

  function stopStudyAutoplay() {
    isStudyAutoplay = false;
    const t = I18N[currentUiLang] || I18N.ko;
    if (studyAutoplayText) studyAutoplayText.textContent = t.studyAutoplayOff;
    if (studyAutoplayBtn) studyAutoplayBtn.classList.remove("active");
    if (studyAutoplayTimer) {
      clearInterval(studyAutoplayTimer);
      studyAutoplayTimer = null;
    }
  }

  function startQuiz() {
    syncArchStore({
      quizConfig: {
        quizMode: currentMode,
        difficulty: currentDifficulty,
        questionCount
      }
    });
    questions = buildQuestions(currentLanguage, currentMode, questionCount, currentDifficulty);
    if (!questions || questions.length === 0) {
      const t = I18N[currentUiLang] || I18N.ko;
      alert(t.alertNoQuestions);
      return;
    }
    currentIndex = 0;
    score = 0;
    showView("quiz");
    renderCurrentQuestion();
  }

  function renderCurrentQuestion() {
    stopListeningAudio();
    answered = false;
    const q = questions[currentIndex];
    startQuestionTimer(q);
    currentSpeechText = q.speechText || "";
    currentExampleSpeechText = q.exampleCn || "";

    const t = I18N[currentUiLang] || I18N.ko;
    const conf = modeConfigs[currentLanguage];
    const meta = conf.modes[currentMode] || { name: "퀴즈", icon: "🎯" };
    quizModeTag.textContent = `${meta.icon} ${meta.name}`;

    const dInfo = getDiffInfo(q.difficulty || currentDifficulty, currentUiLang);
    if (quizDiffTag) {
      quizDiffTag.textContent = dInfo.label;
      quizDiffTag.className = `diff-status-tag ${dInfo.cls}`;
    }

    // 복습 문제 여부 배지 표시
    if (questionSrsBadge) {
      if (q.isReview) {
        questionSrsBadge.classList.remove("hidden");
        questionSrsBadge.textContent = t.srsReviewBadge;
      } else {
        questionSrsBadge.classList.add("hidden");
      }
    }

    progressText.textContent = t.progressText(currentIndex + 1, questions.length);
    currentScoreElem.textContent = score;

    const progressPct = ((currentIndex + 1) / questions.length) * 100;
    progressBarFill.style.width = `${progressPct}%`;

    questionCategory.textContent = q.category;

    // 듣기 모드 vs 딕테이션 모드 vs 독해 모드 vs OX 모드 vs 일반 모드 UI 분기
    if (standardQuestionBody) {
      standardQuestionBody.classList.toggle("ox-question-body", q.type === "ox");
    }
    if (optionsList) {
      optionsList.classList.toggle("ox-grid", q.type === "ox");
    }

    if (q.type === "listening") {
      listeningPlayerBox.classList.remove("hidden");
      standardQuestionBody.classList.add("hidden");
      if (dictationBox) dictationBox.classList.add("hidden");
      if (readingBox) readingBox.classList.add("hidden");
      optionsList.classList.remove("hidden");
      ttsBtn.style.display = "none";
      prepareListening(q);
    } else if (q.type === "dictation") {
      listeningPlayerBox.classList.add("hidden");
      standardQuestionBody.classList.add("hidden");
      if (readingBox) readingBox.classList.add("hidden");
      if (dictationBox) dictationBox.classList.remove("hidden");
      optionsList.classList.add("hidden");
      ttsBtn.style.display = "inline-flex";
      prepareDictation(q);
    } else if (q.type === "reading") {
      listeningPlayerBox.classList.add("hidden");
      standardQuestionBody.classList.add("hidden");
      if (dictationBox) dictationBox.classList.add("hidden");
      if (readingBox) readingBox.classList.remove("hidden");
      optionsList.classList.remove("hidden");
      ttsBtn.style.display = "inline-flex";
      prepareReading(q);
    } else {
      listeningPlayerBox.classList.add("hidden");
      if (dictationBox) dictationBox.classList.add("hidden");
      if (readingBox) readingBox.classList.add("hidden");
      standardQuestionBody.classList.remove("hidden");
      optionsList.classList.remove("hidden");
      // 문제 풀이 전 발음이 정답을 노출하는 경우(역방향 어휘, 문법, OX 함정 문장)에는 정답 선택 전까지 발음 버튼 숨김
      ttsBtn.style.display = currentSpeechText ? "inline-flex" : "none";

      mainChinese.textContent = q.chinese;
      mainPinyin.textContent = q.pinyin || "";
      subPrompt.textContent = getLocalizedPrompt(q, currentUiLang);
    }

    explanationBox.classList.add("hidden");
    listeningTranscriptCard.classList.add("hidden");
    standardExampleCard.classList.remove("hidden");

    if (q.type !== "dictation") {
      // 4지선다 보기 무작위 셔플 보장 (단, OX 퀴즈는 _shuffled: true 로 항상 O 좌측 / X 우측 고정)
      if (!q._shuffled) {
        q.options = shuffle([...q.options]);
        q._shuffled = true;
      }

      optionsList.innerHTML = "";
      q.options.forEach((optText, idx) => {
        const btn = document.createElement("button");
        if (q.type === "ox") {
          const isO = String(optText).trim().toUpperCase() === "O";
          const subLabel = isO ? (t.oxTrueSub || "맞음 (True)") : (t.oxFalseSub || "틀림 (False)");
          btn.className = `option-btn ox-option-btn ${isO ? "ox-btn-o" : "ox-btn-x"}`;
          btn.innerHTML = `<span class="ox-symbol">${isO ? "⭕" : "❌"}</span><span class="opt-text">${escapeHtml(optText)}</span><span class="ox-sublabel">${escapeHtml(subLabel)}</span>`;
        } else {
          btn.className = "option-btn";
          btn.innerHTML = `
            <span class="opt-idx">${idx + 1}</span>
            <span class="opt-text">${escapeHtml(optText)}</span>
          `;
        }
        btn.addEventListener("click", () => handleSelectOption(btn, optText, q));
        optionsList.appendChild(btn);
      });
    } else {
      optionsList.innerHTML = "";
    }

    if (autoTTS) {
      autoTtsTimer = setTimeout(() => {
        if (answered) return;
        if (q.type === "listening") {
          playListeningFromCurrent();
        } else if (q.type === "dictation") {
          const qDiff = q.difficulty || currentDifficulty || "하";
          const rateFactor = qDiff === "하" ? 0.9 : (qDiff === "중" ? 0.95 : 1.0);
          playAudio(currentSpeechText, dictationListenBtn, Math.max(0.7, ttsSpeed * rateFactor));
        } else if (q.type === "reading") {
          if (q.questionText) {
            playAudio(q.questionText, ttsBtn);
          }
        } else if (currentSpeechText) {
          playAudio(currentSpeechText, ttsBtn);
        }
      }, 300);
    }
  }

  // ==========================================
  // 7-B. 말하기 딕테이션 (SpeechRecognition & LCS 정밀 비교 엔진)
  // ==========================================
  function getDictationPassThreshold(diff) {
    if (diff === "하") return 70;
    if (diff === "중") return 75;
    return 80;
  }

  function buildDictationGuideText(q) {
    const qDiff = q.difficulty || currentDifficulty || "하";
    const threshold = getDictationPassThreshold(qDiff);
    const rawSentence = q.chinese || "";

    if (currentLanguage === "hsk" || currentLanguage === "jlpt") {
      const cleanChars = Array.from(rawSentence.replace(/[，。！？、；：“”‘’「」『』（）().,!?;:"'\s]+/g, ""));
      const len = cleanChars.length;
      const rawKeyPoint = (q.rawItem && q.rawItem.keyPoint) ? q.rawItem.keyPoint : "";
      const tagMatch = rawKeyPoint.match(/^\[[^\]]+\]/);
      const examTag = tagMatch ? tagMatch[0] : (currentLanguage === "jlpt" ? `[JLPT ${currentJlptLevel}]` : "[HSK 5급 기출]");
      if (qDiff === "하") {
        const revealCount = Math.min(2, Math.max(1, Math.floor(len / 3)));
        const prefix = cleanChars.slice(0, revealCount).join("");
        const blanks = cleanChars.slice(revealCount).map(() => "◯").join(" ");
        return `🌱 ${examTag} (${len}글자 · 첫 글자 힌트): ${prefix} ${blanks}  |  통과 기준: ${threshold}%↑`;
      } else if (qDiff === "중") {
        const keyHint = rawKeyPoint || (q.pinyin || "");
        return `🌿 중급 (${len}글자) · ${keyHint}  |  통과 기준: ${threshold}%↑`;
      } else {
        return `🌳 ${examTag} (${len}글자) · 원어민 음성에 집중해 한 호흡으로 말해보세요! (막히면 👁️ 힌트 보기)  |  통과 기준: ${threshold}%↑`;
      }
    } else {
      const words = rawSentence.trim().split(/\s+/).filter(Boolean);
      const len = words.length;
      const rawKeyPoint = (q.rawItem && q.rawItem.keyPoint) ? q.rawItem.keyPoint : "";
      const tagMatch = rawKeyPoint.match(/^\[[^\]]+\]/);
      const bandTag = tagMatch ? tagMatch[0] : (qDiff === "하" ? "[Band 5.0]" : qDiff === "중" ? "[Band 5.5~6.5]" : "[Band 6.5~8.0]");
      if (qDiff === "하") {
        const revealCount = Math.min(2, Math.max(1, Math.floor(len / 3)));
        const prefix = words.slice(0, revealCount).map(w => w.replace(/[.,!?]+$/g, "")).join(" ");
        const blanks = words.slice(revealCount).map(() => "____").join(" ");
        return `🌱 ${bandTag} (${len}단어 · 첫 단어 힌트): ${prefix} ${blanks}  |  통과 기준: ${threshold}%↑`;
      } else if (qDiff === "중") {
        const keyHint = rawKeyPoint || ((q.rawItem && q.rawItem.phonetics) ? q.rawItem.phonetics : (q.pinyin || ""));
        return `🌿 ${ keyHint } (${len}단어)  |  통과 기준: ${threshold}%↑`;
      } else {
        const keyHint = rawKeyPoint || bandTag;
        return `🌳 ${keyHint} (${len}단어) · 원어민 억양에 집중해 한 호흡으로 말해보세요! (막히면 👁️ 힌트 보기)  |  통과 기준: ${threshold}%↑`;
      }
    }
  }

  function prepareDictation(q) {
    stopDictationRecording(false);
    dictationFinalTranscript = "";
    const activeDiff = q.difficulty || currentDifficulty || "하";

    if (dictationDiffChips && dictationDiffChips.length > 0) {
      dictationDiffChips.forEach(chip => {
        const chipDiff = chip.getAttribute("data-dict-diff");
        chip.classList.toggle("active", chipDiff === activeDiff);
        if (currentLanguage === "ielts") {
          if (chipDiff === "하") chip.textContent = "🌱 하 (Band 5.0 · 6~7단어)";
          else if (chipDiff === "중") chip.textContent = "🌿 중 (Band 5.5~6.5 · 7~9단어)";
          else if (chipDiff === "상") chip.textContent = "🌳 상 (Band 6.5~8.0 · 9~11단어)";
        } else {
          if (chipDiff === "하") chip.textContent = "🌱 하 (기초 · 짧은 문장)";
          else if (chipDiff === "중") chip.textContent = "🌿 중 (보통 · 핵심 표현)";
          else if (chipDiff === "상") chip.textContent = "🌳 상 (실전 · 긴 문장)";
        }
      });
    }

    if (dictationInput) {
      dictationInput.value = "";
      dictationInput.placeholder = (currentLanguage === "hsk")
        ? "🎤 마이크로 중국어 문장을 말하면 여기에 자동 입력됩니다 (직접 타이핑도 가능)"
        : (currentLanguage === "jlpt"
          ? "🎤 마이크로 일본어 문장을 말하면 여기에 자동 입력됩니다 (직접 타이핑도 가능)"
          : "🎤 Speak the English sentence into your mic or type it here");
    }
    if (dictationMeaningLine) {
      dictationMeaningLine.textContent = `🇰🇷 의미: ${q.translation || "-"}`;
    }
    if (dictationGuideLine) {
      dictationGuideLine.textContent = buildDictationGuideText(q);
    }
    if (dictationHintSentence) {
      dictationHintSentence.textContent = q.chinese || "";
    }
    if (dictationHintSub) {
      dictationHintSub.textContent = q.pinyin || "";
    }
    if (dictationHintBox) {
      dictationHintBox.classList.add("hidden");
    }
    if (dictationHintLabel) {
      dictationHintLabel.textContent = (currentLanguage === "hsk" || currentLanguage === "jlpt")
        ? "원문/발음 힌트 보기"
        : "영문 스크립트 힌트 보기";
    }
    if (dictationDiffCard) {
      dictationDiffCard.classList.add("hidden");
    }
    updateDictationMicUI(false);
  }

  function updateDictationMicUI(recording, customStatus) {
    if (!dictationMicBtn || !dictationMicStatus) return;
    if (recording) {
      dictationMicBtn.classList.add("recording");
      if (dictationMicIcon) dictationMicIcon.textContent = "⏹️";
      if (dictationMicLabel) dictationMicLabel.textContent = "말하기 완료 (누르면 즉시 채점)";
      dictationMicStatus.classList.add("recording");
      dictationMicStatus.textContent = customStatus || (
        currentLanguage === "hsk"
          ? "🔴 듣고 있습니다... 중국어 문장을 또박또박 말해보세요!"
          : (currentLanguage === "jlpt"
            ? "🔴 듣고 있습니다... 일본어 문장을 또박또박 말해보세요!"
            : "🔴 Listening... Speak the English sentence clearly!")
      );
    } else {
      dictationMicBtn.classList.remove("recording");
      if (dictationMicIcon) dictationMicIcon.textContent = "🎤";
      if (dictationMicLabel) dictationMicLabel.textContent = "마이크 누르고 따라 말하기";
      dictationMicStatus.classList.remove("recording");
      dictationMicStatus.textContent = customStatus || "원어민 음성을 들은 뒤 마이크 버튼을 누르고 똑같이 말해보세요 (직접 입력도 가능)";
    }
  }

  function startDictationRecording() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      updateDictationMicUI(false, "⚠️ 현재 브라우저에서 음성 인식을 지원하지 않습니다. 아래 입력창에 직접 입력하거나 키보드 받아쓰기(Fn+Fn)를 사용해 주세요.");
      if (dictationInput) dictationInput.focus();
      return;
    }

    // TTS가 재생 중이면 중단하여 스피커 소리가 마이크로 들어가는 현상 방지
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    clearTimeout(autoTtsTimer);

    try {
      if (speechRecognition) {
        speechRecognition.onend = null;
        speechRecognition.abort();
      }
    } catch (e) {}

    speechRecognition = new SpeechRec();
    speechRecognition.lang = (currentLanguage === "hsk")
      ? "zh-CN"
      : (currentLanguage === "jlpt" ? "ja-JP" : "en-US");
    speechRecognition.interimResults = true;
    speechRecognition.continuous = true;
    speechRecognition.maxAlternatives = 1;

    dictationFinalTranscript = dictationInput ? dictationInput.value.trim() : "";
    if (dictationFinalTranscript && answered) {
      // 이미 채점된 상태에서 다시 말하기를 누른 경우 새로 시작
      dictationFinalTranscript = "";
      if (dictationInput) dictationInput.value = "";
    }

    isRecordingDictation = true;
    updateDictationMicUI(true);

    speechRecognition.onresult = (event) => {
      let interimTranscript = "";
      let finalChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalChunk += transcript;
        } else {
          interimTranscript += transcript;
        }
      }
      if (finalChunk) {
        const sep = (currentLanguage === "ielts" && dictationFinalTranscript) ? " " : "";
        dictationFinalTranscript += sep + finalChunk.trim();
      }
      if (dictationInput) {
        const sep = (currentLanguage === "ielts" && dictationFinalTranscript && interimTranscript) ? " " : "";
        dictationInput.value = (dictationFinalTranscript + sep + interimTranscript).trim();
      }
    };

    speechRecognition.onerror = (event) => {
      if (event.error === "no-speech") {
        updateDictationMicUI(false, "⚠️ 음성이 감지되지 않았습니다. 마이크 가까이에서 다시 말해보세요.");
      } else if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        updateDictationMicUI(false, "⚠️ 마이크 권한이 거부되었습니다. 브라우저 주소창에서 마이크 권한을 허용하거나 직접 입력해 주세요.");
      } else if (event.error !== "aborted") {
        updateDictationMicUI(false, `⚠️ 음성 인식 알림 (${event.error}): 다시 시도하거나 텍스트로 입력해 주세요.`);
      }
      isRecordingDictation = false;
    };

    speechRecognition.onend = () => {
      const wasRecording = isRecordingDictation;
      isRecordingDictation = false;
      updateDictationMicUI(false);
      if (wasRecording && dictationInput && dictationInput.value.trim().length > 0) {
        evaluateDictation();
      }
    };

    try {
      speechRecognition.start();
    } catch (e) {
      isRecordingDictation = false;
      updateDictationMicUI(false, "⚠️ 마이크 시작 중 오류가 발생했습니다. 다시 눌러주세요.");
    }
  }

  function stopDictationRecording(shouldEvaluate = true) {
    if (!isRecordingDictation && !speechRecognition) return;
    isRecordingDictation = false;
    try {
      if (speechRecognition) {
        speechRecognition.onend = null;
        speechRecognition.stop();
      }
    } catch (e) {}
    updateDictationMicUI(false);
    if (shouldEvaluate && dictationInput && dictationInput.value.trim().length > 0) {
      evaluateDictation();
    }
  }

  function toggleDictationRecording() {
    if (isRecordingDictation) {
      stopDictationRecording(true);
    } else {
      startDictationRecording();
    }
  }

  // 중국어/일본어(글자 단위) 및 영어(단어 단위) LCS 정밀 비교 알고리즘
  function computeDictationDiff(targetStr, spokenStr, lang, difficulty) {
    const passThreshold = getDictationPassThreshold(difficulty || currentDifficulty || "하");

    if (lang === "hsk" || lang === "jlpt") {
      const cleanPunct = (s) => (s || "").replace(/[，。！？、；：“”‘’「」『』（）().,!?;:"'\s]+/g, "");
      const normTarget = cleanPunct(targetStr);
      let normSpoken = cleanPunct(spokenStr);

      // 숫자(2 -> 两/二 등) 스마트 정규화
      const numMap = [
        ["2", normTarget.includes("两") ? "两" : "二"],
        ["1", "一"], ["3", "三"], ["4", "四"], ["5", "五"],
        ["6", "六"], ["7", "七"], ["8", "八"], ["9", "九"], ["10", "十"]
      ];
      numMap.forEach(([digit, hanzi]) => {
        if (normTarget.includes(hanzi) && normSpoken.includes(digit)) {
          normSpoken = normSpoken.split(digit).join(hanzi);
        }
      });

      // 음성 인식기(STT) 동음이의어 정규화 (발음이 100% 동일한 글자는 정답으로 인정)
      const normalizeZhHomophone = (ch) => {
        if (ch === "她" || ch === "它") return "他";
        if (ch === "地" || ch === "得") return "的";
        if (ch === "作") return "做";
        return ch;
      };

      const tTokens = Array.from(normTarget);
      const sTokens = Array.from(normSpoken);
      const tCompare = tTokens.map(normalizeZhHomophone);
      const sCompare = sTokens.map(normalizeZhHomophone);
      return buildLcsAlignment(tTokens, tCompare, sTokens, sCompare, "hsk", passThreshold);
    } else {
      // 영어 단어 단위 토크나이징 (축약형, 하이픈, 숫자, 영/미 철자 정규화)
      const expandContractions = (s) => (s || "")
        .replace(/’/g, "'")
        .replace(/\bdon't\b/gi, "do not")
        .replace(/\bdoesn't\b/gi, "does not")
        .replace(/\bdidn't\b/gi, "did not")
        .replace(/\bwon't\b/gi, "will not")
        .replace(/\bcan't\b/gi, "cannot")
        .replace(/\bit's\b/gi, "it is")
        .replace(/\bi'm\b/gi, "i am")
        .replace(/\bthey're\b/gi, "they are")
        .replace(/\bwe're\b/gi, "we are")
        .replace(/\byou're\b/gi, "you are");

      const normalizeEnWord = (w) => {
        const map = {
          "1": "one", "2": "two", "3": "three", "4": "four", "5": "five",
          "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten",
          "travelling": "traveling",
          "practise": "practice",
          "programme": "program",
          "organisation": "organization",
          "colour": "color",
          "favourite": "favorite",
          "transport": "transportation",
          "transportation": "transportation"
        };
        return map[w] || w;
      };

      const tokenizeEn = (raw) => {
        const expanded = expandContractions(raw).replace(/-/g, " ");
        const rawWords = expanded.trim().split(/\s+/).filter(Boolean);
        const display = [];
        const compare = [];
        rawWords.forEach(w => {
          const clean = w.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, "").toLowerCase();
          if (clean) {
            display.push(w.replace(/[.,!?;:"“”()]+$/g, ""));
            compare.push(normalizeEnWord(clean));
          }
        });
        return { display, compare };
      };

      const tObj = tokenizeEn(targetStr);
      const sObj = tokenizeEn(spokenStr);
      return buildLcsAlignment(tObj.display, tObj.compare, sObj.display, sObj.compare, "ielts", passThreshold);
    }
  }

  function buildLcsAlignment(tDisplay, tCompare, sDisplay, sCompare, lang, passThreshold = 75) {
    const n = tCompare.length;
    const m = sCompare.length;
    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));

    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        if (tCompare[i - 1] === sCompare[j - 1]) {
          dp[i][j] = dp[i - 1][j - 1] + 1;
        } else {
          dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
        }
      }
    }

    // 역추적(Backtrack)하여 정렬 연산 추출
    const ops = [];
    let i = n;
    let j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && tCompare[i - 1] === sCompare[j - 1]) {
        ops.push({ op: "match", tTok: tDisplay[i - 1], sTok: sDisplay[j - 1] });
        i--;
        j--;
      } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
        ops.push({ op: "extra", sTok: sDisplay[j - 1] });
        j--;
      } else {
        ops.push({ op: "missing", tTok: tDisplay[i - 1] });
        i--;
      }
    }
    ops.reverse();

    const matchedCount = ops.filter(o => o.op === "match").length;
    const denom = Math.max(n, m, 1);
    const accuracy = Math.round((matchedCount / denom) * 100);

    // 1. 정답 원문 기준 HTML
    const targetHtml = ops
      .filter(o => o.op === "match" || o.op === "missing")
      .map(o => o.op === "match"
        ? `<span class="diff-token match">${escapeHtml(o.tTok)}</span>`
        : `<span class="diff-token missing" title="누락되거나 다르게 발음됨">${escapeHtml(o.tTok)}</span>`)
      .join("");

    // 2. 내 발음 기준 HTML
    const spokenHtml = ops
      .filter(o => o.op === "match" || o.op === "extra")
      .map(o => o.op === "match"
        ? `<span class="diff-token match">${escapeHtml(o.sTok)}</span>`
        : `<span class="diff-token wrong" title="원문과 다른 발음">${escapeHtml(o.sTok)}</span>`)
      .join("");

    // 3. 연속된 불일치 구간을 묶어 무엇이 어떻게 틀렸는지 상세 진단 생성
    const issues = [];
    const joinSep = (lang === "hsk") ? "" : " ";
    let curMissing = [];
    let curExtra = [];

    function flushChunk() {
      if (curMissing.length > 0 && curExtra.length > 0) {
        issues.push(
          `<div class="diff-issue-item">❌ <b>틀린 부분(발음 오차)</b>: 원문 <b style="color:#2b8a3e;">[ ${escapeHtml(curMissing.join(joinSep))} ]</b> ➔ 내 발음 <b style="color:#e03131;">[ ${escapeHtml(curExtra.join(joinSep))} ]</b></div>`
        );
      } else if (curMissing.length > 0) {
        issues.push(
          `<div class="diff-issue-item">⚠️ <b>빠진 표현(누락)</b>: <b style="color:#e03131;">[ ${escapeHtml(curMissing.join(joinSep))} ]</b> 부분이 인식되지 않았습니다.</div>`
        );
      } else if (curExtra.length > 0) {
        issues.push(
          `<div class="diff-issue-item">➕ <b>불필요하게 추가된 표현</b>: <b style="color:#c2255c;">[ ${escapeHtml(curExtra.join(joinSep))} ]</b></div>`
        );
      }
      curMissing = [];
      curExtra = [];
    }

    ops.forEach(o => {
      if (o.op === "match") {
        flushChunk();
      } else if (o.op === "missing") {
        curMissing.push(o.tTok);
      } else if (o.op === "extra") {
        curExtra.push(o.sTok);
      }
    });
    flushChunk();

    const summaryHtml = issues.length === 0
      ? `<div class="diff-issue-item" style="color:#2b8a3e;">🎉 <b>완벽합니다!</b> 원어민 문장과 모든 ${lang === "hsk" ? "한자" : "단어"}가 100% 일치합니다!</div>`
      : issues.join("");

    return {
      accuracy,
      passThreshold,
      isPass: accuracy >= passThreshold,
      targetHtml,
      spokenHtml: spokenHtml || `<span style="color:#868e96;">(인식된 문장이 없습니다)</span>`,
      summaryHtml
    };
  }

  function evaluateDictation() {
    const q = questions[currentIndex];
    if (!q || q.type !== "dictation") return;

    const spokenText = dictationInput ? dictationInput.value.trim() : "";
    if (!spokenText) {
      updateDictationMicUI(false, "⚠️ 먼저 마이크로 문장을 말하거나 입력창에 문장을 입력해 주세요!");
      if (dictationInput) dictationInput.focus();
      return;
    }

    stopDictationRecording(false);

    const qDiff = q.difficulty || currentDifficulty || "하";
    const diffRes = computeDictationDiff(q.chinese, spokenText, currentLanguage, qDiff);

    // 원문/병음 힌트 박스를 함께 열어 원문과 병음을 바로 확인할 수 있게 함
    if (dictationHintBox) {
      dictationHintBox.classList.remove("hidden");
    }

    // 정밀 비교 카드 업데이트 및 표시
    if (dictationDiffCard) {
      dictationDiffCard.classList.remove("hidden");
    }
    if (dictationAccuracyBadge) {
      dictationAccuracyBadge.textContent = diffRes.accuracy === 100
        ? `정확도 100% 🎯 완벽 일치!`
        : (diffRes.isPass
          ? `정확도 ${diffRes.accuracy}% ✅ 통과 (기준 ${diffRes.passThreshold}%↑)`
          : `정확도 ${diffRes.accuracy}% ❌ 재도전 필요 (기준 ${diffRes.passThreshold}%↑)`);
      dictationAccuracyBadge.className = `dictation-accuracy-badge ${diffRes.isPass ? "pass" : "fail"}`;
    }
    if (dictationDiffTarget) {
      dictationDiffTarget.innerHTML = diffRes.targetHtml;
    }
    if (dictationDiffSpoken) {
      dictationDiffSpoken.innerHTML = diffRes.spokenHtml;
    }
    if (dictationDiffSummary) {
      dictationDiffSummary.innerHTML = diffRes.summaryHtml;
    }

    // 첫 채점 시에만 점수 및 SRS 마스터/복습 상태 반영 (이후 재녹음 연습 시에는 비교표만 실시간 갱신)
    if (!answered) {
      answered = true;
      stopQuestionTimer(false);
      updateItemMastery(currentLanguage, q.rawItem, diffRes.isPass);

      if (diffRes.isPass) {
        playCorrectSound();
        score++;
        currentScoreElem.textContent = score;
        feedbackBanner.textContent = diffRes.accuracy === 100
          ? "🎉 완벽한 발음입니다! 원어민 문장과 100% 일치합니다!"
          : `✅ 정답(통과)입니다! (발음 정확도 ${diffRes.accuracy}% — 위 비교표에서 미세한 차이를 확인해 보세요)`;
        feedbackBanner.className = "feedback-banner correct";
      } else {
        playWrongSound();
        feedbackBanner.textContent = `❌ 아쉽습니다! (발음 정확도 ${diffRes.accuracy}%) 위 정밀 비교표에서 틀리거나 빠진 부분을 확인하고 다시 말해보세요!`;
        feedbackBanner.className = "feedback-banner wrong";
      }

      expCollocVal.textContent = q.collocation || "-";
      expDetailVal.textContent = q.detail || "-";
      listeningTranscriptCard.classList.add("hidden");
      standardExampleCard.classList.remove("hidden");
      expExampleCn.textContent = q.exampleCn || q.chinese;
      expExampleKr.textContent = q.exampleKr || q.translation;
      currentExampleSpeechText = q.exampleCn || q.chinese;
      explanationBox.classList.remove("hidden");
    } else {
      // 이미 채점한 뒤 다시 말하기 연습을 한 경우 피드백 배너도 최신 정확도로 업데이트
      if (diffRes.isPass) {
        playCorrectSound();
        feedbackBanner.textContent = diffRes.accuracy === 100
          ? "🎉 재도전 성공! 원어민 문장과 100% 완벽히 일치합니다!"
          : `✅ 재도전 통과! (발음 정확도 ${diffRes.accuracy}%)`;
        feedbackBanner.className = "feedback-banner correct";
      } else {
        playWrongSound();
        feedbackBanner.textContent = `❌ 발음 정확도 ${diffRes.accuracy}% — 빨간색으로 표시된 부분을 의식하며 다시 한번 말해보세요!`;
        feedbackBanner.className = "feedback-banner wrong";
      }
    }
  }

  // ==========================================
  // 7-C. 장문 독해 (Reading Comprehension) UI & Key-Sentence 하이라이트
  // ==========================================
  function prepareReading(q) {
    const activeDiff = q.difficulty || currentDifficulty || "중";

    // 1. 난이도 즉시 전환 칩 UI 동기화
    if (readingDiffChips && readingDiffChips.length > 0) {
      readingDiffChips.forEach(chip => {
        const chipDiff = chip.getAttribute("data-read-diff");
        chip.classList.toggle("active", chipDiff === activeDiff);
        if (currentLanguage === "ielts") {
          if (chipDiff === "하") chip.textContent = "🟢 하 (5~10줄 · Band 5.0~5.5)";
          else if (chipDiff === "중") chip.textContent = "🟡 중 (10~20줄 · Band 6.0~6.5)";
          else if (chipDiff === "상") chip.textContent = "🔴 상 (20~30줄 · Band 7.0~8.0)";
        } else {
          if (chipDiff === "하") chip.textContent = "🟢 하 (5~10줄 · 기초 단문)";
          else if (chipDiff === "중") chip.textContent = "🟡 중 (10~20줄 · 실전 중문)";
          else if (chipDiff === "상") chip.textContent = "🔴 상 (20~30줄 · 심화 장문)";
        }
      });
    }

    // 2. 메타데이터 (제목 & 줄 수 배지)
    if (readingTitleText) {
      readingTitleText.textContent = `📄 ${q.title || "Reading Passage"}`;
    }
    const lines = (q.passage || "").split("\n");
    const actualLineCount = lines.length;
    if (readingLineBadge) {
      const diffDesc = activeDiff === "하" ? "5~10줄" : (activeDiff === "중" ? "10~20줄" : "20~30줄");
      readingLineBadge.textContent = `총 ${actualLineCount}줄 (${activeDiff} · ${diffDesc} 기준)`;
    }

    // 3. 줄 번호 버튼 라벨 상태 동기화
    if (readingLineNumLabel) {
      readingLineNumLabel.textContent = showLineNumbers ? "줄번호 켜짐" : "줄번호 꺼짐";
    }
    if (document.body) {
      document.body.classList.toggle("hide-line-numbers", !showLineNumbers);
    }

    // 4. 본문 줄 단위 렌더링
    if (readingPassageBody) {
      readingPassageBody.innerHTML = "";
      lines.forEach((lineText, idx) => {
        const lineDiv = document.createElement("div");
        lineDiv.className = "reading-line";
        lineDiv.setAttribute("data-line-idx", idx);
        lineDiv.innerHTML = `
          <span class="reading-line-num">${String(idx + 1).padStart(2, "0")}</span>
          <span class="reading-line-text">${escapeHtml(lineText)}</span>
        `;
        readingPassageBody.appendChild(lineDiv);
      });
      readingPassageBody.scrollTop = 0;
    }

    // 5. 질문 및 안내 프롬프트
    if (readingQuestionPrompt) {
      const t = I18N[currentUiLang] || I18N.ko;
      readingQuestionPrompt.textContent = (t.prompts && t.prompts[q.promptKey])
        ? t.prompts[q.promptKey]
        : (q.prompt || "지문을 주의 깊게 읽고 가장 알맞은 보기를 고르세요.");
    }
    if (readingQuestionText) {
      readingQuestionText.textContent = `❓ 질문: ${q.questionText || q.chinese}`;
    }
  }

  function isMaleSpeaker(speaker) {
    if (!speaker) return false;
    const maleKeywords = ["男", "Man", "David", "Tom", "Professor", "Tutor", "Lecturer", "Historian", "Officer", "Agent", "专家", "教授", "学者", "总监", "研究员"];
    return maleKeywords.some(kw => speaker.includes(kw));
  }

  function handleSelectOption(selectedBtn, chosenAnswer, q) {
    if (answered) return;
    answered = true;
    stopQuestionTimer(false);
    clearTimeout(autoTtsTimer);

    if (q.type === "listening") {
      stopListeningAudio();
    } else {
      // 정답 선택 후에는 완성된 문장/단어 발음 및 병음 정보 활성화
      if (q.postAnswerSpeechText) {
        currentSpeechText = q.postAnswerSpeechText;
        ttsBtn.style.display = "inline-flex";
      }
      if (q.postAnswerPinyin && mainPinyin) {
        mainPinyin.textContent = q.postAnswerPinyin;
      }
    }

    const isCorrect = (chosenAnswer === q.answer);

    // 핵심: 맞춘 문제는 마스터(다음 시도 제외), 틀린 문제는 복습(다음 시도에 또 나옴)
    updateItemMastery(currentLanguage, q.rawItem, isCorrect);

    const t = I18N[currentUiLang] || I18N.ko;
    if (isCorrect) {
      playCorrectSound();
      score++;
      currentScoreElem.textContent = score;
      selectedBtn.classList.add("correct");
      feedbackBanner.textContent = (currentLanguage === "hsk")
        ? t.feedbackCorrectHsk
        : (currentLanguage === "jlpt" ? (t.feedbackCorrectJlpt || t.feedbackCorrectHsk) : t.feedbackCorrectIelts);
      feedbackBanner.className = "feedback-banner correct";
    } else {
      playWrongSound();
      selectedBtn.classList.add("wrong");
      feedbackBanner.textContent = (currentLanguage === "hsk")
        ? t.feedbackWrongHsk(q.answer)
        : (currentLanguage === "jlpt" ? (t.feedbackWrongJlpt ? t.feedbackWrongJlpt(q.answer) : t.feedbackWrongHsk(q.answer)) : t.feedbackWrongIelts(q.answer));
      feedbackBanner.className = "feedback-banner wrong";

      const allBtns = optionsList.querySelectorAll(".option-btn");
      allBtns.forEach(btn => {
        if (btn.querySelector(".opt-text").textContent.trim() === q.answer.trim()) {
          btn.classList.add("correct");
        }
      });
    }

    optionsList.querySelectorAll(".option-btn").forEach(btn => {
      btn.disabled = true;
    });

    expCollocVal.textContent = q.collocation || "-";
    expDetailVal.textContent = q.detail || "-";

    // 독해 모드일 때 본문 핵심 단서(keySentence) 하이라이트 처리
    if (q.type === "reading") {
      const keySent = (q.keySentence || "").trim();
      if (keySent && readingPassageBody) {
        const lineElements = readingPassageBody.querySelectorAll(".reading-line");
        let firstMatchElem = null;

        // Split keySent by punctuation/clauses so sentences spanning line breaks highlight seamlessly
        const keyClauses = keySent
          .split(/([，,。；;:.!?\n]+)/)
          .map(s => s.trim())
          .filter(s => s.length >= 4);

        lineElements.forEach(lineElem => {
          const textSpan = lineElem.querySelector(".reading-line-text");
          if (!textSpan) return;
          let origText = textSpan.textContent;
          let lineMatched = false;

          if (origText.includes(keySent)) {
            lineMatched = true;
            textSpan.innerHTML = origText.split(keySent).map(escapeHtml).join(`<mark class="reading-key-highlight">${escapeHtml(keySent)}</mark>`);
          } else {
            for (const clause of keyClauses) {
              if (clause.length >= 4 && origText.includes(clause)) {
                lineMatched = true;
                origText = origText.split(clause).map(escapeHtml).join(`<mark class="reading-key-highlight">${escapeHtml(clause)}</mark>`);
                textSpan.innerHTML = origText;
              }
            }
          }

          if (lineMatched) {
            lineElem.classList.add("highlighted");
            if (!firstMatchElem) firstMatchElem = lineElem;
          }
        });

        if (firstMatchElem) {
          firstMatchElem.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
    }

    if (q.type === "listening" && q.dialogue) {
      listeningTranscriptCard.classList.remove("hidden");
      standardExampleCard.classList.add("hidden");

      transcriptDialogueList.innerHTML = q.dialogue.map(d => `
        <div class="dialogue-line">
          <span class="speaker-tag ${isMaleSpeaker(d.speaker) ? 'man' : 'woman'}">${escapeHtml(d.speaker)}</span>
          <span class="dialogue-text">${escapeHtml(d.text)}</span>
        </div>
      `).join("");

      transcriptQuestionText.textContent = q.questionText || "";
      transcriptTranslation.textContent = q.translation || "";
    } else {
      listeningTranscriptCard.classList.add("hidden");
      standardExampleCard.classList.remove("hidden");

      if (q.type === "reading") {
        exampleCardTitle.textContent = (currentLanguage === "hsk" || currentLanguage === "jlpt")
          ? "📖 지문 핵심 단서 및 전문 한국어 번역"
          : "📖 Passage Key Clue & Full Translation";
      } else {
        exampleCardTitle.textContent = t.exampleCardTitle || "📝 실전 활용 상세 예문";
      }

      expExampleCn.textContent = q.exampleCn || "-";
      expExampleKr.textContent = q.exampleKr || "-";
      currentExampleSpeechText = q.exampleCn || "";
    }

    explanationBox.classList.remove("hidden");
  }

  function nextQuestion() {
    stopListeningAudio();
    if (currentIndex < questions.length - 1) {
      currentIndex++;
      renderCurrentQuestion();
    } else {
      showResults();
    }
  }

  function showResults() {
    stopListeningAudio();
    showView("result");
    finalScoreElem.textContent = score;
    finalTotalElem.textContent = questions.length;
    const pct = Math.round((score / questions.length) * 100);
    scorePercentageElem.textContent = `${pct}%`;
    const isPass = pct >= 60;

    const t = I18N[currentUiLang] || I18N.ko;
    const dInfo = getDiffInfo(currentDifficulty, currentUiLang);
    if (resultDiffBadge) {
      resultDiffBadge.textContent = `${t.resultDiffPrefix}${dInfo.label}`;
      resultDiffBadge.className = `result-diff-badge ${dInfo.cls}`;
    }

    if (isPass) {
      resultBadge.textContent = (currentLanguage === "hsk")
        ? t.resultPassHsk
        : (currentLanguage === "jlpt" ? (t.resultPassJlpt || t.resultPassHsk) : t.resultPassIelts);
      resultBadge.className = "result-badge pass";
      resultMessage.textContent = (currentLanguage === "hsk")
        ? t.resultPassMsgHsk
        : (currentLanguage === "jlpt" ? (t.resultPassMsgJlpt || t.resultPassMsgHsk) : t.resultPassMsgIelts);
    } else {
      resultBadge.textContent = t.resultFail;
      resultBadge.className = "result-badge fail";
      resultMessage.textContent = t.resultFailMsg;
    }

    saveQuizHistory({
      language: currentLanguage,
      mode: currentMode,
      difficulty: currentDifficulty,
      score: score,
      total: questions.length,
      percentage: pct,
      isPass: isPass
    });
  }

  // 8. 학습 기록(History) 모듈
  function getHistory() {
    try {
      const raw = localStorage.getItem(getStorageKey());
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveQuizHistory(record) {
    const history = getHistory();
    const now = new Date();
    const month = now.getMonth() + 1;
    const date = now.getDate();
    const hours = String(now.getHours()).padStart(2, "0");
    const mins = String(now.getMinutes()).padStart(2, "0");

    const conf = getSubjectConfig(record.language, currentUiLang);
    const meta = conf.modes[record.mode] || { name: "퀴즈", icon: "🎯" };

    const newEntry = {
      id: Date.now(),
      language: record.language || "hsk",
      modeKey: record.mode || "vocab",
      dateFormatted: `${month}월 ${date}일 ${hours}:${mins}`,
      modeName: meta.name,
      modeIcon: meta.icon,
      difficulty: record.difficulty || "중",
      score: record.score,
      total: record.total,
      percentage: record.percentage,
      isPass: record.isPass
    };

    history.unshift(newEntry);
    if (history.length > 100) history.pop();

    localStorage.setItem(getStorageKey(), JSON.stringify(history));
  }

  function renderHistoryModal() {
    const history = getHistory();
    const t = I18N[currentUiLang] || I18N.ko;

    if (historyModalTitle) {
      historyModalTitle.textContent = (currentLanguage === "hsk")
        ? t.historyTitleHsk
        : (currentLanguage === "jlpt" ? (t.historyTitleJlpt || "나의 JLPT 일본어 학습 기록") : t.historyTitleIelts);
    }

    const totalCount = history.length;
    statTotalCount.textContent = totalCount;

    if (totalCount > 0) {
      const avg = Math.round(history.reduce((acc, cur) => acc + cur.percentage, 0) / totalCount);
      const passCount = history.filter(h => h.isPass).length;
      statAvgScore.textContent = `${avg}%`;
      statPassCount.textContent = `${passCount}`;
    } else {
      statAvgScore.textContent = "0%";
      statPassCount.textContent = "0";
    }

    historyList.innerHTML = "";
    if (totalCount === 0) {
      historyList.innerHTML = `<div class="empty-history">${t.emptyHistory}</div>`;
      return;
    }

    history.forEach(item => {
      const diffVal = item.difficulty || "중";
      const dInfo = getDiffInfo(diffVal, currentUiLang);
      const langClass = item.language === "ielts" ? "ielts" : (item.language === "jlpt" ? "jlpt" : "hsk");
      const langLabel = item.language === "ielts" ? "🇬🇧 IELTS" : (item.language === "jlpt" ? "🇯🇵 JLPT" : "🇨🇳 HSK");
      const passText = item.isPass ? t.historyPassBadge : t.historyFailBadge;

      let displayModeName = item.modeName;
      if (item.modeKey) {
        const subConf = getSubjectConfig(item.language, currentUiLang);
        if (subConf.modes && subConf.modes[item.modeKey]) {
          displayModeName = subConf.modes[item.modeKey].name;
        }
      }

      const itemEl = document.createElement("div");
      itemEl.className = "history-item";
      itemEl.innerHTML = `
        <div class="history-item-left">
          <div class="history-mode-line">
            <span class="history-lang-badge ${langClass}">${langLabel}</span>
            <span class="history-mode-tag">${item.modeIcon} ${escapeHtml(displayModeName)}</span>
            <span class="history-diff-badge ${dInfo.cls}">${dInfo.chip}</span>
          </div>
          <div class="history-date">${escapeHtml(item.dateFormatted)}</div>
        </div>
        <div class="history-item-right">
          <div class="history-score">${item.score} / ${item.total} (${item.percentage}%)</div>
          <span class="history-status-badge ${item.isPass ? 'pass' : 'fail'}">
            ${passText}
          </span>
        </div>
      `;
      historyList.appendChild(itemEl);
    });
  }

  function openHistory() {
    renderHistoryModal();
    historyModal.classList.remove("hidden");
  }

  function closeHistory() {
    historyModal.classList.add("hidden");
  }

  function clearHistory() {
    localStorage.removeItem(getStorageKey());
    renderHistoryModal();
  }

  function escapeHtml(text) {
    return String(text ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // 9. 이벤트 바인딩
  langHskBtn.addEventListener("click", () => setLanguage("hsk"));
  langIeltsBtn.addEventListener("click", () => setLanguage("ielts"));
  if (langJlptBtn) {
    langJlptBtn.addEventListener("click", () => setLanguage("jlpt"));
  }

  if (hskLevelTabs && hskLevelTabs.length > 0) {
    hskLevelTabs.forEach(tab => {
      tab.addEventListener("click", () => {
        const selectedLv = tab.getAttribute("data-hsk-level");
        if (selectedLv) {
          setHskLevel(selectedLv);
        }
      });
    });
  }

  if (jlptLevelTabs && jlptLevelTabs.length > 0) {
    jlptLevelTabs.forEach(tab => {
      tab.addEventListener("click", () => {
        const selectedLv = tab.getAttribute("data-jlpt-level");
        if (selectedLv) {
          setJlptLevel(selectedLv);
        }
      });
    });
  }

  uiLangTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      const selected = tab.getAttribute("data-ui-lang");
      if (selected) {
        setUiLanguage(selected);
      }
    });
  });

  countBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      countBtns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const c = btn.getAttribute("data-count");
      questionCount = (c === "all") ? "all" : parseInt(c, 10);
    });
  });

  diffBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      diffBtns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      currentDifficulty = btn.getAttribute("data-diff") || "중";
    });
  });

  startBtn.addEventListener("click", startQuiz);

  resetProgressBtn.addEventListener("click", resetCurrentLangProgress);

  ttsBtn.addEventListener("click", () => {
    playAudio(currentSpeechText, ttsBtn);
  });

  listeningPlayPauseBtn.addEventListener("click", () => {
    if (isListeningPlaying && !isListeningPaused) {
      pauseListeningAudio();
    } else if (isListeningPaused) {
      resumeListeningAudio();
    } else {
      playListeningFromCurrent();
    }
  });

  listeningRestartBtn.addEventListener("click", () => {
    stopListeningAudio();
    currentSegmentIdx = 0;
    playListeningFromCurrent();
  });

  transcriptAudioBtn.addEventListener("click", () => {
    stopListeningAudio();
    currentSegmentIdx = 0;
    playListeningFromCurrent();
  });

  expAudioBtn.addEventListener("click", () => {
    playAudio(currentExampleSpeechText, expAudioBtn);
  });

  // 딕테이션(말하기) 난이도 즉시 전환 칩(하/중/상) 이벤트 바인딩
  if (dictationDiffChips && dictationDiffChips.length > 0) {
    dictationDiffChips.forEach(chip => {
      chip.addEventListener("click", () => {
        const selectedDiff = chip.getAttribute("data-dict-diff") || "하";
        currentDifficulty = selectedDiff;

        // 메인 설정 화면의 난이도 버튼 상태도 동기화
        diffBtns.forEach(b => {
          b.classList.toggle("active", b.getAttribute("data-diff") === selectedDiff);
        });

        // 현재 딕테이션 모드 진행 중이면 선택한 난이도로 즉시 문제 재구성
        if (currentMode === "dictation") {
          questions = buildQuestions(currentLanguage, "dictation", questionCount, currentDifficulty);
          currentIndex = 0;
          score = 0;
          renderCurrentQuestion();
        } else {
          // 종합 모의고사(mixed) 내 딕테이션 문항인 경우 현재 문항만 해당 난이도로 교체
          const replacement = buildQuestions(currentLanguage, "dictation", 1, currentDifficulty);
          if (replacement && replacement.length > 0) {
            questions[currentIndex] = replacement[0];
            renderCurrentQuestion();
          }
        }
      });
    });
  }

  // 딕테이션(말하기) 버튼 이벤트 바인딩
  if (dictationListenBtn) {
    dictationListenBtn.addEventListener("click", () => {
      const q = questions[currentIndex];
      const qDiff = (q && q.difficulty) || currentDifficulty || "하";
      const rateFactor = qDiff === "하" ? 0.9 : (qDiff === "중" ? 0.95 : 1.0);
      playAudio(currentSpeechText, dictationListenBtn, Math.max(0.7, ttsSpeed * rateFactor));
    });
  }

  if (dictationSlowBtn) {
    dictationSlowBtn.addEventListener("click", () => {
      playAudio(currentSpeechText, dictationSlowBtn, 0.72);
    });
  }

  if (dictationHintBtn) {
    dictationHintBtn.addEventListener("click", () => {
      if (!dictationHintBox) return;
      dictationHintBox.classList.toggle("hidden");
      const isHidden = dictationHintBox.classList.contains("hidden");
      if (dictationHintLabel) {
        dictationHintLabel.textContent = isHidden
          ? (currentLanguage === "hsk" ? "원문/병음 힌트 보기" : "영문 스크립트 힌트 보기")
          : "힌트 숨기기";
      }
    });
  }

  if (dictationMicBtn) {
    dictationMicBtn.addEventListener("click", toggleDictationRecording);
  }

  if (dictationClearBtn) {
    dictationClearBtn.addEventListener("click", () => {
      stopDictationRecording(false);
      dictationFinalTranscript = "";
      if (dictationInput) {
        dictationInput.value = "";
        dictationInput.focus();
      }
      updateDictationMicUI(false, "입력창이 초기화되었습니다. 마이크 버튼을 누르고 다시 말해보세요!");
    });
  }

  if (dictationSubmitBtn) {
    dictationSubmitBtn.addEventListener("click", () => {
      evaluateDictation();
    });
  }

  if (dictationInput) {
    dictationInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        evaluateDictation();
      }
    });
  }

  // 장문 독해(Reading) 난이도 즉시 전환 칩(하/중/상) 이벤트 바인딩
  if (readingDiffChips && readingDiffChips.length > 0) {
    readingDiffChips.forEach(chip => {
      chip.addEventListener("click", () => {
        const selectedDiff = chip.getAttribute("data-read-diff") || "중";
        currentDifficulty = selectedDiff;

        // 메인 설정 화면의 난이도 버튼 상태도 동기화
        diffBtns.forEach(b => {
          b.classList.toggle("active", b.getAttribute("data-diff") === selectedDiff);
        });

        if (currentMode === "reading") {
          questions = buildQuestions(currentLanguage, "reading", questionCount, currentDifficulty);
          currentIndex = 0;
          score = 0;
          renderCurrentQuestion();
        } else {
          // 종합 모의고사(mixed) 내 독해 문항인 경우 현재 문항만 해당 난이도로 교체
          const replacement = buildQuestions(currentLanguage, "reading", 1, currentDifficulty);
          if (replacement && replacement.length > 0) {
            questions[currentIndex] = replacement[0];
            renderCurrentQuestion();
          }
        }
      });
    });
  }

  // 독해 줄 번호 토글 버튼
  if (readingLineNumBtn) {
    readingLineNumBtn.addEventListener("click", () => {
      showLineNumbers = !showLineNumbers;
      if (document.body) {
        document.body.classList.toggle("hide-line-numbers", !showLineNumbers);
      }
      if (readingLineNumLabel) {
        readingLineNumLabel.textContent = showLineNumbers ? "줄번호 켜짐" : "줄번호 꺼짐";
      }
    });
  }

  // 독해 지문 전체 오디오 듣기 버튼
  if (readingTtsBtn) {
    readingTtsBtn.addEventListener("click", () => {
      const q = questions[currentIndex];
      if (q && q.passage) {
        playAudio(q.passage, readingTtsBtn);
      }
    });
  }

  autoTtsToggle.addEventListener("change", (e) => {
    autoTTS = e.target.checked;
    if (!autoTTS) {
      stopListeningAudio();
    }
  });

  ttsSpeedSelect.addEventListener("change", (e) => {
    ttsSpeed = parseFloat(e.target.value);
  });

  nextBtn.addEventListener("click", nextQuestion);

  quitBtn.addEventListener("click", () => {
    stopListeningAudio();
    showView("setup");
  });

  retryBtn.addEventListener("click", () => {
    stopListeningAudio();
    startQuiz();
  });

  homeBtn.addEventListener("click", () => {
    stopListeningAudio();
    showView("setup");
  });

  openHistoryBtn.addEventListener("click", openHistory);
  viewHistoryBtn.addEventListener("click", openHistory);
  closeHistoryBtn.addEventListener("click", closeHistory);
  clearHistoryBtn.addEventListener("click", clearHistory);
  historyModal.addEventListener("click", (e) => {
    if (e.target === historyModal) {
      closeHistory();
    }
  });

  // ==========================================
  // 8-B. 문제·해설 JSON 분리 업데이트 모달 및 API
  // ==========================================
  function setJsonModalStatus(msg, isError = false) {
    if (!jsonModalStatus) return;
    jsonModalStatus.textContent = msg || "";
    jsonModalStatus.classList.toggle("error", Boolean(isError));
  }

  function openJsonModal() {
    if (!jsonModal) return;
    setJsonModalStatus("");
    jsonModal.classList.remove("hidden");
  }

  function closeJsonModal() {
    if (!jsonModal) return;
    jsonModal.classList.add("hidden");
  }

  function detectItemMode(item) {
    if (!item || typeof item !== "object") return "vocab";
    if (Array.isArray(item.dialogue) || item.audioText || item.tip) return "listening";
    if (typeof item.answer === "string" && ["O", "X"].includes(item.answer.trim().toUpperCase()) && !Array.isArray(item.options)) return "ox";
    if (item.chengyu) return "chengyu";
    if (item.idiom) return "idioms";
    if (item.passage && item.question) return "reading";
    if (item.question && Array.isArray(item.options)) return "grammar";
    if (item.sentence && Array.isArray(item.options)) return "cloze";
    if (item.sentence && !Array.isArray(item.options)) return "dictation";
    return "vocab";
  }

  function applyCustomJsonPayload(rawPayload, targetLevelOpt = "auto", targetModeOpt = "auto") {
    const parsed = (typeof rawPayload === "string") ? JSON.parse(rawPayload) : rawPayload;
    if (!parsed || typeof parsed !== "object") {
      throw new Error("유효한 JSON 객체 또는 배열이 아닙니다.");
    }

    const saved = getSavedCustomJsonPatch();
    if (!saved.hskLevels) saved.hskLevels = {};
    if (!saved.ielts) saved.ielts = {};
    if (!saved.jlptLevels) saved.jlptLevels = {};

    const rawLv = (targetLevelOpt && targetLevelOpt !== "auto")
      ? String(targetLevelOpt)
      : String(parsed.level || (currentLanguage === "ielts" ? "ielts" : (currentLanguage === "jlpt" ? currentJlptLevel : currentHskLevel)));
    const resolvedLevel = (rawLv === "jlpt") ? currentJlptLevel : rawLv;
    const isJlptLv = /^N[1-5]$/i.test(resolvedLevel);

    let addedCount = 0;
    const countItemsInObj = (obj) => Object.values(obj || {}).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0);

    if (Array.isArray(parsed)) {
      const grouped = {};
      parsed.forEach((it) => {
        if (!it || typeof it !== "object") return;
        const m = (targetModeOpt && targetModeOpt !== "auto") ? targetModeOpt : detectItemMode(it);
        const normMode = ((resolvedLevel === "ielts" || isJlptLv) && m === "chengyu") ? "idioms" : m;
        if (!grouped[normMode]) grouped[normMode] = [];
        grouped[normMode].push(it);
        addedCount++;
      });
      if (resolvedLevel === "ielts") {
        saved.ielts = mergeDatasetObj(saved.ielts, grouped);
      } else if (isJlptLv) {
        const jLv = resolvedLevel.toUpperCase();
        saved.jlptLevels[jLv] = mergeDatasetObj(saved.jlptLevels[jLv] || {}, grouped);
      } else {
        saved.hskLevels[resolvedLevel] = mergeDatasetObj(saved.hskLevels[resolvedLevel] || {}, grouped);
      }
    } else if (parsed.hskLevels || parsed.ielts || parsed.jlptLevels) {
      if (parsed.hskLevels) {
        Object.keys(parsed.hskLevels).forEach((lv) => {
          saved.hskLevels[lv] = mergeDatasetObj(saved.hskLevels[lv] || {}, parsed.hskLevels[lv]);
          addedCount += countItemsInObj(parsed.hskLevels[lv]);
        });
      }
      if (parsed.ielts) {
        saved.ielts = mergeDatasetObj(saved.ielts, parsed.ielts);
        addedCount += countItemsInObj(parsed.ielts);
      }
      if (parsed.jlptLevels) {
        Object.keys(parsed.jlptLevels).forEach((lv) => {
          saved.jlptLevels[lv] = mergeDatasetObj(saved.jlptLevels[lv] || {}, parsed.jlptLevels[lv]);
          addedCount += countItemsInObj(parsed.jlptLevels[lv]);
        });
      }
    } else if (parsed.vocab || parsed.grammar || parsed.listening || parsed.chengyu || parsed.idioms || parsed.cloze || parsed.reading || parsed.dictation || parsed.ox) {
      if (resolvedLevel === "ielts") {
        saved.ielts = mergeDatasetObj(saved.ielts, parsed);
      } else if (isJlptLv) {
        const jLv = resolvedLevel.toUpperCase();
        saved.jlptLevels[jLv] = mergeDatasetObj(saved.jlptLevels[jLv] || {}, parsed);
      } else {
        saved.hskLevels[resolvedLevel] = mergeDatasetObj(saved.hskLevels[resolvedLevel] || {}, parsed);
      }
      addedCount += countItemsInObj(parsed);
    } else {
      // 단일 문항 객체인 경우
      const m = (targetModeOpt && targetModeOpt !== "auto") ? targetModeOpt : detectItemMode(parsed);
      const normMode = ((resolvedLevel === "ielts" || isJlptLv) && m === "chengyu") ? "idioms" : m;
      const singlePatch = { [normMode]: [parsed] };
      if (resolvedLevel === "ielts") {
        saved.ielts = mergeDatasetObj(saved.ielts, singlePatch);
      } else if (isJlptLv) {
        const jLv = resolvedLevel.toUpperCase();
        saved.jlptLevels[jLv] = mergeDatasetObj(saved.jlptLevels[jLv] || {}, singlePatch);
      } else {
        saved.hskLevels[resolvedLevel] = mergeDatasetObj(saved.hskLevels[resolvedLevel] || {}, singlePatch);
      }
      addedCount = 1;
    }

    localStorage.setItem(CUSTOM_JSON_STORAGE_KEY, JSON.stringify(saved));
    applySavedCustomJsonPatch();
    if (window.APP_DATA) {
      window.APP_DATA.hskLevels = hskLevelsData;
      window.APP_DATA.hsk = hskLevelsData["5"] || hskData;
      window.APP_DATA.ielts = ieltsData;
      window.APP_DATA.jlptLevels = jlptLevelsData;
      window.APP_DATA.jlpt = jlptLevelsData["N2"] || jlptData;
    }
    renderModeGrid();
    updateSrsDashboard();
    if (activeNavTab === "study") loadStudyItems();
    return { addedCount, resolvedLevel };
  }

  function clearCustomJsonPatches() {
    localStorage.removeItem(CUSTOM_JSON_STORAGE_KEY);
    return loadData(true);
  }

  function triggerJsonDownload(filename, dataObj) {
    if (typeof Blob === "undefined" || typeof URL === "undefined") return;
    const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  window.__HSK_JSON_LOADER__ = {
    reloadJsonFromServer: () => loadData(true),
    applyCustomJsonPayload,
    clearCustomJsonPatches,
    mergeDatasetObj,
    getActiveLevelDataset: (lv) => (lv && hskLevelsData && hskLevelsData[lv]) ? hskLevelsData[lv] : hskData
  };

  if (openJsonBtn) openJsonBtn.addEventListener("click", openJsonModal);
  if (closeJsonBtn) closeJsonBtn.addEventListener("click", closeJsonModal);
  if (jsonModal) {
    jsonModal.addEventListener("click", (e) => {
      if (e.target === jsonModal) closeJsonModal();
    });
  }

  if (reloadJsonBtn) {
    reloadJsonBtn.addEventListener("click", async () => {
      setJsonModalStatus("⏳ 서버/폴더의 최신 JSON 파일을 다시 불러오는 중...");
      await loadData(true);
      setJsonModalStatus(`✅ 최신 JSON 데이터 동기화 완료! (현재 급수: 어휘 ${hskData.vocab?.length || 0} / 문법 ${hskData.grammar?.length || 0} / 듣기 ${hskData.listening?.length || 0})`);
    });
  }

  if (downloadTemplateBtn) {
    downloadTemplateBtn.addEventListener("click", () => {
      const sampleTemplate = {
        level: currentHskLevel,
        vocab: [
          {
            id: `custom_hsk${currentHskLevel}_v_01`,
            word: "周末",
            pinyin: "zhōumò",
            pos: "명사",
            meaning: "주말",
            meaning_en: "weekend",
            meaning_zh: "周末",
            example: "这个周末你有什么打算？",
            translation: "이번 주말에 어떤 계획이 있나요?",
            collocation: "过周末 (주말을 보내다)",
            explanation: "신 HSK 필수 어휘 해설을 여기에 작성하면 오답노트 및 해설창에 즉시 표시됩니다.",
            difficulty: "하"
          }
        ],
        grammar: [
          {
            id: `custom_hsk${currentHskLevel}_g_01`,
            difficulty: "중",
            type: "conjunction",
            category: "一边…一边… (동시 동작)",
            question: "다음 중 두 동작이 동시에 진행됨을 나타내는 올바른 문장은?",
            options: [
              "他一边听音乐，一边做作业。",
              "他一边听音乐，因为做作业。",
              "他听音乐一边，做作业一边。",
              "一边他听音乐，做作业。"
            ],
            answer: 1,
            example: "他一边听音乐，一边做作业。",
            translation: "그는 음악을 들으면서 숙제를 한다.",
            explanation: "[주어 + 一边 + 동사1 + 一边 + 동사2] 구조로 두 동작의 동시 진행을 나타냅니다."
          }
        ],
        listening: [
          {
            id: `custom_hsk${currentHskLevel}_l_01`,
            difficulty: "중",
            category: "일상 약속",
            dialogue: [
              { speaker: "남", text: "明天上午九点我们在图书馆门口见面，怎么样？" },
              { speaker: "여", text: "九点太早了，改到十点吧。" }
            ],
            question: "他们明天几点见面？",
            options: ["上午十点", "上午九点", "下午两点", "晚上八点"],
            answer: "上午十点",
            audioText: "男：明天上午九点我们在图书馆门口见面，怎么样？ 女：九点太早了，改到十点吧。 问：他们明天几点见面？",
            translation: "남: 내일 오전 9시에 도서관 입구에서 만날까? / 여: 9시는 너무 이르니 10시로 바꾸자.",
            tip: "'改到 + 시간(…로 변경하다)' 뒤의 시간이 최종 약속 시간입니다."
          }
        ]
      };
      triggerJsonDownload(`hsk${currentHskLevel}_question_template.json`, sampleTemplate);
      setJsonModalStatus("📥 표준 문제·해설 JSON 템플릿이 다운로드되었습니다.");
    });
  }

  if (exportLevelJsonBtn) {
    exportLevelJsonBtn.addEventListener("click", () => {
      if (currentLanguage === "ielts") {
        triggerJsonDownload("ielts_Export.json", ieltsData);
        setJsonModalStatus("📤 현재 IELTS 전체 JSON 데이터가 다운로드되었습니다.");
      } else {
        triggerJsonDownload(`hsk${currentHskLevel}.json`, hskData);
        setJsonModalStatus(`📤 신 HSK ${getHskLevelLabel(currentHskLevel, "ko")} JSON 데이터(hsk${currentHskLevel}.json)가 다운로드되었습니다.`);
      }
    });
  }

  if (jsonFileInput) {
    jsonFileInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const content = String(ev.target.result || "");
        if (jsonPasteInput) jsonPasteInput.value = content;
        try {
          const lvOpt = jsonTargetLevel ? jsonTargetLevel.value : "auto";
          const mdOpt = jsonTargetMode ? jsonTargetMode.value : "auto";
          const res = applyCustomJsonPayload(content, lvOpt, mdOpt);
          setJsonModalStatus(`🎉 [${file.name}] 파일에서 ${res.addedCount}개 문항/해설이 (${res.resolvedLevel === "ielts" ? "IELTS" : "HSK " + res.resolvedLevel + "급"})에 즉시 반영되었습니다!`);
        } catch (err) {
          setJsonModalStatus(`❌ JSON 파싱 오류: ${err.message}`, true);
        }
      };
      reader.readAsText(file, "utf-8");
    });
  }

  if (applyJsonBtn) {
    applyJsonBtn.addEventListener("click", () => {
      const raw = jsonPasteInput ? jsonPasteInput.value.trim() : "";
      if (!raw) {
        setJsonModalStatus("⚠️ 반영할 JSON 텍스트를 입력하거나 JSON 파일을 선택해 주세요.", true);
        return;
      }
      try {
        const lvOpt = jsonTargetLevel ? jsonTargetLevel.value : "auto";
        const mdOpt = jsonTargetMode ? jsonTargetMode.value : "auto";
        const res = applyCustomJsonPayload(raw, lvOpt, mdOpt);
        setJsonModalStatus(`🎉 ${res.addedCount}개 문항 및 해설이 (${res.resolvedLevel === "ielts" ? "IELTS" : "HSK " + res.resolvedLevel + "급"})에 즉시 업데이트되었습니다!`);
      } catch (err) {
        setJsonModalStatus(`❌ JSON 형식 오류: ${err.message}`, true);
      }
    });
  }

  if (clearCustomJsonBtn) {
    clearCustomJsonBtn.addEventListener("click", async () => {
      await clearCustomJsonPatches();
      if (jsonPasteInput) jsonPasteInput.value = "";
      setJsonModalStatus("🔄 브라우저에 임시 추가된 JSON 패치가 초기화되고 기본 JSON 상태로 복구되었습니다.");
    });
  }

  // ==========================================
  // 추천 유튜브 강의 & 학습 자료 (Curated YouTube Hub)
  // ==========================================
  const CURATED_HSK5_YOUTUBE = [
    // 1) HSK 3.0 개편 분석 & 실전 모의고사 (11)
    {
      cat: "hsk30", type: "video", id: "syMRqtovb6g", hsk30: true,
      title: "HSK 3.0 완벽 분석! - HSK 준비생이라면 꼭 보세요!",
      channel: "다락원 중국어", duration: "19:00", stat: "2026-07",
      tip: "HSK 3.0 급수별 변경점·어휘·출제 구조 전체 개요를 19분 만에 압축 파악"
    },
    {
      cat: "hsk30", type: "video", id: "Lis6OuEJjr0", hsk30: true,
      title: "HSK 3.0 5급 시험 총평 (26년 9월 시험 유형 및 난이도 분석)",
      channel: "해커스중국어 · 오민경", duration: "22:17", stat: "2026-09",
      tip: "실제 HSK 3.0 5급 시험 체감 난이도와 영역별 공략 포인트를 짚어주는 최신 총평"
    },
    {
      cat: "hsk30", type: "video", id: "z0KxLeOxk4I", hsk30: true,
      title: "HSK 개편 5급 3.0ver 소개 · 변화 유형 & 참고 포인트",
      channel: "강현주 전문 중국어", duration: "29:31", stat: "개편가이드",
      tip: "기존 2.0 대비 3.0 5급의 핵심 변화 지점과 학습 방향 재설계 가이드"
    },
    {
      cat: "hsk30", type: "video", id: "25ZuDpY995c", hsk30: true,
      title: "[HSK 3.0 5급 모의고사] 강의 맛보기",
      channel: "다락원 중국어", duration: "11:12", stat: "2026-11",
      tip: "HSK 3.0 5급 공식 개편 유형에 맞춘 실전 모의고사 문제 풀이 미리보기"
    },
    {
      cat: "hsk30", type: "video", id: "dsMnVlUfya8", hsk30: true,
      title: "[HSK 3.0] 2026년 12월 개정 HSK 5급 듣기 모의고사 (스크립트+병음+번역)",
      channel: "효명쌤 중국어", duration: "55:14", stat: "2026-11",
      tip: "3.0 개정 듣기 35문항 실전 모의고사 + 전체 스크립트·병음·한국어 번역 제공"
    },
    {
      cat: "hsk30", type: "video", id: "o5K9ctQG4Kg", hsk30: true,
      title: "신 HSK 3.0 5급 독해 완전 정복! (35분 배분 + 빈칸·순서배열·36~70번)",
      channel: "효명쌤 중국어", duration: "52:37", stat: "신유형",
      tip: "3.0 독해 신유형 '문단 순서배열'과 35분 실전 시간 배분 전략 총정리"
    },
    {
      cat: "hsk30", type: "video", id: "lro-qhK2F8Y", hsk30: true,
      title: "HSK 5급 독해 35문제 실전 연습 (New HSK 3.0 문단 순서배열 포함)",
      channel: "알사부", duration: "48:33", stat: "35문항",
      tip: "HSK 3.0 독해 전 문항(35문항)을 실전 속도로 풀어보며 신유형 감각 익히기"
    },
    {
      cat: "hsk30", type: "video", id: "6__Y4n08bqI", hsk30: true,
      title: "신 HSK 3.0 5급 쓰기 완전 정복! (40분 배분 + 만능 템플릿 71~72번)",
      channel: "효명쌤 중국어", duration: "49:44", stat: "2026-12",
      tip: "개편 쓰기 71번(4컷 그림 100자)·72번(주제 작문 200자) 만능 템플릿 & 모범답안"
    },
    {
      cat: "hsk30", type: "video", id: "ozzPfLJJDUg", hsk30: true,
      title: "HSK 5급 쓰기: 200자 에세이 만능 템플릿 (New HSK 3.0 Q71·Q72)",
      channel: "알사부", duration: "13:57", stat: "핵심요약",
      tip: "짧은 시간에 3.0 200자 주제 작문 뼈대를 잡는 핵심 구조 템플릿"
    },
    {
      cat: "hsk30", type: "video", id: "ZYPlGGmLVGE", hsk30: true,
      title: "New HSK 5 | 3.0 | 样卷 | Full Official Sample Exam (2026–2027)",
      channel: "MyChineseTeacherAmy", duration: "1:52:03", stat: "공식샘플",
      tip: "HSK 3.0 5급 공식 샘플 시험지(样卷) 전 영역 110분 실전 풀 테스트"
    },
    {
      cat: "hsk30", type: "video", id: "8P7fWf2t1BU", hsk30: true,
      title: "NEW HSK 5 | 3.0 | Full Mock Exam 04 (정답 해설 포함)",
      channel: "MyChineseTeacherAmy", duration: "1:51:14", stat: "2026-12",
      tip: "주말 2시간 실전 점검용 HSK 3.0 5급 풀 모의고사 4회차 + 정답 키"
    },

    // 2) 단어 / 어휘 반복 암기 (9)
    {
      cat: "vocab", type: "video", id: "Xp1xStr2yKg", hsk30: true,
      title: "HSK 5급 1600단어 하나로 끝 | 실제 시험 속도 듣기·따라 말하기 2621문장 (新HSK 3.0)",
      channel: "汉语达人김성협", duration: "8:16:11", stat: "2026-11",
      tip: "신 HSK 3.0 5급 어휘 1,600개와 2,621개 실전 문장을 시험 속도로 올인원 청취"
    },
    {
      cat: "vocab", type: "video", id: "NoIuZnXNZ14", hsk30: true,
      title: "(몰아보기 12칸) HSK 3.0 5급 1,600개 한 번에 끝내기",
      channel: "쭈니쭈오 zoo2zoo5", duration: "1:58:56", stat: "2026-10",
      tip: "HSK 3.0 5급 어휘를 2시간 몰아보기로 빠르게 1회독 회전시키는 반복 영상"
    },
    {
      cat: "vocab", type: "playlist", id: "PLb-B5Gu5zKqA", hsk30: true,
      title: "HSK 3.0 합격서 단어장 5급 (전 20편 재생목록)",
      channel: "시사북스", duration: "20편", stat: "재생목록",
      tip: "출판사 HSK 3.0 5급 합격서 기준 Day별 체계적 단어 음원 재생목록"
    },
    {
      cat: "vocab", type: "playlist", id: "PLWGB5wd_WU98", hsk30: true,
      title: "[HSK 3.0 최신 개정판 반영] HSK 5급 필수 단어장 (14편)",
      channel: "HSK_time", duration: "14편", stat: "재생목록",
      tip: "HSK 3.0 신규 반영 어휘를 파트별로 나누어 틈틈이 듣기 좋은 단어장 시리즈"
    },
    {
      cat: "vocab", type: "video", id: "kwIrDl_VVTo", popular: true,
      title: "시험 전 꼭 외워야 할 HSK5급 빈출 단어·예문 2시간 반복재생",
      channel: "해커스중국어", duration: "1:45:21", stat: "35.4만 회",
      tip: "출퇴근·수면 전 틀어놓기 최강자! 빈출 핵심 어휘와 실전 예문 2시간 루프"
    },
    {
      cat: "vocab", type: "video", id: "-F01jy855uE", popular: true,
      title: "HSK5급 단어 1300개 & 예문 1470개 · 아나운서 발음 완전정복",
      channel: "찐화쌤 중국어", duration: "10:55:03", stat: "17.1만 회",
      tip: "또렷한 아나운서 표준 발음으로 5급 핵심 단어 1,300개와 예문 1,470개 완전 청취"
    },
    {
      cat: "vocab", type: "video", id: "LZiq-SkA6wY",
      title: "성룡쌤이 정리한 HSK5급 빈출핵심 단어장 2시간 반복",
      channel: "중국어 비법만 알려주는 성룡쌤", duration: "2:04:56", stat: "3.9만 회",
      tip: "시험 직전 단기 벼락치기용 초빈출 핵심 어휘 2시간 집중 반복"
    },
    {
      cat: "vocab", type: "playlist", id: "PLYWnnJget3HzoHt0nW2B26NpaAa32yw3G",
      title: "리우HSK 5급 빈출 필수어휘 강의 (101편)",
      channel: "리우HSK_liuhsk", duration: "101편", stat: "재생목록",
      tip: "단어별 품사·유의어 차이·고정 짝꿍(搭配)까지 꼼꼼하게 짚어주는 어휘 정강"
    },
    {
      cat: "vocab", type: "playlist", id: "PLgBWZwJaq0XaZ0c8GssPy1aoIT_f1bKvd",
      title: "[HSK 5급] 저절로 외워지는 중국어 단어 (45편)",
      channel: "남미숙TV", duration: "45편", stat: "재생목록",
      tip: "베스트셀러 저자 직강 스타일로 연상·예문과 함께 자연스럽게 암기"
    },

    // 3) 듣기 (4)
    {
      cat: "listening", type: "video", id: "KrOOxrL5iUg", popular: true,
      title: "HSK5급 듣기 기출 문제 총정리 90분 연속 듣기 연습",
      channel: "남미숙TV", duration: "1:27:35", stat: "17.7만 회",
      tip: "실제 기출 음원 속도에 귀를 트이게 해주는 90분 무중단 청해 집중 훈련"
    },
    {
      cat: "listening", type: "video", id: "hUgPfUR9PkA",
      title: "HSK 듣기비법 대공개! 귀가 뻥 뚫리는 리우샘의 듣기비법",
      channel: "리우HSK_liuhsk", duration: "14:58", stat: "1.8만 회",
      tip: "들리는 키워드 매칭·함정 보기 소거 등 점수 직결 실전 청해 스킬 압축"
    },
    {
      cat: "listening", type: "video", id: "30Ugisoc_Xw",
      title: "HSK5급 긴 대화 듣기 기출 문제 실전 연습",
      channel: "남미숙TV", duration: "11:58", stat: "1.3만 회",
      tip: "3.0에서도 비중이 커진 긴 대화문 핵심 단서 포착 연습"
    },
    {
      cat: "listening", type: "video", id: "auTQcgE-7W0",
      title: "1시간으로 5급 듣기 완성 | 기출문제 실전 청해 훈련 (1)",
      channel: "효명쌤 중국어", duration: "1:00:35", stat: "1.2만 회",
      tip: "실전 문제 풀이와 스크립트 확인을 1시간 단위로 끝내는 듣기 집중 트레이닝"
    },

    // 4) 독해 & 어법 (5)
    {
      cat: "reading", type: "playlist", id: "PLuhKVbhT8tZsBQZZdg5JEYjrivdt4Nnls",
      title: "[해커스중국어] 김동한 선생님의 HSK5급 정복 (74편)",
      channel: "해커스중국어 · 김동한", duration: "74편", stat: "재생목록",
      tip: "듣기·독해·쓰기 전 영역을 아우르는 해커스 대표 강사의 74편 핵심 특강 모음"
    },
    {
      cat: "reading", type: "playlist", id: "PLLTrwFziHm85Omtq-xw6lzJyEeqVTcy5a",
      title: "(3rd Edition) HSK 5급 한권으로 끝내기 유형 예제 풀이 (48편)",
      channel: "다락원 출판사", duration: "48편", stat: "재생목록",
      tip: "대표 기본서 유형별 예제를 무료로 해설해 주는 체계적 입문·정리 재생목록"
    },
    {
      cat: "reading", type: "video", id: "ZHvyzK-ecZ4",
      title: "HSK5급 독해 1부분: 내용 몰라도 풀 수 있는 꿀Tip!",
      channel: "중국어 비법만 알려주는 성룡쌤", duration: "4:05", stat: "1.8만 회",
      tip: "품사 자리와 고정 호응(搭配)만으로 독해 빈칸 풀이 시간을 절반으로 단축"
    },
    {
      cat: "reading", type: "video", id: "bBM--mDp6aw",
      title: "[HSK5급] 독해 중요 어휘 25개 & 외워도 헷갈리는 유의어 구분",
      channel: "강현주 전문 중국어", duration: "26:23", stat: "1.6만 회",
      tip: "독해 오답률 1위인 헷갈리는 5급 유의어·접속사 뉘앙스 정밀 비교"
    },
    {
      cat: "reading", type: "video", id: "O0sTrqg2xHA",
      title: "고단백 HSK 5급 독해 11강: 답이 모두 다를 때 함정 피하기",
      channel: "시원스쿨 중국어 · 유지선", duration: "29:08", stat: "실전스킬",
      tip: "장문 독해에서 지문 키워드 함정에 빠지지 않고 정답 근거를 찾는 요령"
    },

    // 5) 쓰기 & 템플릿 (4)
    {
      cat: "writing", type: "video", id: "enL2z0b4wv4", popular: true,
      title: "HSK5급 쓰기 만능 공식! 이것만 외우고 시험장 가자 (업무/건강/운동/환경)",
      channel: "중국어 비법만 알려주는 성룡쌤", duration: "19:40", stat: "10.6만 회",
      tip: "주제별 만능 문장 틀 총정리 — HSK 3.0 72번 200자 주제 작문 뼈대로도 강력 추천"
    },
    {
      cat: "writing", type: "video", id: "JSEjYvqjBjs",
      title: "단 5문장만 쓰면 되는 HSK5급 쓰기 만능 템플릿 고득점 전략",
      channel: "해커스중국어 · 김동한", duration: "14:29", stat: "2.0만 회",
      tip: "막막한 작문을 5문장 기승전결 프레임으로 구조화해 감점 없이 완성하는 비법"
    },
    {
      cat: "writing", type: "video", id: "p5d54yI9laA",
      title: "HSK5급 쓰기 1부분 200문장 1시간 몰아보기 (어순·문장구조 훈련)",
      channel: "천하제일중국어", duration: "1:04:04", stat: "어순체력",
      tip: "중국어 정확한 어순 감각(把/被/보어)을 200문장 속독으로 체화하는 작문 기초 훈련"
    },
    {
      cat: "writing", type: "playlist", id: "PLYWnnJget3HywxpfWlw6Kwyq1BkbmcrnB",
      title: "HSK5급 쓰기1부분 어법 총정리 (48편)",
      channel: "리우HSK_liuhsk", duration: "48편", stat: "재생목록",
      tip: "특수구문(把/被자문·존현문·겸어문) 문장 구조를 완벽히 다지는 어법 재생목록"
    },

    // 6) HSKK 말하기 (2)
    {
      cat: "hskk", type: "video", id: "fMhlF0ynA_M", hsk30: true,
      title: "12시간 안에 끝내는 HSKK 고급 14강: 제3부분 가치관·견해 말하기",
      channel: "시원스쿨 중국어 · 쉬엔", duration: "36:26", stat: "HSKK고급",
      tip: "HSK 3.0 5급 연계 HSKK 고급 핵심인 논리적 견해 전개 답변 템플릿"
    },
    {
      cat: "hskk", type: "video", id: "sAnCglvEtqE",
      title: "[HSKK 인강] 3부분 (1) 소개 문제 | 따라만 하면 통과하는 HSKK",
      channel: "중국어 비법만 알려주는 성룡쌤", duration: "8:03", stat: "말하기공식",
      tip: "말하기 시험에서 당황하지 않고 즉석에서 문장을 이어가는 만능 도입 공식"
    },

    // 7) 원어민 · 글로벌 고품질 채널 (7)
    {
      cat: "global", type: "video", id: "Nby-Vl7ghm8", popular: true,
      title: "HSK 5 Complete 1300 Vocabulary Words & Sentence Examples — Part 1/2",
      channel: "Mandarin Corner", duration: "3:45:22", stat: "48.1만 회",
      tip: "전 세계 학습자 추천 1위! 타임스탬프·자연스러운 실전 예문·원어민 발음 완성본"
    },
    {
      cat: "global", type: "video", id: "LCHQFCdTgaw", popular: true,
      title: "HSK 5 Complete 1300 Vocabulary Words & Sentence Examples — Part 2/2",
      channel: "Mandarin Corner", duration: "4:15:13", stat: "22.3만 회",
      tip: "Mandarin Corner HSK 5 전체 1,300단어·예문 코스 후반부 풀버전"
    },
    {
      cat: "global", type: "video", id: "Tz7YLJ_gsuk", popular: true,
      title: "Complete Course:【HSK5听力与词汇精讲】Master Listening & Vocab (8강)",
      channel: "每日中文课 Free To Learn Chinese", duration: "1:11:35", stat: "41.9만 회",
      tip: "100% 중국어 몰입형 듣기+어휘 정강 — 실전 청해 감각을 한 단계 끌어올림"
    },
    {
      cat: "global", type: "playlist", id: "PLST4zr8ls88o", hsk30: true,
      title: "HSK 5 Chinese Reading Practice | HSK 3.0 (100편 재생목록)",
      channel: "Read Pindu", duration: "100편", stat: "재생목록",
      tip: "HSK 3.0 5급 어휘 기반 짧은 지문 100편 — 매일 2~3편 다독·청해 루틴에 최적"
    },
    {
      cat: "global", type: "playlist", id: "PLd1XitAtZUYc", hsk30: true,
      title: "HSK 5 (HSK 3.0) Complete Vocabulary Training & Shadowing | 90-Day",
      channel: "Teacher ZhangCong", duration: "10편", stat: "재생목록",
      tip: "HSK 3.0 5급 어휘를 원어민 속도로 따라 말하는 쉐도잉 전용 트레이닝"
    },
    {
      cat: "global", type: "video", id: "TldVAK9FIvU", hsk30: true,
      title: "New HSK 5 (3.0) Intermediate Vocab 심층 해설 라이브",
      channel: "理查老师 Richard Chinese", duration: "16:57", stat: "3.0 어휘",
      tip: "HSK 3.0 신규 어휘의 유의어 비교와 중국 현지 고정 배합(搭配) 정밀 해설"
    },
    {
      cat: "global", type: "video", id: "LH9eGRBbqoo", popular: true,
      title: "70 Must-Know Chinese Sentences: Naturally Understand Fast Chinese",
      channel: "ShuoshuoChinese 说说中文", duration: "26:36", stat: "38.9만 회",
      tip: "빠른 원어민 구어체·연음 속도에 적응하기 위한 중상급 필수 청해 70문장"
    }
  ];

  function getSubjectShortcutResources(subject, level) {
    if (subject === "ielts") {
      return [
        {
          cat: "listening", type: "search",
          url: "https://www.youtube.com/results?search_query=IELTS+Listening+Practice+Test+2026+with+answers",
          title: "IELTS Listening 실전 모의고사 & 파트별 공략",
          channel: "YouTube 큐레이션 검색", duration: "Listening", stat: "Band 7.0+",
          tip: "영국/호주 발음 적응 및 Part 3·4 동의어 패러프레이징 집중 훈련"
        },
        {
          cat: "reading", type: "search",
          url: "https://www.youtube.com/results?search_query=IELTS+Reading+True+False+Not+Given+strategy+IELTS+Advantage",
          title: "IELTS Reading T/F/NG · Matching Headings 전략",
          channel: "YouTube 큐레이션 검색", duration: "Reading", stat: "Band 7.0+",
          tip: "시간 부족을 해결하는 스키밍·스캐닝과 고난도 유형 핵심 풀이법"
        },
        {
          cat: "writing", type: "search",
          url: "https://www.youtube.com/results?search_query=IELTS+Writing+Task+2+Band+8+essay+structure+IELTS+Liz",
          title: "IELTS Writing Task 1 & Task 2 고득점 템플릿",
          channel: "YouTube 큐레이션 검색", duration: "Writing", stat: "Band 7.5+",
          tip: "에세이 논리 구조(Cohesion) 및 그래프 묘사 필수 표현 정리"
        },
        {
          cat: "hskk", type: "search",
          url: "https://www.youtube.com/results?search_query=IELTS+Speaking+Band+8+Mock+Test+Part+1+2+3",
          title: "IELTS Speaking Part 1·2·3 Band 8+ 모범 답변",
          channel: "YouTube 큐레이션 검색", duration: "Speaking", stat: "실전 인터뷰",
          tip: "실제 시험관 인터뷰 흐름과 Cue Card 2분 답변 구성 연습"
        },
        {
          cat: "vocab", type: "search",
          url: "https://www.youtube.com/results?search_query=IELTS+Academic+Vocabulary+Band+8+collocations",
          title: "IELTS Academic 필수 어휘 & Collocations 반복",
          channel: "YouTube 큐레이션 검색", duration: "Vocabulary", stat: "필수어휘",
          tip: "고득점 동의어 치환(Paraphrasing)과 아카데믹 핵심 연어 집중 암기"
        }
      ];
    }
    const lv = String(level || "N2").toUpperCase();
    return [
      {
        cat: "vocab", type: "search",
        url: `https://www.youtube.com/results?search_query=JLPT+${encodeURIComponent(lv)}+%ED%95%84%EC%88%98+%EB%8B%A8%EC%96%B4+%EB%B0%98%EB%B3%B5+%EB%93%A3%EA%B8%B0`,
        title: `JLPT ${lv} 필수 단어 · 한자 반복 듣기`,
        channel: "YouTube 큐레이션 검색", duration: lv, stat: "문자·어휘",
        tip: `출퇴근·이동 중 JLPT ${lv} 핵심 한자 음독/훈독 및 빈출 어휘 귀로 익히기`
      },
      {
        cat: "reading", type: "search",
        url: `https://www.youtube.com/results?search_query=JLPT+${encodeURIComponent(lv)}+%EB%AC%B8%EB%B2%95+%EC%B4%9D%EC%A0%95%EB%A6%AC`,
        title: `JLPT ${lv} 핵심 문법 총정리 & 유사 문형 비교`,
        channel: "YouTube 큐레이션 검색", duration: lv, stat: "문법·독해",
        tip: `${lv} 필수 문형 접속 형태와 헷갈리는 경어·뉘앙스 비교 특강`
      },
      {
        cat: "listening", type: "search",
        url: `https://www.youtube.com/results?search_query=JLPT+${encodeURIComponent(lv)}+%EC%B2%AD%ED%95%B4+%EB%AA%A8%EC%9D%98%EA%B3%A0%EC%82%AC+%EA%B8%B0%EC%B6%9C`,
        title: `JLPT ${lv} 청해 실전 모의고사 & 스크립트 해설`,
        channel: "YouTube 큐레이션 검색", duration: lv, stat: "청해",
        tip: "과제 이해·포인트 이해·즉시 응답 파트별 실전 청해 트레이닝"
      },
      {
        cat: "global", type: "search",
        url: `https://www.youtube.com/results?search_query=JLPT+${encodeURIComponent(lv)}+Japanese+listening+shadowing+native`,
        title: `JLPT ${lv} 일본어 원어민 쉐도잉 & 자연스러운 회화`,
        channel: "YouTube 큐레이션 검색", duration: lv, stat: "원어민",
        tip: "실제 원어민 속도 발음과 억양에 익숙해지는 쉐도잉 연습"
      }
    ];
  }

  function escapeResHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function updateResourcesStaticLabels(t) {
    if (!t) return;
    const catMap = {
      "res-cat-all": t.resCatAll,
      "res-cat-hsk30": t.resCatHsk30,
      "res-cat-vocab": t.resCatVocab,
      "res-cat-listening": t.resCatListening,
      "res-cat-reading": t.resCatReading,
      "res-cat-writing": t.resCatWriting,
      "res-cat-hskk": t.resCatHskk,
      "res-cat-global": t.resCatGlobal
    };
    Object.keys(catMap).forEach((id) => {
      const el = document.getElementById(id);
      if (el && catMap[id]) el.textContent = catMap[id];
    });
    if (resourcesSearchInput && t.resSearchPlaceholder) {
      resourcesSearchInput.placeholder = t.resSearchPlaceholder;
    }
    if (resourcesHsk30BannerText && t.resHsk30Banner) {
      resourcesHsk30BannerText.textContent = t.resHsk30Banner;
    }
    if (resourcesEmptyText && t.resEmptyText) {
      resourcesEmptyText.textContent = t.resEmptyText;
    }
    if (resourcesRoutineTitle && t.resRoutineTitle) {
      resourcesRoutineTitle.textContent = t.resRoutineTitle;
    }
    if (resourcesRoutineSubtitle && t.resRoutineSubtitle) {
      resourcesRoutineSubtitle.textContent = t.resRoutineSubtitle;
    }
    if (resourcesBridgeTitle && t.resBridgeTitle) {
      resourcesBridgeTitle.textContent = t.resBridgeTitle;
    }
    if (resourcesBridgeDesc && t.resBridgeDesc) {
      resourcesBridgeDesc.textContent = t.resBridgeDesc;
    }
    if (resourcesGoStudyBtn && t.resGoStudyBtn) {
      resourcesGoStudyBtn.textContent = t.resGoStudyBtn;
    }
    if (resourcesGoQuizBtn && t.resGoQuizBtn) {
      resourcesGoQuizBtn.textContent = t.resGoQuizBtn;
    }
  }

  function renderResourcesView() {
    if (!resourcesGrid) return;
    const t = I18N[currentUiLang] || I18N.ko;
    updateResourcesStaticLabels(t);

    const isHsk = currentLanguage === "hsk";
    const lvText = isHsk
      ? (currentUiLang === "en"
        ? `Level ${currentHskLevel}`
        : (currentUiLang === "zh"
          ? `${currentHskLevel}级`
          : (currentUiLang === "ja" ? `${currentHskLevel}級` : `${currentHskLevel}급`)))
      : currentJlptLevel;

    if (resourcesHeroTitle) {
      if (isHsk) {
        resourcesHeroTitle.textContent = (t.resHeroTitleHsk || "🎬 HSK {lv} 추천 유튜브 강의").replace("{lv}", lvText);
      } else if (currentLanguage === "ielts") {
        resourcesHeroTitle.textContent = t.resHeroTitleIelts || "🎬 IELTS 추천 유튜브 강의";
      } else {
        resourcesHeroTitle.textContent = (t.resHeroTitleJlpt || "🎬 JLPT {lv} 추천 유튜브 강의").replace("{lv}", currentJlptLevel);
      }
    }
    if (resourcesHeroDesc) {
      if (isHsk) {
        resourcesHeroDesc.textContent = t.resHeroDescHsk || "";
      } else if (currentLanguage === "ielts") {
        resourcesHeroDesc.textContent = t.resHeroDescIelts || "";
      } else {
        resourcesHeroDesc.textContent = (t.resHeroDescJlpt || "").replace("{lv}", currentJlptLevel);
      }
    }

    if (resourcesHsk30Banner) {
      resourcesHsk30Banner.style.display = isHsk ? "flex" : "none";
    }
    if (resourcesRoutineCard) {
      resourcesRoutineCard.style.display = isHsk ? "block" : "none";
    }
    const resCatHsk30Btn = document.getElementById("res-cat-hsk30");
    if (resCatHsk30Btn) {
      resCatHsk30Btn.style.display = isHsk ? "inline-flex" : "none";
    }
    if (!isHsk && activeResourceCategory === "hsk30") {
      activeResourceCategory = "all";
    }

    const baseList = isHsk
      ? CURATED_HSK5_YOUTUBE
      : getSubjectShortcutResources(currentLanguage, currentJlptLevel);

    const q = (resourceSearchQuery || "").trim().toLowerCase();
    const filtered = baseList.filter((item) => {
      const catOk = activeResourceCategory === "all" || item.cat === activeResourceCategory;
      if (!catOk) return false;
      if (!q) return true;
      const haystack = `${item.title} ${item.channel} ${item.tip} ${item.stat || ""} ${item.hsk30 ? "hsk 3.0" : ""}`.toLowerCase();
      return haystack.includes(q);
    });

    if (resourcesCountBadge) {
      const tpl = t.resCountLabel || "총 {n}개 자료";
      resourcesCountBadge.textContent = tpl.replace("{n}", String(filtered.length));
    }

    if (resourcesCatBtns && resourcesCatBtns.length) {
      resourcesCatBtns.forEach((btn) => {
        const c = btn.getAttribute("data-res-cat");
        btn.classList.toggle("active", c === activeResourceCategory);
      });
    }

    if (filtered.length === 0) {
      resourcesGrid.innerHTML = "";
      if (resourcesEmpty) resourcesEmpty.classList.remove("hidden");
      return;
    }

    if (resourcesEmpty) resourcesEmpty.classList.add("hidden");

    const watchLabel = t.resWatchBtn || "▶ YouTube에서 보기 ↗";
    const playlistLabel = t.resPlaylistBtn || "📑 재생목록 전체 보기 ↗";
    const searchLabel = t.resSearchBtn || "🔍 YouTube에서 바로 검색 ↗";

    const cardsHtml = filtered.map((item) => {
      const href = item.url || (item.type === "playlist"
        ? `https://www.youtube.com/playlist?list=${item.id}`
        : `https://www.youtube.com/watch?v=${item.id}`);

      const badges = [];
      if (item.hsk30) badges.push('<span class="resource-badge is-hsk30">HSK 3.0</span>');
      if (item.type === "playlist") badges.push('<span class="resource-badge is-playlist-tag">PLAYLIST</span>');
      if (item.popular) badges.push('<span class="resource-badge is-popular">★ 인기</span>');
      const badgesHtml = badges.length ? `<div class="resource-top-badges">${badges.join("")}</div>` : "";

      let thumbInner = "";
      let thumbCls = "resource-thumb";
      if (item.type === "video") {
        const thumbUrl = `https://i.ytimg.com/vi/${encodeURIComponent(item.id)}/mqdefault.jpg`;
        thumbInner = `
          <img src="${thumbUrl}" alt="${escapeResHtml(item.title)}" loading="lazy" onerror="this.style.display='none'">
          <div class="resource-play-overlay"><span class="resource-play-btn">▶</span></div>
        `;
      } else if (item.type === "playlist") {
        thumbCls += " is-playlist";
        thumbInner = `
          <span class="resource-cover-icon">📑</span>
          <span class="resource-cover-label">YouTube Playlist · ${escapeResHtml(item.duration)}</span>
        `;
      } else {
        thumbCls += " is-search";
        thumbInner = `
          <span class="resource-cover-icon">🔍</span>
          <span class="resource-cover-label">YouTube · ${escapeResHtml(item.duration)}</span>
        `;
      }

      const ctaLabel = item.type === "playlist"
        ? playlistLabel
        : (item.type === "search" ? searchLabel : watchLabel);

      return `
        <a class="resource-card" href="${escapeResHtml(href)}" target="_blank" rel="noopener noreferrer">
          <div class="${thumbCls}">
            ${thumbInner}
            ${badgesHtml}
            <span class="resource-duration-pill">${escapeResHtml(item.duration)}</span>
          </div>
          <div class="resource-body">
            <div class="resource-meta-row">
              <span class="resource-channel">${escapeResHtml(item.channel)}</span>
              <span class="resource-stat">${escapeResHtml(item.stat || "")}</span>
            </div>
            <div class="resource-title">${escapeResHtml(item.title)}</div>
            <div class="resource-tip">${escapeResHtml(item.tip)}</div>
            <div class="resource-footer">
              <span>${escapeResHtml(ctaLabel)}</span>
            </div>
          </div>
        </a>
      `;
    }).join("");

    resourcesGrid.innerHTML = cardsHtml;
  }

  function openResourcesForCategory(cat) {
    activeResourceCategory = cat || "all";
    resourceSearchQuery = "";
    if (resourcesSearchInput) resourcesSearchInput.value = "";
    showView("resources");
  }

  // 공부 모드 · 퀴즈 모드 · 추천 강의 탭 이벤트 리스너 바인딩
  if (navModeStudy) {
    navModeStudy.addEventListener("click", () => {
      showView("study");
    });
  }

  if (navModeQuiz) {
    navModeQuiz.addEventListener("click", () => {
      showView("setup");
    });
  }

  if (navModeResources) {
    navModeResources.addEventListener("click", () => {
      showView("resources");
    });
  }

  if (resourcesCatBtns && resourcesCatBtns.length) {
    resourcesCatBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeResourceCategory = btn.getAttribute("data-res-cat") || "all";
        renderResourcesView();
      });
    });
  }

  if (resourcesSearchInput) {
    resourcesSearchInput.addEventListener("input", (e) => {
      resourceSearchQuery = (e && e.target && e.target.value) ? e.target.value : "";
      renderResourcesView();
    });
  }

  if (resourcesGoStudyBtn) {
    resourcesGoStudyBtn.addEventListener("click", () => {
      showView("study");
    });
  }

  if (resourcesGoQuizBtn) {
    resourcesGoQuizBtn.addEventListener("click", () => {
      showView("setup");
    });
  }

  if (resultResourcesBtn) {
    resultResourcesBtn.addEventListener("click", () => {
      const modeToCat = {
        vocab: "vocab",
        listening: "listening",
        reading: "reading",
        cloze: "reading",
        grammar: "writing",
        chengyu: "reading",
        dictation: "hskk",
        ox: "hsk30",
        mixed: "hsk30"
      };
      openResourcesForCategory(modeToCat[currentMode] || "all");
    });
  }

  studyCatBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      studyCatBtns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      studyCategory = btn.getAttribute("data-study-cat");
      loadStudyItems();
    });
  });

  studyDiffFilters.forEach(btn => {
    btn.addEventListener("click", () => {
      studyDiffFilters.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      studyDifficulty = btn.getAttribute("data-diff");
      loadStudyItems();
    });
  });

  if (flashcard) {
    flashcard.addEventListener("click", (e) => {
      // 오디오 버튼 클릭 시 플립 트리거 방지
      if (e.target.closest(".card-audio-btn")) return;
      toggleCardFlip();
    });
  }

  if (studyFlipBtn) studyFlipBtn.addEventListener("click", toggleCardFlip);
  if (studyPrevBtn) studyPrevBtn.addEventListener("click", goPrevStudyCard);
  if (studyNextBtn) studyNextBtn.addEventListener("click", goNextStudyCard);
  if (studyShuffleBtn) studyShuffleBtn.addEventListener("click", shuffleStudyCards);
  if (studyAutoplayBtn) studyAutoplayBtn.addEventListener("click", toggleStudyAutoplay);

  if (cardFrontAudioBtn) {
    cardFrontAudioBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const item = studyItems[studyCurrentIndex];
      if (item) {
        let text = "";
        if (studyCategory === "grammar") {
          text = item.example || item.category || "";
        } else if (studyCategory === "listening") {
          text = getListeningDialogueText(item);
        } else {
          text = item.word || item.chengyu || item.idiom || "";
        }
        if (text) playAudio(text, cardFrontAudioBtn);
      }
    });
  }

  if (cardBackAudioBtn) {
    cardBackAudioBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const item = studyItems[studyCurrentIndex];
      if (item) {
        const text = (studyCategory === "listening")
          ? (item.question || getListeningDialogueText(item))
          : (item.example || item.sentence || item.explanation || "");
        if (text) playAudio(text, cardBackAudioBtn);
      }
    });
  }

  // 키보드 단축키 지원 (공부 모드 카드 이동·뒤집기 및 OX 퀴즈 O/X 빠른 응답)
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("keydown", (e) => {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (quizView && quizView.classList.contains("active") && !answered && questions[currentIndex] && questions[currentIndex].type === "ox") {
        const keyLower = String(e.key || "").toLowerCase();
        const btns = optionsList ? optionsList.querySelectorAll(".option-btn") : [];
        if ((keyLower === "o" || keyLower === "1") && btns[0]) {
          e.preventDefault();
          btns[0].click();
          return;
        }
        if ((keyLower === "x" || keyLower === "2") && btns[1]) {
          e.preventDefault();
          btns[1].click();
          return;
        }
      }

      if (activeNavTab !== "study") return;
      if (e.key === "ArrowLeft") {
        goPrevStudyCard();
      } else if (e.key === "ArrowRight") {
        goNextStudyCard();
      } else if (e.key === " " && e.target === document.body) {
        e.preventDefault();
        toggleCardFlip();
      }
    });
  }

  // 바로 퀴즈 풀기 브릿지 버튼
  if (bridgeStartQuizBtn) {
    bridgeStartQuizBtn.addEventListener("click", () => {
      showView("setup");
      // 현재 공부 중인 카테고리와 매칭되는 퀴즈 모드로 자동 선택
      if (studyCategory === "vocab") currentMode = "vocab";
      else if (studyCategory === "grammar") currentMode = "grammar";
      else if (studyCategory === "listening") currentMode = "listening";
      else if (studyCategory === "chengyu") currentMode = "chengyu";

      if (studyDifficulty && studyDifficulty !== "all") {
        currentDifficulty = studyDifficulty;
      }
      renderModeGrid();
      diffBtns.forEach(b => {
        b.classList.toggle("active", b.getAttribute("data-diff") === currentDifficulty);
      });
      startQuiz();
    });
  }

  if (typeof window !== "undefined" && window.hskStore) {
    if (window.HSKDomUI && typeof window.HSKDomUI.bindStoreToDom === "function") {
      window.HSKDomUI.bindStoreToDom(window.hskStore, document);
    }
    syncArchStore({
      subject: currentLanguage,
      level: currentLanguage === "jlpt" ? currentJlptLevel : currentHskLevel,
      uiLang: currentUiLang,
      navMode: activeNavTab,
      quizConfig: { quizMode: currentMode, difficulty: currentDifficulty, questionCount }
    });
    window.__HSK_ARCHITECTURE__ = {
      store: window.hskStore,
      api: window.HSKApiClient || null,
      ui: window.HSKDomUI || null,
      sync: syncArchStore
    };
    if (window.HSKApiClient && typeof window.HSKApiClient.checkHealth === "function") {
      window.HSKApiClient.checkHealth().then((health) => {
        const mode = (health && health.mode === "rest") ? "rest" : "static";
        if (window.hskStore) {
          window.hskStore.dispatch({ type: "SET_API_MODE", payload: mode });
        }
      }).catch(() => {});
    }
  }

  // 초기화 실행
  loadData().then(() => {
    applyUiLanguage(currentUiLang);
    initVoices();
    updateSrsDashboard();
  });
});
