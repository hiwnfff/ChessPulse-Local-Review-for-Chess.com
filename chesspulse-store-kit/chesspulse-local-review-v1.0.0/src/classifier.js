import { Chess } from "../lib/chess.js";
import { uciToSan } from "./pgn-utils.js";

/**
 * Category metadata (colors, glyph symbols, labels, sort order).
 */
export const CATEGORIES = {
  brilliant: { key: "brilliant", label: "Brilliant", symbol: "!!", color: "#1baca6", bg: "rgba(27, 172, 166, 0.18)" },
  great:     { key: "great",     label: "Great",     symbol: "!",  color: "#5c8bb0", bg: "rgba(92, 139, 176, 0.20)" },
  best:      { key: "best",      label: "Best",      symbol: "★",  color: "#81b64c", bg: "rgba(129, 182, 76, 0.18)" },
  good:      { key: "good",      label: "Good",      symbol: "✓",  color: "#96bc4b", bg: "rgba(150, 188, 75, 0.14)" },
  book:      { key: "book",      label: "Book",      symbol: "📖", color: "#a88865", bg: "rgba(168, 136, 101, 0.18)" },
  inaccuracy:{ key: "inaccuracy",label: "Inaccuracy",symbol: "?!", color: "#f7c045", bg: "rgba(247, 192, 69, 0.16)" },
  miss:      { key: "miss",      label: "Miss",      symbol: "×",  color: "#ee6b4d", bg: "rgba(238, 107, 77, 0.18)" },
  mistake:   { key: "mistake",   label: "Mistake",   symbol: "?",  color: "#e68e32", bg: "rgba(230, 142, 50, 0.18)" },
  blunder:   { key: "blunder",   label: "Blunder",   symbol: "??", color: "#ca3431", bg: "rgba(202, 52, 49, 0.22)" },
  forced:    { key: "forced",    label: "Forced",    symbol: "→",  color: "#94a3b8", bg: "rgba(148, 163, 184, 0.15)" }
};

export const DISPLAY_CATEGORY_ORDER = [
  "brilliant",
  "great",
  "best",
  "good",
  "book",
  "inaccuracy",
  "miss",
  "mistake",
  "blunder"
];

/**
 * Compact opening book built from common ECO lines (normalized board placement + turn).
 */
const BOOK_LINES = [
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7",
  "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 O-O",
  "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O",
  "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3 Bb4",
  "e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5",
  "e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3",
  "e4 e5 Nf3 d6 d4 Bg4 dxe5",
  "e4 e5 f4 exf4 Nf3 g5",
  "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6",
  "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3",
  "e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3",
  "e4 c5 c3 d5 exd5 Qxd5 d4",
  "e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7",
  "e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7",
  "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5",
  "e4 c6 d4 d5 e5 Bf5",
  "e4 d5 exd5 Qxd5 Nc3 Qa5 d4",
  "e4 d6 d4 Nf6 Nc3 g6",
  "e4 g6 d4 Bg7 Nc3 d6",
  "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7",
  "d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4",
  "d4 d5 c4 dxc4 Nf3 Nf6 e3",
  "d4 d5 Nf3 Nf6 Bf4 c5 e3 Nc6",
  "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6",
  "d4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O",
  "d4 Nf6 c4 e6 Nf3 d5 Nc3",
  "d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6",
  "d4 f5 c4 Nf6 g3 e6 Bg2",
  "c4 e5 Nc3 Nf6 Nf3 Nc6 g3",
  "c4 c5 Nc3 Nc6 Nf3 Nf6",
  "Nf3 d5 d4 Nf6 c4 e6",
  "Nf3 d5 g3 Nf6 Bg2 c6",
  "e4 e5 Bc4 Nf6 d3 Nc6"
];

const BOOK_FENS = new Set();
(() => {
  for (const line of BOOK_LINES) {
    const ch = new Chess();
    BOOK_FENS.add(normalizeFenKey(ch.fen()));
    for (const san of line.split(" ")) {
      try {
        ch.move(san);
        BOOK_FENS.add(normalizeFenKey(ch.fen()));
      } catch (_) {
        break;
      }
    }
  }
})();

function normalizeFenKey(fen) {
  const parts = fen.split(" ");
  return `${parts[0]} ${parts[1]}`;
}

export function isBookPosition(fenAfter, ply) {
  if (ply > 20) return false;
  return BOOK_FENS.has(normalizeFenKey(fenAfter));
}

/**
 * Expected Win% (0..100) from centipawn score (Lichess/standard sigmoid).
 */
export function cpToWinPct(cp) {
  if (cp === null || cp === undefined) return 50;
  const clamped = Math.max(-2000, Math.min(2000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/**
 * Normalize an engine eval object { type: 'cp'|'mate', value: number }
 * (already in WHITE perspective) into numeric centipawns for math/sorting.
 */
export function evalToNumericCp(ev) {
  if (!ev) return 0;
  if (ev.type === "mate") {
    if (ev.value === 0) return 0;
    const sign = ev.value > 0 ? 1 : -1;
    return sign * (10000 - Math.min(Math.abs(ev.value), 50) * 10);
  }
  return ev.value ?? 0;
}

/**
 * Format an eval object for display (+1.45, -0.32, M3, -M2, #).
 */
export function formatEval(ev) {
  if (!ev) return "0.00";
  if (ev.type === "mate") {
    if (ev.value === 0) return "Mate";
    return ev.value > 0 ? `M${ev.value}` : `-M${Math.abs(ev.value)}`;
  }
  const pawns = (ev.value / 100).toFixed(2);
  return ev.value > 0 ? `+${pawns}` : pawns;
}

/**
 * Compute per-move Accuracy % (0..100) from Win% loss (>= 0).
 */
export function winPctLossToAccuracy(loss) {
  const safe = Math.max(0, loss);
  const raw = 103.1668 * Math.exp(-0.04354 * safe) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

const PIECE_VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/**
 * Compute material balance from White's perspective using a FEN.
 */
function materialBalance(fen) {
  let score = 0;
  const placement = fen.split(" ")[0];
  for (const ch of placement) {
    const v = PIECE_VAL[ch.toLowerCase()];
    if (!v) continue;
    score += ch === ch.toUpperCase() ? v : -v;
  }
  return score;
}

/**
 * Check if a move looks like a genuine tactical piece sacrifice:
 * Either the moved piece lands on a square where the opponent can capture it for a net material gain
 * (>= 2 points), OR the move leaves another non-pawn piece hanging to capture while the opponent
 * wasn't already facing mate on the spot — and the engine still evaluates it as strong!
 */
function detectPieceSacrifice(move) {
  try {
    const moverColor = move.color;
    const oppColor = moverColor === "w" ? "b" : "w";
    const chAfter = new Chess(move.fenAfter);
    if (chAfter.isCheckmate()) {
      // Checkmating sacrifices (like Qb8+ Nxb8 Rd8#) are checked via check/eval too
      return false;
    }

    const matBefore = materialBalance(move.fenBefore) * (moverColor === "w" ? 1 : -1);
    const matAfter = materialBalance(move.fenAfter) * (moverColor === "w" ? 1 : -1);
    const immediateGain = matAfter - matBefore; // positive if we captured something

    // If the player moved into a lower-value attacker or captured a lesser piece/pawn on a defended square
    const oppMoves = chAfter.moves({ verbose: true });
    const movedPieceVal = PIECE_VAL[move.piece] || 0;

    // 1) Did we place a minor/major piece (N,B,R,Q) where it can be captured profitably?
    if (movedPieceVal >= 3) {
      const attackers = oppMoves.filter((m) => m.to === move.to && m.captured);
      if (attackers.length > 0) {
        // Estimate best immediate recapture outcome for opponent
        const minAttackerVal = Math.min(...attackers.map((a) => PIECE_VAL[a.piece] || 10));
        // Net sacrifice if opponent grabs it (checking whether we can recapture back)
        let weCanRecapture = false;
        const testCap = new Chess(move.fenAfter);
        const weakestAttacker = attackers.find((a) => (PIECE_VAL[a.piece] || 10) === minAttackerVal);
        if (weakestAttacker) {
          testCap.move(weakestAttacker);
          weCanRecapture = testCap.moves({ verbose: true }).some((rm) => rm.to === move.to && rm.captured);
        }
        // True piece sacrifice if:
        // - undefended piece captured for free (net >= 3), OR
        // - captured by a pawn/lesser piece so we lose >= 2 points net even after recapture (exchange/queen sac!)
        const netLossIfTaken = weCanRecapture
          ? movedPieceVal - minAttackerVal - Math.max(0, immediateGain)
          : movedPieceVal - Math.max(0, immediateGain);
        if (netLossIfTaken >= 2) {
          return true;
        }
      }
    }

    // 2) Did we sacrifice a piece by moving something else and leaving a Queen/Rook/Bishop/Knight hanging?
    if (move.captured === null || (PIECE_VAL[move.captured] || 0) <= 1) {
      const captureTargets = oppMoves.filter(
        (m) => m.captured && (PIECE_VAL[m.captured] || 0) >= 3 && m.to !== move.to
      );
      for (const cap of captureTargets) {
        const capVal = PIECE_VAL[cap.captured];
        // Check that piece was NOT already hanging before our move (so it's an intentional sacrifice, not ignoring an old threat)
        const chBefore = new Chess(move.fenBefore);
        const wasAttackedBefore =
          chBefore.isAttacked(cap.to, oppColor);
        const testAfter = new Chess(move.fenAfter);
        testAfter.move(cap);
        const recapturable = testAfter.moves({ verbose: true }).some((rm) => rm.to === cap.to && rm.captured);
        if (!recapturable && capVal >= 3 && (!wasAttackedBefore || move.isCheck)) {
          return true;
        }
      }
    }

    // 3) Checkmating deflection/clearance capture sacrifice (like Morphy's 16. Qb8+!! Nxb8 17. Rd8#)
    // Captured a lesser piece or moved Queen/Rook to defended square
    if (movedPieceVal >= 5 && immediateGain <= 3) {
      const attackers = oppMoves.filter((m) => m.to === move.to && m.captured);
      if (attackers.length > 0 && move.isCheck) return true;
    }

    return false;
  } catch (_) {
    return false;
  }
}

/**
 * Classify a single played move given Stockfish MultiPV evaluation before and after.
 *
 * evalBefore: { lines: [{ uci, eval: {type,value}, pv }], bestMove, depth } (White perspective)
 * evalAfter:  { lines: [{ uci, eval: {type,value}, pv }], bestMove, depth } (White perspective)
 * prevMoveMeta: optional previous move's classification object (for Miss detection)
 */
export function classifyMove(move, evalBefore, evalAfter, prevMoveMeta = null) {
  const isWhite = move.color === "w";
  const sign = isWhite ? 1 : -1;

  // Book move (opening theory within first 10 full moves)
  if (isBookPosition(move.fenAfter, move.ply)) {
    const winBefore = cpToWinPct(evalToNumericCp(evalBefore?.lines?.[0]?.eval) * sign);
    const winAfter = cpToWinPct(evalToNumericCp(evalAfter?.lines?.[0]?.eval) * sign);
    return {
      category: "book",
      ...CATEGORIES.book,
      cpl: 0,
      winLoss: Math.max(0, winBefore - winAfter),
      accuracy: 100,
      rank: 1,
      bestMove: evalBefore?.bestMove || move.uci,
      bestSan: uciToSan(move.fenBefore, evalBefore?.bestMove || move.uci),
      bestGapCp: 0,
      evalBefore: evalBefore?.lines?.[0]?.eval || { type: "cp", value: 0 },
      evalAfter: evalAfter?.lines?.[0]?.eval || { type: "cp", value: 0 },
      explanation: `${move.san} is a known book opening move.`
    };
  }

  // Only 1 legal move -> Forced
  if (move.legalMovesCount === 1) {
    return {
      category: "forced",
      ...CATEGORIES.forced,
      cpl: 0,
      winLoss: 0,
      accuracy: 100,
      rank: 1,
      bestMove: move.uci,
      bestSan: move.san,
      bestGapCp: 0,
      evalBefore: evalBefore?.lines?.[0]?.eval || { type: "cp", value: 0 },
      evalAfter: evalAfter?.lines?.[0]?.eval || { type: "cp", value: 0 },
      explanation: `${move.san} was the only legal move.`
    };
  }

  const linesBefore = evalBefore?.lines || [];
  const top1 = linesBefore[0];
  const top2 = linesBefore[1];

  const bestEvWhite = top1?.eval || { type: "cp", value: 0 };
  const afterEvWhite = evalAfter?.lines?.[0]?.eval || { type: "cp", value: 0 };

  // Handle exact checkmate delivered by played move
  const bestCpMover = evalToNumericCp(bestEvWhite) * sign;
  const afterCpMover = move.isCheckmate ? 9999 : evalToNumericCp(afterEvWhite) * sign;

  const isTop1 = top1?.uci === move.uci || move.isCheckmate;
  const rankIdx = linesBefore.findIndex((l) => l.uci === move.uci);
  const rank = move.isCheckmate ? 1 : rankIdx >= 0 ? rankIdx + 1 : null;

  // If the move IS #1, its effective loss is 0 (avoids depth-jitter penalizing the actual best move!)
  const rawCpl = isTop1 ? 0 : Math.max(0, Math.round(bestCpMover - afterCpMover));
  const cpl = Math.min(rawCpl, 1500);

  const winBest = cpToWinPct(bestCpMover);
  const winAfter = cpToWinPct(afterCpMover);
  const winLoss = isTop1 ? 0 : Math.max(0, winBest - winAfter);
  const accuracy = isTop1 ? 100 : winPctLossToAccuracy(winLoss);

  // Gap between #1 and #2 engine moves (from mover's perspective)
  const secondCpMover = top2 ? evalToNumericCp(top2.eval) * sign : bestCpMover - 300;
  const bestGapCp = Math.max(0, Math.round(bestCpMover - secondCpMover));
  const bestGapWin = Math.max(0, cpToWinPct(bestCpMover) - cpToWinPct(secondCpMover));

  const bestMoveUci = top1?.uci || move.uci;
  const bestSan = uciToSan(move.fenBefore, bestMoveUci);

  const missedMate =
    bestEvWhite.type === "mate" &&
    bestEvWhite.value * sign > 0 &&
    !(afterEvWhite.type === "mate" && afterEvWhite.value * sign > 0) &&
    !move.isCheckmate;

  const blunderedIntoMate =
    !(bestEvWhite.type === "mate" && bestEvWhite.value * sign < 0) &&
    afterEvWhite.type === "mate" &&
    afterEvWhite.value * sign < 0;

  const oppJustBlundered =
    prevMoveMeta &&
    (prevMoveMeta.category === "blunder" ||
      prevMoveMeta.category === "mistake" ||
      prevMoveMeta.category === "miss") &&
    prevMoveMeta.winLoss >= 10;

  let category = "good";
  let explanation = "";

  // 1) Brilliant (!!): Tactical piece sacrifice that is #1 or near-best and stays solid/winning
  const isSacrifice =
    (isTop1 || cpl <= 25 || winLoss <= 2.2) &&
    bestCpMover >= -80 &&
    afterCpMover >= -50 &&
    (bestCpMover <= 1200 || (bestEvWhite.type === "mate" && bestEvWhite.value * sign > 0)) &&
    (move.isCheckmate || detectPieceSacrifice(move));

  // Avoid flagging trivial +10 vs +10 sacrifices as brilliant unless it's a forced mate or huge only-move
  const brilliantQualifies =
    isSacrifice &&
    (move.isCheckmate ||
      bestEvWhite.type === "mate" ||
      bestCpMover < 750 ||
      bestGapCp >= 100);

  if (brilliantQualifies && !blunderedIntoMate) {
    category = "brilliant";
    explanation = `Brilliant sacrifice! ${move.san} offers material while keeping ${formatEval(afterEvWhite)} on the board.`;
  }
  // 2) Great (!): Unique critical move where #2 is significantly worse
  else if (
    isTop1 &&
    !blunderedIntoMate &&
    ((bestGapWin >= 12 && bestGapCp >= 100) || (bestGapCp >= 160 && Math.abs(bestCpMover) < 900) ||
      (bestEvWhite.type === "mate" && bestEvWhite.value * sign > 0 && top2 && !(top2.eval.type === "mate" && top2.eval.value * sign > 0)))
  ) {
    category = "great";
    const gapText = top2 ? ` (${formatEval(top2.eval)} for #2 ${uciToSan(move.fenBefore, top2.uci)})` : "";
    explanation = `Great find! ${move.san} was the only move maintaining the position${gapText}.`;
  }
  // 3) Best (★): Engine's top move (or virtually equal)
  else if (isTop1 || (cpl <= 12 && winLoss <= 1.5)) {
    category = "best";
    explanation = `${move.san} is Stockfish's best move (${formatEval(afterEvWhite)}).`;
  }
  // 4) Blunder into mate or huge win% collapse
  else if (blunderedIntoMate) {
    category = "blunder";
    const mNum = Math.abs(afterEvWhite.value);
    explanation = `Blunder! ${move.san} allows forced checkmate in ${mNum}. Best was ${bestSan}.`;
  }
  // 5) Miss (×): Failed to punish an opponent error OR missed a forced mate / huge tactical win
  else if (
    missedMate ||
    (winLoss >= 11 && oppJustBlundered && bestCpMover >= 150) ||
    (winLoss >= 12 && bestCpMover >= 250 && afterCpMover <= 120)
  ) {
    category = "miss";
    if (missedMate) {
      const mNum = Math.abs(bestEvWhite.value);
      explanation = `Missed win! ${bestSan} led to forced mate in ${mNum}.`;
    } else {
      explanation = `Miss! ${bestSan} was much stronger (${formatEval(bestEvWhite)} instead of ${formatEval(afterEvWhite)}).`;
    }
  }
  // 6) Blunder (??)
  else if (winLoss >= 20 || (cpl >= 220 && winLoss >= 12)) {
    category = "blunder";
    explanation = `Blunder! ${move.san} drops ${formatEval(bestEvWhite)} down to ${formatEval(afterEvWhite)}. Better was ${bestSan}.`;
  }
  // 7) Mistake (?)
  else if (winLoss >= 10 || (cpl >= 100 && winLoss >= 6)) {
    category = "mistake";
    explanation = `Mistake. Best was ${bestSan} (${formatEval(bestEvWhite)}), played ${move.san} (${formatEval(afterEvWhite)}).`;
  }
  // 8) Inaccuracy (?!)
  else if (winLoss >= 5 || cpl >= 48) {
    category = "inaccuracy";
    explanation = `Inaccuracy. ${bestSan} (${formatEval(bestEvWhite)}) was slightly sharper.`;
  }
  // 9) Good (✓)
  else {
    category = "good";
    explanation = `${move.san} is a solid move (best was ${bestSan}).`;
  }

  return {
    category,
    ...CATEGORIES[category],
    cpl,
    winLoss,
    accuracy,
    rank,
    isTop1,
    bestMove: bestMoveUci,
    bestSan,
    bestGapCp,
    bestGapWin,
    evalBefore: bestEvWhite,
    evalAfter: afterEvWhite,
    explanation
  };
}

/**
 * Aggregate per-player stats (accuracy, ACPL, category counts, rating-style label).
 */
export function summarizePlayerStats(moves, reviews, color) {
  const counts = {};
  for (const k of Object.keys(CATEGORIES)) counts[k] = 0;

  const accuracies = [];
  const cpls = [];

  for (let i = 0; i < moves.length; i++) {
    if (moves[i].color !== color) continue;
    const rev = reviews[i];
    if (!rev) continue;
    counts[rev.category] = (counts[rev.category] || 0) + 1;
    if (rev.category !== "forced") {
      accuracies.push(rev.accuracy);
      if (rev.category !== "book") cpls.push(rev.cpl);
    }
  }

  const avgAccuracy =
    accuracies.length > 0
      ? accuracies.reduce((a, b) => a + b, 0) / accuracies.length
      : null;

  // Volatility-weighted accuracy blend (closer to standard chess review tools)
  const acpl =
    cpls.length > 0
      ? cpls.reduce((a, b) => a + b, 0) / cpls.length
      : null;

  return {
    counts,
    accuracy: avgAccuracy !== null ? Math.round(avgAccuracy * 10) / 10 : null,
    acpl: acpl !== null ? Math.round(acpl * 10) / 10 : null,
    moveCount: accuracies.length
  };
}
