// 1. 초기 메뉴 후보군 (20개 고유 메뉴 구성)
const DEFAULT_MENU_NAMES = [
  "김밥", "제육볶음", "샐러드", "라멘", "파스타",
  "햄버거", "국밥", "초밥", "쌀국수", "돈까스",
  "샌드위치", "비빔밥", "마라탕", "볶음밥", "우동",
  "스테이크", "토스트", "카레라이스", "칼국수", "짜장면"
];

// 확정 하이퍼파라미터 (보고서 3장 수식 기준)
const PARAMS = {
  alpha: 0.25,      // '결정' 시 긍정 학습률 (+α)
  beta: 0.08,       // '다른 메뉴' 시 부정 감점 보폭 (-β)
  w1: 0.5,          // 상황 유사도 가중치
  w2: 0.3,          // 기대 식후 보상 가중치
  w3: 0.2,          // UCB 탐색 보너스 가중치
  gamma: 1.0        // 할인율 (감가 없이 식후 지연 보상 반영)
};

const STORAGE_KEY = "cose361_menu_agent_state_v2";
const PERSONA_STORAGE_KEY = "cose361_persona_prefs_v2";

// 3가지 페르소나 프리셋 정의 (기본 성향 defaultBias 포함)
const PERSONA_PRESETS = {
  student: {
    label: "바쁜 대학생",
    defaultBias: { speed: -1, price: -1 }, // '상관없음(0)'일 때 속마음 기본 성향: 빠르고 저렴함 선호
    prefs: {
      "김밥":       { time: "breakfast,lunch", speed: -1, price: -1, taste: 1 },
      "제육볶음":   { time: "lunch,dinner",    speed: 0,  price: -1, taste: 1 },
      "샐러드":     { time: "breakfast,lunch", speed: -1, price: 0,  taste: -1 },
      "라멘":       { time: "lunch,dinner",    speed: 0,  price: 0,  taste: 1 },
      "파스타":     { time: "lunch,dinner",    speed: 1,  price: 1,  taste: 0 },
      "햄버거":     { time: "lunch,dinner",    speed: -1, price: -1, taste: 0 },
      "국밥":       { time: "lunch,dinner",    speed: -1, price: -1, taste: 1 },
      "초밥":       { time: "dinner",          speed: 1,  price: 1,  taste: 1 },
      "쌀국수":     { time: "lunch,dinner",    speed: 0,  price: 0,  taste: 1 },
      "돈까스":     { time: "lunch,dinner",    speed: 0,  price: 0,  taste: 1 },
      "샌드위치":   { time: "breakfast,lunch", speed: -1, price: -1, taste: 0 },
      "비빔밥":     { time: "lunch,dinner",    speed: 0,  price: -1, taste: 1 },
      "마라탕":     { time: "dinner",          speed: 1,  price: 0,  taste: -1 },
      "볶음밥":     { time: "lunch,dinner",    speed: -1, price: -1, taste: 0 },
      "우동":       { time: "lunch,dinner",    speed: -1, price: -1, taste: 1 },
      "스테이크":   { time: "dinner",          speed: 1,  price: 1,  taste: 1 },
      "토스트":     { time: "breakfast",       speed: -1, price: -1, taste: 1 },
      "카레라이스": { time: "lunch,dinner",    speed: -1, price: -1, taste: 0 },
      "칼국수":     { time: "lunch,dinner",    speed: 0,  price: -1, taste: 1 },
      "짜장면":     { time: "lunch,dinner",    speed: -1, price: -1, taste: 0 }
    }
  },
  foodie: {
    label: "미식·도전 추구형",
    defaultBias: { speed: 1, price: 1 }, // 여유롭고 고급진 메뉴 선호
    prefs: {
      "김밥":       { time: "breakfast",       speed: -1, price: -1, taste: -1 },
      "제육볶음":   { time: "lunch,dinner",    speed: 0,  price: -1, taste: 0 },
      "샐러드":     { time: "breakfast,lunch", speed: 0,  price: 0,  taste: 1 },
      "라멘":       { time: "lunch,dinner",    speed: 0,  price: 0,  taste: 1 },
      "파스타":     { time: "lunch,dinner",    speed: 1,  price: 1,  taste: 1 },
      "햄버거":     { time: "lunch",           speed: -1, price: -1, taste: -1 },
      "국밥":       { time: "lunch",           speed: -1, price: -1, taste: 0 },
      "초밥":       { time: "lunch,dinner",    speed: 1,  price: 1,  taste: 1 },
      "쌀국수":     { time: "lunch,dinner",    speed: 0,  price: 0,  taste: 1 },
      "돈까스":     { time: "lunch,dinner",    speed: 0,  price: 0,  taste: 0 },
      "샌드위치":   { time: "breakfast",       speed: 0,  price: 0,  taste: 1 },
      "비빔밥":     { time: "lunch,dinner",    speed: 0,  price: 0,  taste: 0 },
      "마라탕":     { time: "dinner",          speed: 1,  price: 0,  taste: 1 },
      "볶음밥":     { time: "lunch",           speed: -1, price: -1, taste: -1 },
      "우동":       { time: "lunch",           speed: -1, price: -1, taste: 0 },
      "스테이크":   { time: "dinner",          speed: 1,  price: 1,  taste: 1 },
      "토스트":     { time: "breakfast",       speed: 0,  price: -1, taste: 0 },
      "카레라이스": { time: "lunch,dinner",    speed: 0,  price: 0,  taste: 1 },
      "칼국수":     { time: "lunch",           speed: 0,  price: -1, taste: 0 },
      "짜장면":     { time: "lunch",           speed: -1, price: -1, taste: -1 }
    }
  },
  picky: {
    label: "까다로운 편식형",
    defaultBias: { speed: -1, price: 0 },
    prefs: {
      "김밥":       { time: "breakfast,lunch", speed: -1, price: -1, taste: 1 },
      "제육볶음":   { time: "lunch,dinner",    speed: 0,  price: -1, taste: -1 },
      "샐러드":     { time: "breakfast,lunch", speed: -1, price: 0,  taste: -1 },
      "라멘":       { time: "lunch,dinner",    speed: 0,  price: 0,  taste: 1 },
      "파스타":     { time: "lunch,dinner",    speed: 1,  price: 1,  taste: 1 },
      "햄버거":     { time: "lunch,dinner",    speed: -1, price: -1, taste: -1 },
      "국밥":       { time: "lunch,dinner",    speed: -1, price: -1, taste: -1 },
      "초밥":       { time: "dinner",          speed: 1,  price: 1,  taste: 1 },
      "쌀국수":     { time: "lunch,dinner",    speed: 0,  price: 0,  taste: -1 },
      "돈까스":     { time: "lunch,dinner",    speed: 0,  price: 0,  taste: 1 },
      "샌드위치":   { time: "breakfast,lunch", speed: -1, price: -1, taste: 1 },
      "비빔밥":     { time: "lunch,dinner",    speed: 0,  price: -1, taste: -1 },
      "마라탕":     { time: "dinner",          speed: 1,  price: 0,  taste: -1 },
      "볶음밥":     { time: "lunch,dinner",    speed: -1, price: -1, taste: 1 },
      "우동":       { time: "lunch,dinner",    speed: -1, price: -1, taste: 1 },
      "스테이크":   { time: "dinner",          speed: 1,  price: 1,  taste: 1 },
      "토스트":     { time: "breakfast",       speed: -1, price: -1, taste: 1 },
      "카레라이스": { time: "lunch,dinner",    speed: -1, price: -1, taste: -1 },
      "칼국수":     { time: "lunch,dinner",    speed: 0,  price: -1, taste: -1 },
      "짜장면":     { time: "lunch,dinner",    speed: -1, price: -1, taste: -1 }
    }
  }
};

function createInitialState(menuNames = DEFAULT_MENU_NAMES) {
  return {
    menus: menuNames.map((name, idx) => ({
      id: idx,
      name,
      time: [1 / 3, 1 / 3, 1 / 3],
      speed: 0.0,
      price: 0.0,
      rMeal: 0.5,
      count: 0
    })),
    totalDecisions: 0,
    historyCounts: {
      speed: { "-1": 1, "1": 1 },
      price: { "-1": 1, "1": 1 }
    },
    pendingPostMealMenuId: null
  };
}

let state = loadState();
let activePresetKey = "student";
let personaData = loadPersonaData();
let sessionExcludedIds = new Set();
let currentRecommendedId = null;

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved ? JSON.parse(saved) : createInitialState();
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadPersonaData() {
  const saved = localStorage.getItem(PERSONA_STORAGE_KEY);
  if (saved) {
    const parsed = JSON.parse(saved);
    state.menus.forEach(m => {
      if (!parsed.prefs[m.name]) {
        parsed.prefs[m.name] = { time: "lunch,dinner", speed: 0, price: 0, taste: 0 };
      }
    });
    return parsed;
  }
  return buildPresetClone("student");
}

function buildPresetClone(key) {
  const preset = PERSONA_PRESETS[key] || PERSONA_PRESETS.student;
  const cloned = {
    defaultBias: { ...preset.defaultBias },
    prefs: JSON.parse(JSON.stringify(preset.prefs))
  };
  state.menus.forEach(m => {
    if (!cloned.prefs[m.name]) {
      cloned.prefs[m.name] = { time: "lunch,dinner", speed: 0, price: 0, taste: 0 };
    }
  });
  return cloned;
}

function savePersonaData() {
  localStorage.setItem(PERSONA_STORAGE_KEY, JSON.stringify(personaData));
}

function getSelectedTags() {
  const getVal = (name) => document.querySelector(`.tag-group[data-tag="${name}"] .tag-btn.active`).dataset.val;
  return {
    time: getVal("time"),
    speed: Number(getVal("speed")),
    challenge: Number(getVal("challenge")),
    price: Number(getVal("price"))
  };
}

// 3.1 베이지안 주변화 기댓값 추론 E[Tag]
function inferContextVector(tags, targetState = state) {
  const inferAxis = (val, counts) => {
    if (val !== 0) return { effectiveVal: val, inferred: false };
    const total = counts["-1"] + counts["1"];
    const pNeg = counts["-1"] / total;
    const pPos = counts["1"] / total;
    const expected = pNeg * (-1) + pPos * (1);
    return { effectiveVal: expected, inferred: true };
  };

  const speedInfo = inferAxis(tags.speed, targetState.historyCounts.speed);
  const priceInfo = inferAxis(tags.price, targetState.historyCounts.price);

  return {
    time: tags.time,
    speed: speedInfo.effectiveVal,
    price: priceInfo.effectiveVal,
    challenge: tags.challenge,
    speedInferred: speedInfo.inferred,
    priceInferred: priceInfo.inferred
  };
}

// 3.3 상황-메뉴 유사도 Sim(φ(s_t), w_i)
function computeSimilarity(ctx, menu) {
  const timeIdx = ctx.time === "breakfast" ? 0 : ctx.time === "lunch" ? 1 : 2;
  const timeSim = menu.time[timeIdx];
  const speedSim = 1 - Math.abs(ctx.speed - menu.speed) / 2;
  const priceSim = 1 - Math.abs(ctx.price - menu.price) / 2;
  return (timeSim + speedSim + priceSim) / 3;
}

// 3.4 행동 가치 함수 Q(s_t, M_i)
function computeQScore(ctx, menu, targetState = state, mode = "full") {
  const sim = computeSimilarity(ctx, menu);
  if (mode === "tag_only") {
    return { total: sim, sim, explorePart: 0 };
  }

  const nTotal = Math.max(targetState.totalDecisions, 1);
  const ucb = Math.sqrt(Math.log(nTotal + 1) / (menu.count + 1));
  const exploitPart = PARAMS.w1 * sim + PARAMS.w2 * menu.rMeal;
  const explorePart = PARAMS.w3 * ctx.challenge * ucb;

  return {
    total: exploitPart + explorePart,
    sim,
    explorePart
  };
}

function recommendNextMenu() {
  const tags = getSelectedTags();
  const ctx = inferContextVector(tags);

  let candidates = state.menus.filter(m => !sessionExcludedIds.has(m.id));
  if (candidates.length === 0) {
    alert("모든 후보 메뉴를 거절하여 제외 목록(E_t)을 초기화합니다.");
    sessionExcludedIds.clear();
    candidates = [...state.menus];
  }

  let bestMenu = null;
  let bestDetail = null;

  for (const m of candidates) {
    const detail = computeQScore(ctx, m);
    if (!bestDetail || detail.total > bestDetail.total) {
      bestMenu = m;
      bestDetail = detail;
    }
  }

  currentRecommendedId = bestMenu.id;
  renderRecommendation(bestMenu, bestDetail, ctx);
  renderLearningTable(ctx);
}

function updateMenuVector(menu, ctx, rate, isPositive) {
  const timeIdx = ctx.time === "breakfast" ? 0 : ctx.time === "lunch" ? 1 : 2;
  const targetTime = [0, 0, 0];
  targetTime[timeIdx] = 1;

  if (isPositive) {
    for (let i = 0; i < 3; i++) {
      menu.time[i] = (1 - rate) * menu.time[i] + rate * targetTime[i];
    }
    menu.speed = clamp((1 - rate) * menu.speed + rate * ctx.speed, -1, 1);
    menu.price = clamp((1 - rate) * menu.price + rate * ctx.price, -1, 1);
  } else {
    menu.time[timeIdx] = Math.max(0.05, menu.time[timeIdx] - rate);
    const sumT = menu.time[0] + menu.time[1] + menu.time[2];
    menu.time = menu.time.map(v => v / sumT);

    menu.speed = clamp(menu.speed - rate * ctx.speed, -1, 1);
    menu.price = clamp(menu.price - rate * ctx.price, -1, 1);
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function handleReject() {
  if (currentRecommendedId === null) return;
  const tags = getSelectedTags();
  const ctx = inferContextVector(tags);
  const menu = state.menus.find(m => m.id === currentRecommendedId);

  sessionExcludedIds.add(menu.id);
  updateMenuVector(menu, ctx, PARAMS.beta, false);
  saveState();

  recommendNextMenu();
}

function handleAccept() {
  if (currentRecommendedId === null) return;
  const tags = getSelectedTags();
  const ctx = inferContextVector(tags);
  const menu = state.menus.find(m => m.id === currentRecommendedId);

  menu.count += 1;
  state.totalDecisions += 1;
  updateMenuVector(menu, ctx, PARAMS.alpha, true);

  if (tags.speed !== 0) state.historyCounts.speed[String(tags.speed)] += 1;
  if (tags.price !== 0) state.historyCounts.price[String(tags.price)] += 1;

  state.pendingPostMealMenuId = menu.id;
  sessionExcludedIds.clear();
  saveState();

  document.getElementById("resultArea").style.display = "none";
  renderPostMealBox();
  renderLearningTable(ctx);
}

function handlePostMeal(rating) {
  const menu = state.menus.find(m => m.id === state.pendingPostMealMenuId);
  if (menu) {
    const normalizedScore = (PARAMS.gamma * rating + 1) / 2;
    const n = Math.max(menu.count, 1);
    menu.rMeal = ((n - 1) * menu.rMeal + normalizedScore) / n;
  }
  state.pendingPostMealMenuId = null;
  saveState();

  renderPostMealBox();
  const ctx = inferContextVector(getSelectedTags());
  renderLearningTable(ctx);
  alert(`"${menu.name}"의 식후 만족도가 반영되었습니다!`);
}

function handleAddMenu() {
  const input = document.getElementById("newMenuNameInput");
  const name = input.value.trim();
  if (!name) return;
  if (state.menus.some(m => m.name === name)) {
    alert("이미 목록에 있는 메뉴입니다.");
    return;
  }

  const nextId = state.menus.reduce((maxId, m) => Math.max(maxId, m.id), -1) + 1;
  state.menus.push({
    id: nextId,
    name,
    time: [1 / 3, 1 / 3, 1 / 3],
    speed: 0.0,
    price: 0.0,
    rMeal: 0.5,
    count: 0
  });

  if (!personaData.prefs[name]) {
    personaData.prefs[name] = { time: "lunch,dinner", speed: 0, price: 0, taste: 0 };
    savePersonaData();
  }

  input.value = "";
  saveState();
  renderLearningTable(inferContextVector(getSelectedTags()));
  renderPersonaTable();
}

// =========================================================================
// 5. 가상 사용자 100끼 시뮬레이션 및 학습 곡선(10구간) 생성기
// =========================================================================
function evaluatePersonaAcceptance(menuName, tags, menuCount) {
  const pref = personaData.prefs[menuName] || { time: "lunch,dinner", speed: 0, price: 0, taste: 0 };
  const bias = personaData.defaultBias || { speed: 0, price: 0 };

  const allowedTimes = pref.time.split(",");
  if (!allowedTimes.includes(tags.time)) {
    return false;
  }

  // '상관없음(0)' 입력 시에도 가상 사용자 머릿속의 기본 성향(defaultBias)이 반영됨
  const trueSpeed = tags.speed !== 0 ? tags.speed : bias.speed * 0.7;
  const truePrice = tags.price !== 0 ? tags.price : bias.price * 0.7;

  let mismatch = 0;
  mismatch += Math.abs(trueSpeed - pref.speed) / 2.2;
  mismatch += Math.abs(truePrice - pref.price) / 2.2;

  // 과거 경험한 불호 메뉴(-1) 거절
  if (menuCount > 0 && pref.taste === -1) {
    mismatch += 0.65;
  }
  // 도전 태그 반영
  if (tags.challenge === -1 && menuCount === 0) {
    mismatch += 0.4;
  }
  if (tags.challenge === 1 && menuCount >= 2) {
    mismatch += 0.45;
  }

  return mismatch <= 0.52;
}

function simulateSingleRun(mode, numMeals = 100) {
  const menuNames = state.menus.map(m => m.name);
  const simState = createInitialState(menuNames);
  const rejectionsPerMeal = [];
  const cumSatCurve = [];
  let totalSatisfaction = 0;

  const bias = personaData.defaultBias || { speed: 0, price: 0 };
  const mealPatterns = [
    { time: "breakfast", speed: -1, challenge: -1, price: -1 },
    { time: "lunch",     speed: bias.speed, challenge: 0, price: bias.price },
    { time: "lunch",     speed: 0,  challenge: 0,  price: 0  }, // 상관없음 (베이지안 추론 테스트)
    { time: "lunch",     speed: 0,  challenge: 1,  price: 0  }, // 새로움 도전 (UCB 탐색 테스트)
    { time: "dinner",    speed: 0,  challenge: 0,  price: 0  },
    { time: "dinner",    speed: bias.speed, challenge: 0, price: bias.price },
    { time: "dinner",    speed: 1,  challenge: 1,  price: 1  }
  ];

  for (let step = 0; step < numMeals; step++) {
    const tags = mealPatterns[Math.floor(Math.random() * mealPatterns.length)];
    const ctx = mode === "full"
      ? inferContextVector(tags, simState)
      : { time: tags.time, speed: tags.speed, price: tags.price, challenge: tags.challenge };

    const excluded = new Set();
    let rejections = 0;
    let chosenMenu = null;

    while (!chosenMenu) {
      let candidates = simState.menus.filter(m => !excluded.has(m.id));
      if (candidates.length === 0) {
        chosenMenu = simState.menus[0];
        break;
      }

      let selected = null;
      if (mode === "random") {
        selected = candidates[Math.floor(Math.random() * candidates.length)];
      } else {
        let bestScore = -Infinity;
        for (const m of candidates) {
          const q = computeQScore(ctx, m, simState, mode);
          if (q.total > bestScore) {
            bestScore = q.total;
            selected = m;
          }
        }
      }

      if (evaluatePersonaAcceptance(selected.name, tags, selected.count)) {
        chosenMenu = selected;
      } else {
        rejections += 1;
        excluded.add(selected.id);
        if (mode !== "random") {
          updateMenuVector(selected, ctx, PARAMS.beta, false);
        }
      }
    }

    chosenMenu.count += 1;
    simState.totalDecisions += 1;
    if (mode !== "random") {
      updateMenuVector(chosenMenu, ctx, PARAMS.alpha, true);
    }
    if (mode === "full") {
      if (tags.speed !== 0) simState.historyCounts.speed[String(tags.speed)] += 1;
      if (tags.price !== 0) simState.historyCounts.price[String(tags.price)] += 1;
    }

    const tasteRating = (personaData.prefs[chosenMenu.name]?.taste ?? 0);
    const normalizedScore = (PARAMS.gamma * tasteRating + 1) / 2;
    chosenMenu.rMeal = ((chosenMenu.count - 1) * chosenMenu.rMeal + normalizedScore) / chosenMenu.count;

    rejectionsPerMeal.push(rejections);
    totalSatisfaction += tasteRating;
    cumSatCurve.push(totalSatisfaction);
  }

  // 10끼 단위(10개 구간) 평균 거절 및 구간 끝 누적 만족도 추출
  const binRejections = [];
  const binSatisfaction = [];
  for (let b = 0; b < 10; b++) {
    const slice = rejectionsPerMeal.slice(b * 10, (b + 1) * 10);
    binRejections.push(slice.reduce((a, c) => a + c, 0) / 10);
    binSatisfaction.push(cumSatCurve[(b + 1) * 10 - 1]);
  }

  const earlyRej = rejectionsPerMeal.slice(0, 20).reduce((a, b) => a + b, 0) / 20;
  const lateRej = rejectionsPerMeal.slice(80, 100).reduce((a, b) => a + b, 0) / 20;
  return { earlyRej, lateRej, totalSatisfaction, binRejections, binSatisfaction };
}

function runSimulationExperiment() {
  const trials = 30;
  const modes = [
    { key: "random", label: "1. Random (무작위 추천)", color: "#868e96", dashed: true },
    { key: "tag_only", label: "2. Tag-Only (태그 학습만)", color: "#1c7ed6", dashed: false },
    { key: "full", label: "3. Full Model (제안 에이전트)", color: "#2b8a3e", dashed: false }
  ];

  const results = modes.map(m => {
    let sumEarly = 0, sumLate = 0, sumSat = 0;
    const sumBinRej = Array(10).fill(0);
    const sumBinSat = Array(10).fill(0);

    for (let t = 0; t < trials; t++) {
      const r = simulateSingleRun(m.key, 100);
      sumEarly += r.earlyRej;
      sumLate += r.lateRej;
      sumSat += r.totalSatisfaction;
      for (let b = 0; b < 10; b++) {
        sumBinRej[b] += r.binRejections[b];
        sumBinSat[b] += r.binSatisfaction[b];
      }
    }

    const avgEarly = sumEarly / trials;
    const avgLate = sumLate / trials;
    const avgSat = sumSat / trials;
    const reduction = avgEarly > 0 ? ((avgEarly - avgLate) / avgEarly) * 100 : 0;

    return {
      ...m,
      avgEarly,
      avgLate,
      reduction,
      avgSat,
      avgBinRej: sumBinRej.map(v => v / trials),
      avgBinSat: sumBinSat.map(v => v / trials)
    };
  });

  document.getElementById("simResultArea").style.display = "block";

  // 표 렌더링
  const tbody = document.getElementById("simResultBody");
  tbody.innerHTML = results.map(r => {
    const isFull = r.key === "full";
    return `
      <tr style="${isFull ? "background:#f0fff4; font-weight:bold;" : ""}">
        <td>${r.label}</td>
        <td>${r.avgEarly.toFixed(2)}회</td>
        <td>${r.avgLate.toFixed(2)}회</td>
        <td>${r.reduction >= 0 ? `-${r.reduction.toFixed(1)}%` : `+${Math.abs(r.reduction).toFixed(1)}%`}</td>
        <td>${r.avgSat >= 0 ? `+${r.avgSat.toFixed(1)}점` : `${r.avgSat.toFixed(1)}점`}</td>
      </tr>
    `;
  }).join("");

  // 고해상도 학습 곡선 그래프 2종 그리기
  const xLabels = ["10", "20", "30", "40", "50", "60", "70", "80", "90", "100끼"];
  drawLineChart("rejectionChart", xLabels, results.map(r => ({
    name: r.key === "random" ? "Random" : r.key === "tag_only" ? "Tag-Only" : "Full Model",
    values: r.avgBinRej,
    color: r.color,
    dashed: r.dashed
  })), "회", true);

  drawLineChart("satisfactionChart", xLabels, results.map(r => ({
    name: r.key === "random" ? "Random" : r.key === "tag_only" ? "Tag-Only" : "Full Model",
    values: r.avgBinSat,
    color: r.color,
    dashed: r.dashed
  })), "점", false);
}

// 고해상도 HTML5 Canvas 라인 차트 렌더러 (Retina DPI 지원)
function drawLineChart(canvasId, xLabels, seriesList, unit, startAtZero) {
  const canvas = document.getElementById(canvasId);
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const width = rect.width || 380;
  const height = 230;

  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, width, height);

  const pad = { top: 32, right: 18, bottom: 32, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allVals = seriesList.flatMap(s => s.values);
  let minVal = startAtZero ? 0 : Math.min(0, ...allVals);
  let maxVal = Math.max(...allVals, 1);
  const range = maxVal - minVal || 1;
  maxVal += range * 0.1;
  if (!startAtZero && minVal < 0) minVal -= range * 0.1;

  const getX = (idx) => pad.left + (idx / (xLabels.length - 1)) * plotW;
  const getY = (val) => pad.top + plotH - ((val - minVal) / (maxVal - minVal)) * plotH;

  // 가로 눈금선 및 Y축 라벨
  ctx.strokeStyle = "#e9ecef";
  ctx.lineWidth = 1;
  ctx.fillStyle = "#666";
  ctx.font = "10px -apple-system, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";

  const gridCount = 4;
  for (let g = 0; g <= gridCount; g++) {
    const v = minVal + ((maxVal - minVal) * g) / gridCount;
    const y = getY(v);
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(width - pad.right, y);
    ctx.stroke();
    ctx.fillText(v.toFixed(startAtZero ? 1 : 0), pad.left - 6, y);
  }

  // X축 라벨
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  xLabels.forEach((lbl, idx) => {
    if (idx % 2 === 1 || idx === 0) {
      ctx.fillText(lbl, getX(idx), height - pad.bottom + 8);
    }
  });

  // 상단 범례(Legend)
  let legendX = pad.left;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = "bold 11px -apple-system, sans-serif";
  seriesList.forEach(s => {
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.5;
    ctx.setLineDash(s.dashed ? [4, 3] : []);
    ctx.beginPath();
    ctx.moveTo(legendX, 14);
    ctx.lineTo(legendX + 16, 14);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#333";
    ctx.fillText(s.name, legendX + 20, 14);
    legendX += ctx.measureText(s.name).width + 34;
  });

  // 데이터 선 및 포인트 그리기
  seriesList.forEach(s => {
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.name === "Full Model" ? 3 : 2;
    ctx.setLineDash(s.dashed ? [5, 4] : []);
    ctx.beginPath();
    s.values.forEach((v, idx) => {
      const x = getX(idx);
      const y = getY(v);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    // 데이터 점
    ctx.fillStyle = s.color;
    s.values.forEach((v, idx) => {
      ctx.beginPath();
      ctx.arc(getX(idx), getY(v), s.name === "Full Model" ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
  });
}

// =========================================================================
// 화면 렌더링 함수들
// =========================================================================
function renderRecommendation(menu, detail, ctx) {
  const area = document.getElementById("resultArea");
  area.style.display = "block";
  document.getElementById("recMenuName").textContent = menu.name;

  const inferNotes = [];
  if (ctx.speedInferred) inferNotes.push(`속도 추론값 E[S]=${ctx.speed.toFixed(2)}`);
  if (ctx.priceInferred) inferNotes.push(`가격 추론값 E[C]=${ctx.price.toFixed(2)}`);
  const inferText = inferNotes.length > 0 ? ` (${inferNotes.join(", ")})` : "";

  document.getElementById("recScoreInfo").textContent =
    `Q점수: ${detail.total.toFixed(3)} = 일치도(${(PARAMS.w1 * detail.sim).toFixed(3)}) + 만족도(${(PARAMS.w2 * menu.rMeal).toFixed(3)}) + 탐색(${detail.explorePart.toFixed(3)})${inferText}`;
}

function renderPostMealBox() {
  const box = document.getElementById("postMealArea");
  if (state.pendingPostMealMenuId === null) {
    box.style.display = "none";
    return;
  }
  const menu = state.menus.find(m => m.id === state.pendingPostMealMenuId);
  if (!menu) {
    box.style.display = "none";
    return;
  }
  box.style.display = "block";
  document.getElementById("postMealMenuName").textContent = menu.name;
}

function renderLearningTable(ctx) {
  const tbody = document.getElementById("learningTableBody");
  const ranked = state.menus
    .map(m => ({ menu: m, score: computeQScore(ctx, m) }))
    .sort((a, b) => b.score.total - a.score.total);

  tbody.innerHTML = ranked.map((item, idx) => {
    const m = item.menu;
    const tStr = `[${m.time.map(v => v.toFixed(2)).join(", ")}]`;
    return `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${m.name}</strong></td>
        <td>${m.count}</td>
        <td>${tStr}</td>
        <td>${m.speed.toFixed(2)}</td>
        <td>${m.price.toFixed(2)}</td>
        <td>${m.rMeal.toFixed(2)}</td>
        <td><strong>${item.score.total.toFixed(3)}</strong></td>
      </tr>
    `;
  }).join("");
}

function renderPersonaTable() {
  const tbody = document.getElementById("personaTableBody");
  tbody.innerHTML = state.menus.map(m => {
    const p = personaData.prefs[m.name] || { time: "lunch,dinner", speed: 0, price: 0, taste: 0 };
    return `
      <tr>
        <td><strong>${m.name}</strong></td>
        <td>
          <select class="persona-sel" data-menu="${m.name}" data-field="time">
            <option value="breakfast" ${p.time === "breakfast" ? "selected" : ""}>아침 전용</option>
            <option value="breakfast,lunch" ${p.time === "breakfast,lunch" ? "selected" : ""}>아침/점심</option>
            <option value="lunch,dinner" ${p.time === "lunch,dinner" ? "selected" : ""}>점심/저녁</option>
            <option value="dinner" ${p.time === "dinner" ? "selected" : ""}>저녁 전용</option>
            <option value="breakfast,lunch,dinner" ${p.time === "breakfast,lunch,dinner" ? "selected" : ""}>모든 시간</option>
          </select>
        </td>
        <td>
          <select class="persona-sel" data-menu="${m.name}" data-field="speed">
            <option value="-1" ${p.speed === -1 ? "selected" : ""}>급함 (-1)</option>
            <option value="0" ${p.speed === 0 ? "selected" : ""}>보통 (0)</option>
            <option value="1" ${p.speed === 1 ? "selected" : ""}>여유 (+1)</option>
          </select>
        </td>
        <td>
          <select class="persona-sel" data-menu="${m.name}" data-field="price">
            <option value="-1" ${p.price === -1 ? "selected" : ""}>저렴 (-1)</option>
            <option value="0" ${p.price === 0 ? "selected" : ""}>보통 (0)</option>
            <option value="1" ${p.price === 1 ? "selected" : ""}>비쌈 (+1)</option>
          </select>
        </td>
        <td>
          <select class="persona-sel" data-menu="${m.name}" data-field="taste">
            <option value="1" ${p.taste === 1 ? "selected" : ""}>😋 좋아함 (+1)</option>
            <option value="0" ${p.taste === 0 ? "selected" : ""}>😐 보통 (0)</option>
            <option value="-1" ${p.taste === -1 ? "selected" : ""}>😞 싫어함 (-1)</option>
          </select>
        </td>
      </tr>
    `;
  }).join("");

  tbody.querySelectorAll("select.persona-sel").forEach(sel => {
    sel.addEventListener("change", (e) => {
      const menuName = e.target.dataset.menu;
      const field = e.target.dataset.field;
      const val = field === "time" ? e.target.value : Number(e.target.value);
      if (!personaData.prefs[menuName]) {
        personaData.prefs[menuName] = { time: "lunch,dinner", speed: 0, price: 0, taste: 0 };
      }
      personaData.prefs[menuName][field] = val;
      savePersonaData();
    });
  });
}

// 초기 이벤트 연결
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".tag-group").forEach(group => {
    group.querySelectorAll(".tag-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        group.querySelectorAll(".tag-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        sessionExcludedIds.clear();
        renderLearningTable(inferContextVector(getSelectedTags()));
      });
    });
  });

  document.getElementById("recommendBtn").addEventListener("click", () => {
    sessionExcludedIds.clear();
    recommendNextMenu();
  });

  document.getElementById("rejectBtn").addEventListener("click", handleReject);
  document.getElementById("acceptBtn").addEventListener("click", handleAccept);
  document.getElementById("addMenuBtn").addEventListener("click", handleAddMenu);

  document.querySelectorAll(".preset-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".preset-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      activePresetKey = btn.dataset.preset;
      personaData = buildPresetClone(activePresetKey);
      savePersonaData();
      renderPersonaTable();
      runSimulationExperiment(); // 프리셋 클릭 즉시 그래프 자동 갱신
    });
  });

  document.getElementById("resetDataBtn").addEventListener("click", () => {
    if (confirm("학습된 모든 메뉴 데이터를 초기 중립 상태로 되돌릴까요?")) {
      state = createInitialState();
      sessionExcludedIds.clear();
      currentRecommendedId = null;
      saveState();
      document.getElementById("resultArea").style.display = "none";
      renderPostMealBox();
      renderLearningTable(inferContextVector(getSelectedTags()));
    }
  });

  document.getElementById("resetPersonaBtn").addEventListener("click", () => {
    localStorage.removeItem(PERSONA_STORAGE_KEY);
    personaData = buildPresetClone(activePresetKey);
    renderPersonaTable();
  });

  document.getElementById("runSimBtn").addEventListener("click", runSimulationExperiment);

  renderPostMealBox();
  renderLearningTable(inferContextVector(getSelectedTags()));
  renderPersonaTable();
});