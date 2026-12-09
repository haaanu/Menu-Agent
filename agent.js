// 1. 초기 메뉴 후보군 (중복 '햄버거' 제거 -> '칼국수'로 교체하여 20개 고유 메뉴 구성)
const DEFAULT_MENU_NAMES = [
  "김밥", "제육볶음", "샐러드", "라멘", "파스타",
  "햄버거", "국밥", "초밥", "쌀국수", "돈까스",
  "샌드위치", "비빔밥", "마라탕", "볶음밥", "우동",
  "스테이크", "토스트", "카레라이스", "칼국수", "짜장면"
];

// 하이퍼파라미터 (보고서 3장 수식 기준)
const PARAMS = {
  alpha: 0.25,      // '결정' 시 긍정 학습률 (+α)
  beta: 0.08,       // '다른 메뉴' 시 부정 감점 보폭 (-β)
  w1: 0.5,          // 태그 일치도 가중치
  w2: 0.3,          // 기대 식후 보상 가중치
  w3: 0.2           // 탐색 보너스 가중치
};

const STORAGE_KEY = "cose361_menu_agent_state_v2";
const PERSONA_STORAGE_KEY = "cose361_persona_prefs_v1";

// 가상 사용자 페르소나 기본 정답표 (AI는 이 표를 볼 수 없으며, 오직 수락/거절과 식후 평가만 전달받음)
const DEFAULT_PERSONA_PREFS = {
  "김밥":       { time: "breakfast,lunch", speed: -1, price: -1, taste: 1 },
  "제육볶음":   { time: "lunch,dinner",    speed: 0,  price: -1, taste: 1 },
  "샐러드":     { time: "breakfast,lunch", speed: -1, price: 0,  taste: -1 }, // 조건은 맞으나 먹고 나면 불만족(-1)
  "라멘":       { time: "lunch,dinner",    speed: 0,  price: 0,  taste: 1 },
  "파스타":     { time: "lunch,dinner",    speed: 1,  price: 1,  taste: 1 },
  "햄버거":     { time: "lunch,dinner",    speed: -1, price: -1, taste: 0 },
  "국밥":       { time: "lunch,dinner",    speed: -1, price: -1, taste: 1 },
  "초밥":       { time: "dinner",          speed: 1,  price: 1,  taste: 1 },
  "쌀국수":     { time: "lunch,dinner",    speed: 0,  price: 0,  taste: 1 },
  "돈까스":     { time: "lunch,dinner",    speed: 0,  price: 0,  taste: 1 },
  "샌드위치":   { time: "breakfast,lunch", speed: -1, price: -1, taste: 0 },
  "비빔밥":     { time: "lunch,dinner",    speed: 0,  price: -1, taste: 1 },
  "마라탕":     { time: "dinner",          speed: 1,  price: 0,  taste: -1 }, // 매워서 먹고 나면 불만족(-1)
  "볶음밥":     { time: "lunch,dinner",    speed: -1, price: -1, taste: 0 },
  "우동":       { time: "lunch,dinner",    speed: -1, price: -1, taste: 1 },
  "스테이크":   { time: "dinner",          speed: 1,  price: 1,  taste: 1 },
  "토스트":     { time: "breakfast",       speed: -1, price: -1, taste: 1 },
  "카레라이스": { time: "lunch,dinner",    speed: -1, price: -1, taste: 0 },
  "칼국수":     { time: "lunch,dinner",    speed: 0,  price: -1, taste: 1 },
  "짜장면":     { time: "lunch,dinner",    speed: -1, price: -1, taste: 0 }
};

// 초기 상태 생성 함수 (모든 메뉴가 완전히 동일한 중립 값으로 출발)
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
let personaPrefs = loadPersonaPrefs();
let sessionExcludedIds = new Set();
let currentRecommendedId = null;

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved ? JSON.parse(saved) : createInitialState();
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadPersonaPrefs() {
  const saved = localStorage.getItem(PERSONA_STORAGE_KEY);
  const base = JSON.parse(JSON.stringify(DEFAULT_PERSONA_PREFS));
  if (saved) {
    Object.assign(base, JSON.parse(saved));
  }
  // 새로 추가된 메뉴가 있다면 기본 페르소나 항목 자동 생성
  state.menus.forEach(m => {
    if (!base[m.name]) {
      base[m.name] = { time: "lunch,dinner", speed: 0, price: 0, taste: 0 };
    }
  });
  return base;
}

function savePersonaPrefs() {
  localStorage.setItem(PERSONA_STORAGE_KEY, JSON.stringify(personaPrefs));
}

// 현재 화면에서 선택된 4가지 태그 읽기
function getSelectedTags() {
  const getVal = (name) => document.querySelector(`.tag-group[data-tag="${name}"] .tag-btn.active`).dataset.val;
  return {
    time: getVal("time"),
    speed: Number(getVal("speed")),
    challenge: Number(getVal("challenge")),
    price: Number(getVal("price"))
  };
}

// 3.1 '상관없음(0)' 조건 베이지안 주변화 기댓값 추론 E[Tag]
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

// 태그 일치도 Sim(φ(s_t), w_i) 계산 (0 ~ 1 범위로 정규화)
function computeSimilarity(ctx, menu) {
  const timeIdx = ctx.time === "breakfast" ? 0 : ctx.time === "lunch" ? 1 : 2;
  const timeSim = menu.time[timeIdx];
  const speedSim = 1 - Math.abs(ctx.speed - menu.speed) / 2;
  const priceSim = 1 - Math.abs(ctx.price - menu.price) / 2;
  return (timeSim + speedSim + priceSim) / 3;
}

// 3.3 행동 가치 함수 Q(s_t, M_i) 계산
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

// 합법 행동 집합 M \ E_t 중 최고 점수 메뉴 선택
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

// 벡터 업데이트 도우미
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

// '다른 메뉴' (거절) 처리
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

// '결정' (수락) 처리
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

// '식후 기록' (만족도 업데이트) 처리
function handlePostMeal(rating) {
  const menu = state.menus.find(m => m.id === state.pendingPostMealMenuId);
  if (menu) {
    const normalizedScore = (rating + 1) / 2;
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

// 새 메뉴 직접 추가 기능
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

  if (!personaPrefs[name]) {
    personaPrefs[name] = { time: "lunch,dinner", speed: 0, price: 0, taste: 0 };
    savePersonaPrefs();
  }

  input.value = "";
  saveState();
  renderLearningTable(inferContextVector(getSelectedTags()));
  renderPersonaTable();
}

// =========================================================================
// 5. 가상 사용자 100끼 시뮬레이션 엔진 (Random vs Tag-Only vs Full Model)
// =========================================================================
function evaluatePersonaAcceptance(menuName, tags, menuCount) {
  const pref = personaPrefs[menuName] || { time: "lunch,dinner", speed: 0, price: 0, taste: 0 };
  const allowedTimes = pref.time.split(",");
  if (!allowedTimes.includes(tags.time)) {
    return false; // 시간대가 전혀 맞지 않으면 거절
  }

  // 속도 및 가격 조건 일치도 계산 (관측된 태그 기준)
  let mismatch = 0;
  if (tags.speed !== 0) mismatch += Math.abs(tags.speed - pref.speed) / 2;
  if (tags.price !== 0) mismatch += Math.abs(tags.price - pref.price) / 2;

  // 이미 먹어보고 맛이 불만족(-1)이었던 메뉴는 거절 확률 증가
  if (menuCount > 0 && pref.taste === -1) {
    mismatch += 0.6;
  }
  // 익숙함(-1)을 원할 때 한 번도 안 먹어본 메뉴는 거절 성향
  if (tags.challenge === -1 && menuCount === 0) {
    mismatch += 0.35;
  }
  // 새로움(+1)을 원할 때 이미 많이 먹은 메뉴는 거절 성향
  if (tags.challenge === 1 && menuCount >= 3) {
    mismatch += 0.35;
  }

  // 불일치도가 0.45 이하이면 수락(결정), 크면 거절(다른 메뉴)
  return mismatch <= 0.45;
}

function simulateSingleRun(mode, numMeals = 100) {
  const menuNames = state.menus.map(m => m.name);
  const simState = createInitialState(menuNames);
  const rejectionsPerMeal = [];
  let totalSatisfaction = 0;

  // 현실적인 일상 끼니 패턴 생성기
  const mealPatterns = [
    { time: "breakfast", speed: -1, challenge: -1, price: -1 },
    { time: "lunch",     speed: -1, challenge: 0,  price: -1 },
    { time: "lunch",     speed: 0,  challenge: 0,  price: 0  }, // 상관없음 포함
    { time: "lunch",     speed: 0,  challenge: 1,  price: 0  }, // 새로움 도전
    { time: "dinner",    speed: 0,  challenge: 0,  price: 0  },
    { time: "dinner",    speed: 1,  challenge: 0,  price: 1  },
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
        // 모든 후보를 거절한 경우 가장 조건이 근접한 메뉴 강제 선택
        candidates = [...simState.menus];
        chosenMenu = candidates[0];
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

      const accepted = evaluatePersonaAcceptance(selected.name, tags, selected.count);
      if (accepted) {
        chosenMenu = selected;
      } else {
        rejections += 1;
        excluded.add(selected.id);
        if (mode !== "random") {
          updateMenuVector(selected, ctx, PARAMS.beta, false);
        }
      }
    }

    // 최종 수락 학습 및 식후 만족도 반영
    chosenMenu.count += 1;
    simState.totalDecisions += 1;
    if (mode !== "random") {
      updateMenuVector(chosenMenu, ctx, PARAMS.alpha, true);
    }
    if (mode === "full") {
      if (tags.speed !== 0) simState.historyCounts.speed[String(tags.speed)] += 1;
      if (tags.price !== 0) simState.historyCounts.price[String(tags.price)] += 1;
    }

    const tasteRating = (personaPrefs[chosenMenu.name]?.taste ?? 0);
    const normalizedScore = (tasteRating + 1) / 2;
    chosenMenu.rMeal = ((chosenMenu.count - 1) * chosenMenu.rMeal + normalizedScore) / chosenMenu.count;

    rejectionsPerMeal.push(rejections);
    totalSatisfaction += tasteRating;
  }

  const earlyRej = rejectionsPerMeal.slice(0, 20).reduce((a, b) => a + b, 0) / 20;
  const lateRej = rejectionsPerMeal.slice(80, 100).reduce((a, b) => a + b, 0) / 20;
  return { earlyRej, lateRej, totalSatisfaction };
}

function runSimulationExperiment() {
  const trials = 30;
  const modes = [
    { key: "random", label: "1. Random (무작위 추천)" },
    { key: "tag_only", label: "2. Tag-Only (태그 학습만 적용)" },
    { key: "full", label: "3. Full Model (제안 에이전트)" }
  ];

  const results = modes.map(m => {
    let sumEarly = 0, sumLate = 0, sumSat = 0;
    for (let t = 0; t < trials; t++) {
      const r = simulateSingleRun(m.key, 100);
      sumEarly += r.earlyRej;
      sumLate += r.lateRej;
      sumSat += r.totalSatisfaction;
    }
    const avgEarly = sumEarly / trials;
    const avgLate = sumLate / trials;
    const avgSat = sumSat / trials;
    const reduction = avgEarly > 0 ? ((avgEarly - avgLate) / avgEarly) * 100 : 0;
    return { label: m.label, key: m.key, avgEarly, avgLate, reduction, avgSat };
  });

  document.getElementById("simResultArea").style.display = "block";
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
    const p = personaPrefs[m.name] || { time: "lunch,dinner", speed: 0, price: 0, taste: 0 };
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
      if (!personaPrefs[menuName]) {
        personaPrefs[menuName] = { time: "lunch,dinner", speed: 0, price: 0, taste: 0 };
      }
      personaPrefs[menuName][field] = val;
      savePersonaPrefs();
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
    if (confirm("가상 사용자 페르소나 설정을 기본값으로 되돌릴까요?")) {
      localStorage.removeItem(PERSONA_STORAGE_KEY);
      personaPrefs = loadPersonaPrefs();
      renderPersonaTable();
    }
  });

  document.getElementById("runSimBtn").addEventListener("click", runSimulationExperiment);

  renderPostMealBox();
  renderLearningTable(inferContextVector(getSelectedTags()));
  renderPersonaTable();
});