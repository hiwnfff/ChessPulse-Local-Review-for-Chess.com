import { Chess } from "../lib/chess.js";
import {
  SAMPLE_GAMES,
  parseGamePgn,
  formatClock,
  uciLineToSan,
  getMaterialInfo
} from "./pgn-utils.js";
import {
  CATEGORIES,
  DISPLAY_CATEGORY_ORDER,
  classifyMove,
  evalToNumericCp,
  formatEval,
  summarizePlayerStats
} from "./classifier.js";
import { StockfishEngine } from "./engine.js";
import { analyzePlayerEnginePatterns } from "./cheat-detector.js";
import { ChessBoardUI } from "./board.js";

// ---------- Subtle Web Audio Chess Sounds (no external audio files) ----------
class SoundFX {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }
  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx?.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  play(kind = "move") {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === "capture") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (kind === "check") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.09);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (kind === "blunder") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.16);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    } else {
      osc.type = "sine";
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.exponentialRampToValueAtTime(130, now + 0.055);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.07);
    }
  }
}

// ---------- App State ----------
const state = {
  game: null,           // parsed game from parseGamePgn
  currentPly: 0,        // 0 = starting position, 1..N = after move N
  exploreFen: null,     // non-null when user plays a custom exploration move on the board
  exploreLastMove: null,
  positionEvals: [],    // indexed by ply (0..N), each { depth, nps, bestMove, lines }
  reviews: [],          // indexed by move index (0..N-1), result of classifyMove
  cheatReport: { w: null, b: null },
  selectedCheatColor: "w",
  flipped: false,
  showBestArrow: true,
  reviewDepth: 13,
  liveDepth: 16,
  multiPv: 3,
  analyzing: false,
  cancelToken: 0,
  liveToken: 0,
  autoPlayTimer: null,
  activeTab: "review",
  sourceUrl: null
};

const sounds = new SoundFX();
const reviewEngine = new StockfishEngine();
const liveEngine = new StockfishEngine();

// ---------- DOM References ----------
const $ = (id) => document.getElementById(id);

const els = {
  gameSubtitle: $("gameSubtitle"),
  sampleSelect: $("sampleSelect"),
  btnImportPgn: $("btnImportPgn"),
  btnFlip: $("btnFlip"),
  themeSelect: $("themeSelect"),
  btnSound: $("btnSound"),
  noticeBanner: $("noticeBanner"),
  noticeText: $("noticeText"),
  noticeLink: $("noticeLink"),

  topColorDot: $("topColorDot"),
  topName: $("topName"),
  topElo: $("topElo"),
  topMaterial: $("topMaterial"),
  topAccuracy: $("topAccuracy"),
  topClock: $("topClock"),

  bottomColorDot: $("bottomColorDot"),
  bottomName: $("bottomName"),
  bottomElo: $("bottomElo"),
  bottomMaterial: $("bottomMaterial"),
  bottomAccuracy: $("bottomAccuracy"),
  bottomClock: $("bottomClock"),

  evalBar: $("evalBar"),
  evalBarWhite: $("evalBarWhite"),
  evalLabelTop: $("evalLabelTop"),
  evalLabelBottom: $("evalLabelBottom"),

  btnFirst: $("btnFirst"),
  btnPrev: $("btnPrev"),
  btnPlay: $("btnPlay"),
  btnNext: $("btnNext"),
  btnLast: $("btnLast"),
  depthSlider: $("depthSlider"),
  depthValue: $("depthValue"),
  btnAnalyze: $("btnAnalyze"),
  btnStop: $("btnStop"),

  progressWrap: $("progressWrap"),
  progressText: $("progressText"),
  progressPct: $("progressPct"),
  progressFill: $("progressFill"),

  evalGraph: $("evalGraph"),
  evalGraphMeta: $("evalGraphMeta"),

  coachBadge: $("coachBadge"),
  coachTitle: $("coachTitle"),
  coachEval: $("coachEval"),
  coachDesc: $("coachDesc"),
  exploreBanner: $("exploreBanner"),
  btnResetLine: $("btnResetLine"),

  accWhiteName: $("accWhiteName"),
  accWhiteVal: $("accWhiteVal"),
  accWhiteSub: $("accWhiteSub"),
  accBlackName: $("accBlackName"),
  accBlackVal: $("accBlackVal"),
  accBlackSub: $("accBlackSub"),
  catTable: $("catTable"),
  moveList: $("moveList"),

  liveEngineStatus: $("liveEngineStatus"),
  multiPvSelect: $("multiPvSelect"),
  pvList: $("pvList"),
  liveDepthSlider: $("liveDepthSlider"),
  liveDepthValue: $("liveDepthValue"),
  btnRunLive: $("btnRunLive"),
  btnShowArrow: $("btnShowArrow"),

  cheatEmpty: $("cheatEmpty"),
  cheatContent: $("cheatContent"),
  cheatCardW: $("cheatCardW"),
  cheatCardB: $("cheatCardB"),
  cheatNameW: $("cheatNameW"),
  cheatNameB: $("cheatNameB"),
  cheatScoreW: $("cheatScoreW"),
  cheatScoreB: $("cheatScoreB"),
  cheatTierW: $("cheatTierW"),
  cheatTierB: $("cheatTierB"),
  cheatChart: $("cheatChart"),
  signalList: $("signalList"),
  phaseGrid: $("phaseGrid"),
  flaggedList: $("flaggedList"),

  pgnModal: $("pgnModal"),
  pgnTextarea: $("pgnTextarea"),
  pgnError: $("pgnError"),
  pgnFileInput: $("pgnFileInput"),
  chkAutoAnalyze: $("chkAutoAnalyze"),
  btnCloseModal: $("btnCloseModal"),
  btnCancelModal: $("btnCancelModal"),
  btnLoadPgn: $("btnLoadPgn"),

  btcQrThumb: $("btcQrThumb"),
  btnShowQr: $("btnShowQr"),
  qrModal: $("qrModal"),
  btnCloseQrModal: $("btnCloseQrModal")
};

const board = new ChessBoardUI($("boardContainer"), {
  onUserMove: handleBoardUserMove
});

// ---------- Initialization ----------
function populateSamples() {
  for (const s of SAMPLE_GAMES) {
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = s.label;
    els.sampleSelect.appendChild(opt);
  }
}

function showNotice(text, { isError = false, linkUrl = "", linkText = "" } = {}) {
  els.noticeText.textContent = text;
  els.noticeBanner.classList.toggle("error", isError);
  els.noticeBanner.classList.remove("hidden");
  els.noticeLink.innerHTML = "";
  if (linkUrl) {
    const a = document.createElement("a");
    a.href = linkUrl;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = linkText || "Open game on Chess.com ↗";
    els.noticeLink.appendChild(a);
  }
}

function hideNotice() {
  els.noticeBanner.classList.add("hidden");
}

function pieceMiniUrl(color, type) {
  const name = `${color}${type.toUpperCase()}.svg`;
  if (typeof chrome !== "undefined" && chrome.runtime?.getURL) {
    return chrome.runtime.getURL(`assets/pieces/${name}`);
  }
  return `./assets/pieces/${name}`;
}

// ---------- Game Loading ----------
function loadPgnGame(rawPgn, { autoAnalyze = true, sourceLabel = "", sourceUrl = null } = {}) {
  stopFullReview();
  stopAutoPlay();

  const parsed = parseGamePgn(rawPgn);
  state.game = parsed;
  state.currentPly = 0;
  state.exploreFen = null;
  state.exploreLastMove = null;
  state.positionEvals = new Array(parsed.positions.length).fill(null);
  state.reviews = new Array(parsed.moves.length).fill(null);
  state.cheatReport = { w: null, b: null };
  state.sourceUrl = sourceUrl || parsed.headers.link || null;

  const h = parsed.headers;
  const subParts = [
    `${h.white}${h.whiteElo ? ` (${h.whiteElo})` : ""} vs ${h.black}${h.blackElo ? ` (${h.blackElo})` : ""}`,
    h.result !== "*" ? h.result : null,
    h.timeControl ? h.timeControl : null,
    `${parsed.moves.length} plies`
  ].filter(Boolean);
  els.gameSubtitle.textContent = subParts.join(" • ");

  els.accWhiteName.textContent = h.white;
  els.accBlackName.textContent = h.black;
  els.cheatNameW.textContent = h.white;
  els.cheatNameB.textContent = h.black;

  if (sourceLabel) {
    showNotice(sourceLabel, { linkUrl: state.sourceUrl || "" });
  }

  renderCategoryTable();
  renderMoveList();
  renderCheatTab();
  renderAccuracyCards();
  updateBoardView(false);
  drawEvalGraph();

  if (autoAnalyze) {
    startFullGameReview();
  }
}

// ---------- Rendering: Board, Players, Eval Bar, Coach Card ----------
function getActiveFen() {
  if (state.exploreFen) return state.exploreFen;
  if (!state.game) return new Chess().fen();
  return state.game.positions[state.currentPly] || state.game.initialFen;
}

function updatePlayerBars(fen) {
  if (!state.game) return;
  const h = state.game.headers;
  const mat = getMaterialInfo(fen);
  const wAcc = summarizePlayerStats(state.game.moves, state.reviews, "w").accuracy;
  const bAcc = summarizePlayerStats(state.game.moves, state.reviews, "b").accuracy;

  // Latest clock for each side up to currentPly
  let lastWClk = null;
  let lastBClk = null;
  for (let i = 0; i < state.currentPly && i < state.game.moves.length; i++) {
    const m = state.game.moves[i];
    if (m.clock !== null) {
      if (m.color === "w") lastWClk = m.clock;
      else lastBClk = m.clock;
    }
  }

  const renderMaterial = (el, capturedList, adv, oppColor) => {
    el.innerHTML = "";
    for (const p of capturedList.slice(0, 14)) {
      const img = document.createElement("img");
      img.src = pieceMiniUrl(oppColor, p);
      el.appendChild(img);
    }
    if (adv > 0) {
      const span = document.createElement("span");
      span.style.marginLeft = "4px";
      span.style.fontWeight = "700";
      span.textContent = `+${adv}`;
      el.appendChild(span);
    }
  };

  const assign = (side, isTop) => {
    const isW = side === "w";
    const nameEl = isTop ? els.topName : els.bottomName;
    const eloEl = isTop ? els.topElo : els.bottomElo;
    const dotEl = isTop ? els.topColorDot : els.bottomColorDot;
    const matEl = isTop ? els.topMaterial : els.bottomMaterial;
    const accEl = isTop ? els.topAccuracy : els.bottomAccuracy;
    const clkEl = isTop ? els.topClock : els.bottomClock;

    dotEl.className = `player-color-dot ${side}`;
    nameEl.textContent = isW ? h.white : h.black;
    const elo = isW ? h.whiteElo : h.blackElo;
    eloEl.textContent = elo ? `(${elo})` : "";

    const captured = isW ? mat.capturedByWhite : mat.capturedByBlack;
    const adv = isW ? (mat.diff > 0 ? mat.diff : 0) : (mat.diff < 0 ? -mat.diff : 0);
    renderMaterial(matEl, captured, adv, isW ? "b" : "w");

    const acc = isW ? wAcc : bAcc;
    if (acc !== null) {
      accEl.textContent = `${acc.toFixed(1)}%`;
      accEl.classList.remove("hidden");
    } else {
      accEl.classList.add("hidden");
    }

    const clk = isW ? lastWClk : lastBClk;
    if (state.game.hasClocks && clk !== null) {
      clkEl.textContent = formatClock(clk);
      clkEl.classList.remove("hidden");
    } else {
      clkEl.classList.add("hidden");
    }
  };

  assign(state.flipped ? "w" : "b", true);
  assign(state.flipped ? "b" : "w", false);
}

function updateEvalBar(evObj) {
  let whitePct = 50;
  let label = "0.00";
  let isWhiteWinning = true;

  if (evObj) {
    if (evObj.type === "mate") {
      if (evObj.value === 0) {
        label = "#";
        whitePct = 50;
      } else {
        isWhiteWinning = evObj.value > 0;
        whitePct = isWhiteWinning ? 97 : 3;
        label = `M${Math.abs(evObj.value)}`;
      }
    } else {
      const cp = evObj.value || 0;
      isWhiteWinning = cp >= 0;
      // Smooth tanh visual bar mapping
      whitePct = 50 + 46 * Math.tanh(cp / 450);
      label = formatEval(evObj);
    }
  }

  els.evalBar.classList.toggle("flipped", state.flipped);
  els.evalBarWhite.style.height = `${Math.max(3, Math.min(97, whitePct))}%`;

  const whiteSideLabelEl = state.flipped ? els.evalLabelTop : els.evalLabelBottom;
  const blackSideLabelEl = state.flipped ? els.evalLabelBottom : els.evalLabelTop;

  if (isWhiteWinning) {
    whiteSideLabelEl.textContent = label;
    blackSideLabelEl.textContent = "";
  } else {
    blackSideLabelEl.textContent = label;
    whiteSideLabelEl.textContent = "";
  }
}

function updateBoardView(playSound = false) {
  const fen = getActiveFen();
  const isExploring = Boolean(state.exploreFen);
  const moveObj = !isExploring && state.currentPly > 0 ? state.game?.moves[state.currentPly - 1] : null;
  const rev = !isExploring && state.currentPly > 0 ? state.reviews[state.currentPly - 1] : null;
  const posEval = !isExploring ? state.positionEvals[state.currentPly] : null;

  // Build arrows: show best move arrow (from previous position if player blundered/missed, or current best move)
  const arrows = [];
  if (state.showBestArrow) {
    if (!isExploring && rev && rev.bestMove && !rev.isTop1 && ["miss", "mistake", "blunder", "inaccuracy"].includes(rev.category)) {
      arrows.push({
        from: rev.bestMove.slice(0, 2),
        to: rev.bestMove.slice(2, 4),
        color: "#22c55e",
        opacity: 0.85
      });
    } else if (posEval?.bestMove) {
      arrows.push({
        from: posEval.bestMove.slice(0, 2),
        to: posEval.bestMove.slice(2, 4),
        color: "#22c55e",
        opacity: 0.78
      });
    }
  }

  const lastMove = isExploring
    ? state.exploreLastMove
    : moveObj
      ? { from: moveObj.from, to: moveObj.to }
      : null;

  const badge = !isExploring && rev && moveObj
    ? { square: moveObj.to, symbol: rev.symbol, color: rev.color, label: rev.label }
    : null;

  board.setFlipped(state.flipped);
  board.setState({ fen, lastMove, badge, arrows });

  // Update player strips & eval bar
  updatePlayerBars(fen);
  const topEv = posEval?.lines?.[0]?.eval || rev?.evalAfter || null;
  if (posEval?.lines?.[0]?.mateSide) {
    const ms = posEval.lines[0].mateSide;
    updateEvalBar({ type: "cp", value: ms === "w" ? 9999 : -9999 });
  } else {
    updateEvalBar(topEv);
  }

  // Update coach card
  els.exploreBanner.classList.toggle("hidden", !isExploring);
  if (isExploring) {
    els.coachBadge.style.background = "#f59e0b";
    els.coachBadge.textContent = "↻";
    els.coachTitle.textContent = "Exploring Line";
    els.coachDesc.textContent = "Live Stockfish is analyzing your custom move. Click 'Back to game' to return.";
    els.coachEval.textContent = topEv ? formatEval(topEv) : "...";
  } else if (!moveObj) {
    els.coachBadge.style.background = "#334155";
    els.coachBadge.textContent = "•";
    els.coachTitle.textContent = "Starting Position";
    els.coachEval.textContent = topEv ? formatEval(topEv) : "0.00";
    els.coachDesc.innerHTML = state.reviews.some(Boolean)
      ? "Step through the game using the arrows below or click any move in the list."
      : "Click <strong>Analyze Game</strong> to categorize every move and run engine-use detection locally with Stockfish 19.";
  } else if (rev) {
    els.coachBadge.style.background = rev.color;
    els.coachBadge.textContent = rev.symbol;
    const prefix = `${moveObj.moveNumber}${moveObj.color === "w" ? "." : "..."} ${moveObj.san}`;
    els.coachTitle.textContent = `${prefix} — ${rev.label}`;
    els.coachEval.textContent = moveObj.isCheckmate ? "#" : formatEval(rev.evalAfter);
    const timeNote = moveObj.timeSpent !== null ? ` (${moveObj.timeSpent.toFixed(1)}s)` : "";
    els.coachDesc.textContent = `${rev.explanation}${timeNote}`;
  } else {
    els.coachBadge.style.background = "#475569";
    els.coachBadge.textContent = "•";
    const prefix = `${moveObj.moveNumber}${moveObj.color === "w" ? "." : "..."} ${moveObj.san}`;
    els.coachTitle.textContent = prefix;
    els.coachEval.textContent = posEval?.lines?.[0]?.eval ? formatEval(posEval.lines[0].eval) : "—";
    els.coachDesc.textContent = state.analyzing
      ? "Analyzing this position..."
      : "Not analyzed yet. Click Analyze Game or switch to Engine Lines for instant evaluation.";
  }

  // Highlight active move cell & scroll into view
  document.querySelectorAll(".move-cell.active").forEach((el) => el.classList.remove("active"));
  if (!isExploring && state.currentPly > 0) {
    const activeCell = els.moveList.querySelector(`[data-ply="${state.currentPly}"]`);
    if (activeCell) {
      activeCell.classList.add("active");
      activeCell.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  // Update PV lines from cached analysis if available
  if (posEval?.lines?.length) {
    renderPvLines(fen, posEval);
  }

  // Update eval graph cursor
  drawEvalGraph();

  // Play sound feedback
  if (playSound && moveObj) {
    if (rev?.category === "blunder") sounds.play("blunder");
    else if (moveObj.isCheck) sounds.play("check");
    else if (moveObj.isCapture) sounds.play("capture");
    else sounds.play("move");
  }

  // Trigger live engine analysis on Engine Lines tab OR while exploring off the game
  if (state.activeTab === "engine" || isExploring) {
    triggerLiveAnalysis();
  }
}

function handleBoardUserMove({ from, to, promotion }) {
  const fen = getActiveFen();
  const ch = new Chess(fen);
  const moved = ch.move({ from, to, promotion });
  if (!moved) return;

  // Check if user actually just played the next move in the main game
  if (!state.exploreFen && state.game && state.currentPly < state.game.moves.length) {
    const expected = state.game.moves[state.currentPly];
    if (expected.from === from && expected.to === to && (expected.promotion || null) === (promotion || null)) {
      goToPly(state.currentPly + 1);
      return;
    }
  }

  state.exploreFen = ch.fen();
  state.exploreLastMove = { from, to };
  sounds.play(moved.captured ? "capture" : moved.san.includes("+") ? "check" : "move");
  updateBoardView(false);
}

// ---------- Accuracy & Category Breakdown Table ----------
function renderAccuracyCards() {
  if (!state.game) return;
  const w = summarizePlayerStats(state.game.moves, state.reviews, "w");
  const b = summarizePlayerStats(state.game.moves, state.reviews, "b");

  els.accWhiteVal.textContent = w.accuracy !== null ? `${w.accuracy.toFixed(1)}%` : "—";
  els.accWhiteSub.textContent = w.acpl !== null ? `ACPL: ${w.acpl.toFixed(1)} cp` : "ACPL: —";

  els.accBlackVal.textContent = b.accuracy !== null ? `${b.accuracy.toFixed(1)}%` : "—";
  els.accBlackSub.textContent = b.acpl !== null ? `ACPL: ${b.acpl.toFixed(1)} cp` : "ACPL: —";
}

function renderCategoryTable() {
  // Preserve header row
  const header = els.catTable.firstElementChild;
  els.catTable.innerHTML = "";
  if (header) els.catTable.appendChild(header);

  const wCounts = {};
  const bCounts = {};
  if (state.game) {
    for (let i = 0; i < state.game.moves.length; i++) {
      const r = state.reviews[i];
      if (!r) continue;
      if (state.game.moves[i].color === "w") wCounts[r.category] = (wCounts[r.category] || 0) + 1;
      else bCounts[r.category] = (bCounts[r.category] || 0) + 1;
    }
  }

  for (const key of DISPLAY_CATEGORY_ORDER) {
    const cat = CATEGORIES[key];
    const row = document.createElement("div");
    row.className = "cat-row";
    row.title = `Click to jump to next ${cat.label} move`;
    row.innerHTML = `
      <span><span class="mini-badge" style="background:${cat.color}">${cat.symbol}</span></span>
      <span style="font-weight:600">${cat.label}</span>
      <span class="cat-count" style="color:${wCounts[key] ? cat.color : "var(--text-muted)"}">${wCounts[key] || 0}</span>
      <span class="cat-count" style="color:${bCounts[key] ? cat.color : "var(--text-muted)"}">${bCounts[key] || 0}</span>
    `;
    row.addEventListener("click", () => jumpToNextCategory(key));
    els.catTable.appendChild(row);
  }
}

function jumpToNextCategory(catKey) {
  if (!state.game) return;
  const n = state.game.moves.length;
  for (let offset = 1; offset <= n; offset++) {
    const idx = (state.currentPly + offset - 1) % n;
    if (state.reviews[idx]?.category === catKey) {
      goToPly(idx + 1);
      return;
    }
  }
}

// ---------- Move List ----------
function renderMoveList() {
  els.moveList.innerHTML = "";
  if (!state.game) return;

  const moves = state.game.moves;
  for (let i = 0; i < moves.length; i += 2) {
    const row = document.createElement("div");
    row.className = "move-row";

    const num = document.createElement("div");
    num.className = "move-num";
    num.textContent = `${Math.floor(i / 2) + 1}.`;
    row.appendChild(num);

    for (let side = 0; side < 2; side++) {
      const idx = i + side;
      if (idx >= moves.length) {
        row.appendChild(document.createElement("div"));
        continue;
      }
      const m = moves[idx];
      const rev = state.reviews[idx];

      const cell = document.createElement("div");
      cell.className = "move-cell";
      if (!state.exploreFen && state.currentPly === m.ply) cell.classList.add("active");
      cell.dataset.ply = String(m.ply);

      const left = document.createElement("div");
      left.className = "move-cell-left";
      const sanSpan = document.createElement("span");
      sanSpan.textContent = m.san;
      left.appendChild(sanSpan);

      if (rev) {
        const b = document.createElement("span");
        b.className = "mini-badge";
        b.style.background = rev.color;
        b.title = rev.label;
        b.textContent = rev.symbol;
        left.appendChild(b);
      }

      cell.appendChild(left);

      if (m.timeSpent !== null) {
        const t = document.createElement("span");
        t.className = "move-time";
        t.textContent = `${m.timeSpent < 10 ? m.timeSpent.toFixed(1) : Math.round(m.timeSpent)}s`;
        cell.appendChild(t);
      }

      cell.addEventListener("click", () => goToPly(m.ply));
      row.appendChild(cell);
    }

    els.moveList.appendChild(row);
  }
}

function updateMoveCellBadge(idx) {
  const m = state.game?.moves[idx];
  const rev = state.reviews[idx];
  if (!m || !rev) return;
  const cell = els.moveList.querySelector(`[data-ply="${m.ply}"]`);
  if (!cell) return;
  const left = cell.querySelector(".move-cell-left");
  if (!left) return;
  const old = left.querySelector(".mini-badge");
  if (old) old.remove();
  const b = document.createElement("span");
  b.className = "mini-badge";
  b.style.background = rev.color;
  b.title = rev.label;
  b.textContent = rev.symbol;
  left.appendChild(b);
}

// ---------- Full Game Stockfish Review ----------
async function startFullGameReview() {
  if (!state.game || !state.game.positions.length) return;
  stopFullReview();

  const token = ++state.cancelToken;
  state.analyzing = true;
  const totalPos = state.game.positions.length;
  const depth = state.reviewDepth;

  els.btnAnalyze.disabled = true;
  els.btnStop.classList.remove("hidden");
  els.progressWrap.classList.remove("hidden");
  els.progressFill.style.width = "0%";
  els.progressPct.textContent = "0%";
  els.progressText.textContent = `Initializing Stockfish 19 WASM (depth ${depth})...`;

  try {
    await reviewEngine.init();
    if (token !== state.cancelToken) return;

    for (let ply = 0; ply < totalPos; ply++) {
      if (token !== state.cancelToken) return;

      const fen = state.game.positions[ply];
      const pct = Math.round((ply / totalPos) * 100);
      els.progressText.textContent = `Analyzing position ${ply + 1}/${totalPos} (depth ${depth})...`;
      els.progressPct.textContent = `${pct}%`;
      els.progressFill.style.width = `${pct}%`;

      const res = await reviewEngine.analyzePosition(fen, {
        depth,
        multiPv: 3,
        ChessClass: Chess
      });

      if (token !== state.cancelToken) return;
      state.positionEvals[ply] = res;

      // Once we have eval for ply-1 and ply, classify move ply-1!
      if (ply > 0) {
        const moveIdx = ply - 1;
        const moveObj = state.game.moves[moveIdx];
        const prevRev = moveIdx > 0 ? state.reviews[moveIdx - 1] : null;
        state.reviews[moveIdx] = classifyMove(
          moveObj,
          state.positionEvals[ply - 1],
          state.positionEvals[ply],
          prevRev
        );
        updateMoveCellBadge(moveIdx);
        renderCategoryTable();
        renderAccuracyCards();
      }

      drawEvalGraph();
      if (ply === state.currentPly || ply - 1 === state.currentPly) {
        updateBoardView(false);
      }
    }

    // Complete! Compute engine-use pattern detection reports for both players
    state.cheatReport.w = analyzePlayerEnginePatterns(state.game.moves, state.reviews, "w");
    state.cheatReport.b = analyzePlayerEnginePatterns(state.game.moves, state.reviews, "b");
    renderCheatTab();
    updateBoardView(false);

    els.progressFill.style.width = "100%";
    els.progressPct.textContent = "100%";
    els.progressText.textContent = `Review complete at depth ${depth}.`;
    setTimeout(() => {
      if (!state.analyzing) els.progressWrap.classList.add("hidden");
    }, 2400);
  } catch (err) {
    console.error("Game review error:", err);
    showNotice(`Stockfish review error: ${err.message}`, { isError: true });
    els.progressWrap.classList.add("hidden");
  } finally {
    if (token === state.cancelToken) {
      state.analyzing = false;
      els.btnAnalyze.disabled = false;
      els.btnAnalyze.textContent = "Re-Analyze";
      els.btnStop.classList.add("hidden");
    }
  }
}

function stopFullReview() {
  state.cancelToken++;
  reviewEngine.stop();
  state.analyzing = false;
  els.btnAnalyze.disabled = false;
  els.btnStop.classList.add("hidden");
  els.progressWrap.classList.add("hidden");
}

// ---------- Live Interactive Position Analysis ----------
async function triggerLiveAnalysis() {
  const fen = getActiveFen();
  const token = ++state.liveToken;
  els.liveEngineStatus.textContent = `Searching depth ${state.liveDepth}...`;

  try {
    await liveEngine.init();
    if (token !== state.liveToken) return;

    const result = await liveEngine.analyzePosition(fen, {
      depth: state.liveDepth,
      multiPv: state.multiPv,
      ChessClass: Chess,
      onUpdate: (partial) => {
        if (token !== state.liveToken) return;
        const npsK = partial.nps ? ` • ${(partial.nps / 1000).toFixed(0)} kN/s` : "";
        els.liveEngineStatus.textContent = `Depth ${partial.depth}/${state.liveDepth}${npsK}`;
        renderPvLines(fen, partial);
        if (partial.lines?.[0]?.eval) updateEvalBar(partial.lines[0].eval);
        if (state.showBestArrow && partial.bestMove) {
          board.setArrows([
            {
              from: partial.bestMove.slice(0, 2),
              to: partial.bestMove.slice(2, 4),
              color: "#22c55e",
              opacity: 0.82
            }
          ]);
        }
      }
    });

    if (token !== state.liveToken) return;
    if (!state.exploreFen && state.positionEvals[state.currentPly] === null) {
      state.positionEvals[state.currentPly] = result;
    }
    const npsK = result.nps ? ` • ${(result.nps / 1000).toFixed(0)} kN/s` : "";
    els.liveEngineStatus.textContent = result.isTerminal
      ? "Game Over position"
      : `Depth ${result.depth} complete${npsK}`;
    renderPvLines(fen, result);
  } catch (err) {
    if (token === state.liveToken) {
      els.liveEngineStatus.textContent = `Engine error: ${err.message}`;
    }
  }
}

function renderPvLines(fen, evalResult) {
  els.pvList.innerHTML = "";
  const lines = evalResult?.lines || [];
  if (!lines.length) {
    els.pvList.innerHTML = `<div style="color:var(--text-muted);font-size:12.5px;padding:12px;text-align:center">No engine lines available.</div>`;
    return;
  }

  for (const line of lines) {
    const item = document.createElement("div");
    item.className = "pv-item";

    const scoreEl = document.createElement("div");
    const cp = evalToNumericCp(line.eval);
    scoreEl.className = `pv-score ${cp >= 0 ? "pos" : "neg"}`;
    scoreEl.textContent = formatEval(line.eval);

    const movesEl = document.createElement("div");
    movesEl.className = "pv-moves";
    movesEl.textContent = line.pv?.length
      ? uciLineToSan(fen, line.pv, 10)
      : line.mateSide
        ? "Checkmate"
        : "Draw / Game over";

    item.appendChild(scoreEl);
    item.appendChild(movesEl);
    els.pvList.appendChild(item);
  }
}

// ---------- Evaluation Graph (Canvas) ----------
function drawEvalGraph() {
  const canvas = els.evalGraph;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const w = rect.width;
  const h = rect.height;
  ctx.clearRect(0, 0, w, h);

  // Midline (0.00)
  ctx.fillStyle = "#1c2430";
  ctx.fillRect(0, 0, w, h / 2);
  ctx.fillStyle = "#131922";
  ctx.fillRect(0, h / 2, w, h / 2);
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();

  if (!state.game || state.positionEvals.length < 2) return;
  const n = state.positionEvals.length;
  const xFor = (ply) => (n <= 1 ? 0 : (ply / (n - 1)) * w);
  const yFor = (evObj) => {
    if (!evObj) return h / 2;
    const cp = evalToNumericCp(evObj);
    const norm = Math.tanh(cp / 450); // -1..1
    return h / 2 - norm * (h / 2 - 7);
  };

  const getPlotEval = (ply) => {
    const line0 = state.positionEvals[ply]?.lines?.[0];
    if (!line0?.eval) return null;
    return line0.mateSide
      ? { type: "cp", value: line0.mateSide === "w" ? 9999 : -9999 }
      : line0.eval;
  };

  // Filled white advantage area
  const pts = [];
  for (let ply = 0; ply < n; ply++) {
    const ev = getPlotEval(ply);
    if (!ev) continue;
    pts.push({ ply, x: xFor(ply), y: yFor(ev) });
  }

  if (pts.length >= 2) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, h / 2);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.lineTo(pts[pts.length - 1].x, h / 2);
    ctx.closePath();
    ctx.fillStyle = "rgba(241, 245, 249, 0.25)";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = "#f1f5f9";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Highlight dots for key categories
  for (let i = 0; i < state.reviews.length; i++) {
    const r = state.reviews[i];
    if (!r) continue;
    if (!["brilliant", "great", "miss", "mistake", "blunder"].includes(r.category)) continue;
    const ply = i + 1;
    const ev = getPlotEval(ply);
    if (!ev) continue;
    ctx.beginPath();
    ctx.arc(xFor(ply), yFor(ev), r.category === "blunder" || r.category === "brilliant" ? 4.2 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = r.color;
    ctx.fill();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Current ply vertical cursor
  const cx = xFor(state.currentPly);
  ctx.strokeStyle = "#1baca6";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, h);
  ctx.stroke();

  const curEv = state.positionEvals[state.currentPly]?.lines?.[0]?.eval;
  els.evalGraphMeta.textContent = curEv
    ? `Ply ${state.currentPly}/${n - 1} • ${formatEval(curEv)}`
    : `Ply ${state.currentPly}/${n - 1}`;
}

// ---------- Cheat / Engine Pattern Detector Tab ----------
function renderCheatTab() {
  const repW = state.cheatReport.w;
  const repB = state.cheatReport.b;

  if (!repW && !repB) {
    els.cheatEmpty.classList.remove("hidden");
    els.cheatContent.classList.add("hidden");
    return;
  }

  els.cheatEmpty.classList.add("hidden");
  els.cheatContent.classList.remove("hidden");

  const updateCard = (rep, scoreEl, tierEl, cardEl, isSelected) => {
    cardEl.classList.toggle("active", isSelected);
    if (!rep) return;
    scoreEl.textContent = rep.insufficient ? "—" : `${rep.suspicionScore}/100`;
    scoreEl.style.color = rep.tier.color;
    tierEl.textContent = rep.tier.label;
    tierEl.style.background = `${rep.tier.color}24`;
    tierEl.style.color = rep.tier.color;
  };

  updateCard(repW, els.cheatScoreW, els.cheatTierW, els.cheatCardW, state.selectedCheatColor === "w");
  updateCard(repB, els.cheatScoreB, els.cheatTierB, els.cheatCardB, state.selectedCheatColor === "b");

  const active = state.cheatReport[state.selectedCheatColor];
  if (!active) return;

  // Signal bars
  els.signalList.innerHTML = "";
  for (const sig of active.signals) {
    const color =
      sig.score >= 78 ? "#ef4444" :
      sig.score >= 58 ? "#f97316" :
      sig.score >= 35 ? "#eab308" : "#22c55e";

    const div = document.createElement("div");
    div.className = "signal-item";
    div.innerHTML = `
      <div class="signal-top">
        <span>${sig.name}</span>
        <span style="color:${color}">${sig.value}</span>
      </div>
      <div class="signal-detail">${sig.detail}</div>
      <div class="signal-bar-track">
        <div class="signal-bar-fill" style="width:${sig.score}%;background:${color}"></div>
      </div>
    `;
    els.signalList.appendChild(div);
  }

  // Phase grid
  els.phaseGrid.innerHTML = "";
  for (const [key, label] of [["opening", "Opening"], ["middlegame", "Middle"], ["endgame", "Endgame"]]) {
    const p = active.phaseSummary[key];
    const box = document.createElement("div");
    box.className = "phase-box";
    box.innerHTML = `
      <div class="phase-name">${label}</div>
      <div class="phase-val">${p.accuracy !== null ? `${p.accuracy}%` : "—"}</div>
      <div class="phase-sub">${p.acpl !== null ? `${p.acpl} cp • #1 ${p.top1Rate}%` : "No moves"}</div>
    `;
    els.phaseGrid.appendChild(box);
  }

  // Flagged moves
  els.flaggedList.innerHTML = "";
  if (!active.flaggedMoves.length) {
    els.flaggedList.innerHTML = `<div style="color:var(--text-muted);font-size:12px;padding:8px;text-align:center">No notably suspicious individual moves flagged for this player.</div>`;
  } else {
    for (const fm of active.flaggedMoves) {
      const item = document.createElement("div");
      item.className = "flagged-item";
      const prefix = `${fm.moveNumber}${fm.color === "w" ? "." : "..."} ${fm.san}`;
      const timeStr = fm.timeSpent !== null ? ` • ${fm.timeSpent.toFixed(1)}s` : "";
      item.innerHTML = `
        <div class="flagged-head">
          <span>${prefix}</span>
          <span style="color:#fca5a5;font-size:11.5px">${fm.cpl} cp loss${timeStr}</span>
        </div>
        <div class="flagged-reason">${fm.reasons.join(" • ")}</div>
      `;
      item.addEventListener("click", () => {
        goToPly(fm.ply);
        switchTab("review");
      });
      els.flaggedList.appendChild(item);
    }
  }

  drawCheatChart(active);
}

function drawCheatChart(report) {
  const canvas = els.cheatChart;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const w = rect.width;
  const h = rect.height;
  ctx.clearRect(0, 0, w, h);

  const series = report?.perMoveSeries || [];
  if (!series.length) return;

  const pad = 10;
  const barW = Math.max(3, (w - pad * 2) / series.length - 2);
  const step = (w - pad * 2) / series.length;
  const maxCpl = Math.max(120, ...series.map((s) => Math.min(s.cpl, 350)));

  series.forEach((pt, idx) => {
    const val = Math.min(pt.cpl, 350);
    const barH = pt.cpl === 0 ? 5 : Math.max(5, (val / maxCpl) * (h - 24));
    const x = pad + idx * step;
    const y = h - 14 - barH;

    if (pt.inStreak) {
      ctx.fillStyle = "rgba(239, 68, 68, 0.16)";
      ctx.fillRect(x - 1, 4, step, h - 18);
    }

    ctx.fillStyle = pt.isTop1
      ? (pt.inStreak ? "#ef4444" : "#22c55e")
      : pt.cpl >= 200
        ? "#dc2626"
        : pt.cpl >= 90
          ? "#f59e0b"
          : "#64748b";
    ctx.fillRect(x, y, barW, barH);
  });

  ctx.fillStyle = "rgba(148,163,184,0.85)";
  ctx.font = "10px -apple-system, sans-serif";
  ctx.fillText("Green = #1 match • Red highlight = 6+ #1 streak • Taller = higher CP loss", pad, h - 3);
}

// ---------- Navigation & Tabs ----------
function goToPly(ply) {
  if (!state.game) return;
  const max = state.game.moves.length;
  const clamped = Math.max(0, Math.min(max, ply));
  const changed = clamped !== state.currentPly || Boolean(state.exploreFen);
  state.currentPly = clamped;
  state.exploreFen = null;
  state.exploreLastMove = null;
  updateBoardView(changed && clamped > 0);
}

function toggleAutoPlay() {
  if (state.autoPlayTimer) {
    stopAutoPlay();
    return;
  }
  if (!state.game) return;
  if (state.currentPly >= state.game.moves.length) goToPly(0);
  els.btnPlay.textContent = "⏸";
  state.autoPlayTimer = setInterval(() => {
    if (!state.game || state.currentPly >= state.game.moves.length) {
      stopAutoPlay();
      return;
    }
    goToPly(state.currentPly + 1);
  }, 1100);
}

function stopAutoPlay() {
  if (state.autoPlayTimer) {
    clearInterval(state.autoPlayTimer);
    state.autoPlayTimer = null;
  }
  els.btnPlay.textContent = "▶";
}

function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabName);
  });
  ["review", "engine", "cheat"].forEach((k) => {
    $(`tab-${k}`).classList.toggle("hidden", k !== tabName);
  });

  if (tabName === "engine") {
    triggerLiveAnalysis();
  } else if (tabName === "cheat") {
    // Re-draw chart after becoming visible so canvas gets real layout dimensions
    requestAnimationFrame(() => renderCheatTab());
  }
}

// ---------- Modal Helpers ----------
function openImportModal() {
  els.pgnError.classList.add("hidden");
  els.pgnModal.classList.remove("hidden");
  els.pgnTextarea.focus();
}

function closeImportModal() {
  els.pgnModal.classList.add("hidden");
}

// ---------- Wire Events ----------
function wireEvents() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  els.btnFlip.addEventListener("click", () => {
    state.flipped = !state.flipped;
    updateBoardView(false);
  });

  els.themeSelect.addEventListener("change", () => {
    board.setTheme(els.themeSelect.value);
  });

  els.btnSound.addEventListener("click", () => {
    sounds.enabled = !sounds.enabled;
    els.btnSound.textContent = sounds.enabled ? "🔊" : "🔇";
  });

  els.sampleSelect.addEventListener("change", () => {
    const id = els.sampleSelect.value;
    if (!id) return;
    const sample = SAMPLE_GAMES.find((s) => s.id === id);
    if (sample) {
      loadPgnGame(sample.pgn, {
        autoAnalyze: true,
        sourceLabel: `Loaded sample game: ${sample.label}`
      });
    }
    els.sampleSelect.value = "";
  });

  els.btnFirst.addEventListener("click", () => { stopAutoPlay(); goToPly(0); });
  els.btnPrev.addEventListener("click", () => { stopAutoPlay(); goToPly(state.currentPly - 1); });
  els.btnPlay.addEventListener("click", toggleAutoPlay);
  els.btnNext.addEventListener("click", () => { stopAutoPlay(); goToPly(state.currentPly + 1); });
  els.btnLast.addEventListener("click", () => {
    stopAutoPlay();
    if (state.game) goToPly(state.game.moves.length);
  });

  els.depthSlider.addEventListener("input", () => {
    state.reviewDepth = Number(els.depthSlider.value);
    els.depthValue.textContent = String(state.reviewDepth);
  });

  els.liveDepthSlider.addEventListener("input", () => {
    state.liveDepth = Number(els.liveDepthSlider.value);
    els.liveDepthValue.textContent = String(state.liveDepth);
  });

  els.multiPvSelect.addEventListener("change", () => {
    state.multiPv = Number(els.multiPvSelect.value);
    triggerLiveAnalysis();
  });

  els.btnRunLive.addEventListener("click", () => triggerLiveAnalysis());
  els.btnShowArrow.addEventListener("click", () => {
    state.showBestArrow = !state.showBestArrow;
    els.btnShowArrow.textContent = `Best Arrow: ${state.showBestArrow ? "ON" : "OFF"}`;
    updateBoardView(false);
  });

  els.btnAnalyze.addEventListener("click", () => startFullGameReview());
  els.btnStop.addEventListener("click", () => stopFullReview());
  els.btnResetLine.addEventListener("click", () => goToPly(state.currentPly));

  els.cheatCardW.addEventListener("click", () => {
    state.selectedCheatColor = "w";
    renderCheatTab();
  });
  els.cheatCardB.addEventListener("click", () => {
    state.selectedCheatColor = "b";
    renderCheatTab();
  });

  // Eval graph click to jump
  els.evalGraph.addEventListener("click", (e) => {
    if (!state.game) return;
    const rect = els.evalGraph.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ply = Math.round(ratio * state.game.moves.length);
    stopAutoPlay();
    goToPly(ply);
  });

  // Import modal
  els.btnImportPgn.addEventListener("click", openImportModal);
  els.btnCloseModal.addEventListener("click", closeImportModal);
  els.btnCancelModal.addEventListener("click", closeImportModal);
  els.pgnModal.addEventListener("click", (e) => {
    if (e.target === els.pgnModal) closeImportModal();
  });

  // Support card: copy buttons & BTC QR zoom modal
  document.querySelectorAll(".support-copy-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const value = btn.dataset.copy;
      if (!value) return;
      const orig = btn.textContent;
      try {
        await navigator.clipboard.writeText(value);
      } catch (_) {
        const ta = document.createElement("textarea");
        ta.value = value;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      btn.textContent = "Copied!";
      btn.classList.add("copied");
      setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove("copied");
      }, 1500);
    });
  });

  const openQrModal = () => els.qrModal.classList.remove("hidden");
  const closeQrModal = () => els.qrModal.classList.add("hidden");
  els.btcQrThumb.addEventListener("click", openQrModal);
  els.btnShowQr.addEventListener("click", openQrModal);
  els.btnCloseQrModal.addEventListener("click", closeQrModal);
  els.qrModal.addEventListener("click", (e) => {
    if (e.target === els.qrModal) closeQrModal();
  });

  els.pgnFileInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    els.pgnTextarea.value = text;
    e.target.value = "";
  });

  els.btnLoadPgn.addEventListener("click", () => {
    const raw = els.pgnTextarea.value.trim();
    try {
      loadPgnGame(raw, {
        autoAnalyze: els.chkAutoAnalyze.checked,
        sourceLabel: "Imported custom PGN."
      });
      closeImportModal();
    } catch (err) {
      els.pgnError.textContent = err.message;
      els.pgnError.classList.remove("hidden");
    }
  });

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
    if (e.key === "ArrowRight") { e.preventDefault(); stopAutoPlay(); goToPly(state.currentPly + 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); stopAutoPlay(); goToPly(state.currentPly - 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); stopAutoPlay(); goToPly(0); }
    else if (e.key === "ArrowDown") { e.preventDefault(); stopAutoPlay(); if (state.game) goToPly(state.game.moves.length); }
    else if (e.key === "f" || e.key === "F") { state.flipped = !state.flipped; updateBoardView(false); }
    else if (e.key === " ") { e.preventDefault(); toggleAutoPlay(); }
  });

  window.addEventListener("resize", () => {
    drawEvalGraph();
    if (state.activeTab === "cheat" && state.cheatReport[state.selectedCheatColor]) {
      drawCheatChart(state.cheatReport[state.selectedCheatColor]);
    }
  });
}

// ---------- Startup: Load Pending Chess.com Import or Default Sample ----------
async function boot() {
  populateSamples();
  wireEvents();
  board.setTheme("green");

  const params = new URLSearchParams(window.location.search);
  const importKey = params.get("import");
  const errMsg = params.get("error");

  if (errMsg) {
    showNotice(errMsg, { isError: true });
  }

  if (importKey && typeof chrome !== "undefined" && chrome.storage?.local) {
    try {
      const stored = await chrome.storage.local.get(importKey);
      const payload = stored?.[importKey];
      if (payload?.pgn) {
        const srcText =
          payload.source === "chesscom-api"
            ? `Imported from Chess.com API${payload.gameId ? ` (Game #${payload.gameId})` : ""} — full headers & clocks loaded.`
            : payload.source === "chesscom-board"
              ? `Imported live game directly from Chess.com board${payload.gameId ? ` (#${payload.gameId})` : ""}.`
              : `Imported moves from Chess.com page${payload.gameId ? ` (#${payload.gameId})` : ""}.`;
        loadPgnGame(payload.pgn, {
          autoAnalyze: true,
          sourceLabel: srcText,
          sourceUrl: payload.sourceUrl || null
        });
        return;
      } else if (payload?.error) {
        showNotice(payload.error, { isError: true, linkUrl: payload.sourceUrl || "" });
      }
    } catch (err) {
      showNotice(`Failed to read imported Chess.com game: ${err.message}`, { isError: true });
    }
  }

  // Default fallback so the user immediately sees a rich interactive game
  loadPgnGame(SAMPLE_GAMES[0].pgn, {
    autoAnalyze: false,
    sourceLabel: "Ready! Click 'Analyze Game' to review Morphy's Opera Game, click 'Import PGN', or click the extension icon on any Chess.com game."
  });
}

boot();
