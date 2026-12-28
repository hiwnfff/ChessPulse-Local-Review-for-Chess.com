// Engine-Use / Suspicious Movement Pattern Detector
// Multi-signal statistical analysis comparing played moves against Stockfish evaluations.
// IMPORTANT: Heuristics flag engine-like patterns for inspection and CANNOT prove cheating.

import { evalToNumericCp, formatEval } from "./classifier.js";

function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function stdDev(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((sum, x) => sum + (x - m) ** 2, 0) / arr.length);
}

function clamp(v, lo = 0, hi = 100) {
  return Math.max(lo, Math.min(hi, v));
}

function getGamePhase(moveNumber, totalMoves) {
  if (moveNumber <= 10) return "opening";
  if (moveNumber >= Math.max(26, Math.floor(totalMoves * 0.68))) return "endgame";
  return "middlegame";
}

function tierFromScore(score) {
  if (score >= 78) return { key: "high", label: "High Engine Similarity", color: "#ef4444" };
  if (score >= 58) return { key: "elevated", label: "Elevated Pattern", color: "#f97316" };
  if (score >= 35) return { key: "moderate", label: "Moderate / Notable", color: "#eab308" };
  return { key: "low", label: "Low (Human-like)", color: "#22c55e" };
}

/**
 * Analyze a single player's moves for engine-like movement patterns.
 */
export function analyzePlayerEnginePatterns(moves, reviews, color) {
  const totalFullMoves = Math.ceil(moves.length / 2);
  const entries = [];

  for (let i = 0; i < moves.length; i++) {
    if (moves[i].color !== color) continue;
    const rev = reviews[i];
    if (!rev) continue;
    entries.push({ move: moves[i], rev, index: i });
  }

  // Filter out book & forced single-legal moves for fair correlation
  const evaluated = entries.filter(
    (e) => e.rev.category !== "book" && e.rev.category !== "forced"
  );

  // Insufficient sample guard
  const sampleSize = evaluated.length;
  const insufficient = sampleSize < 8;

  // 1) Top-1 and Top-3 exact engine match rates
  const top1Hits = evaluated.filter((e) => e.rev.isTop1 || e.rev.rank === 1).length;
  const top3Hits = evaluated.filter(
    (e) => e.rev.isTop1 || (e.rev.rank !== null && e.rev.rank <= 3)
  ).length;
  const top1Rate = sampleSize ? (top1Hits / sampleSize) * 100 : 0;
  const top3Rate = sampleSize ? (top3Hits / sampleSize) * 100 : 0;

  // 2) Centipawn loss stats (ACPL, Median CPL, StdDev)
  const cpls = evaluated.map((e) => e.rev.cpl);
  const acpl = sampleSize ? mean(cpls) : 0;
  const medCpl = sampleSize ? median(cpls) : 0;
  const cplStd = sampleSize ? stdDev(cpls) : 0;

  // Accuracy %
  const avgAcc = sampleSize ? mean(evaluated.map((e) => e.rev.accuracy)) : 0;

  // Blunder/Mistake counts
  const mistakes = evaluated.filter((e) => e.rev.category === "mistake").length;
  const blunders = evaluated.filter((e) => e.rev.category === "blunder").length;
  const misses = evaluated.filter((e) => e.rev.category === "miss").length;
  const majorErrors = mistakes + blunders + misses;

  // 3) Hard / Complex position accuracy
  // Position is "hard/sharp" when engine's #1 beats #2 by >= 60 cp and move has >= 5 legal choices
  // (excluding trivial forced recaptures of the exact square just taken unless it's a sharp non-capture)
  const hardPositions = evaluated.filter(
    (e) => (e.rev.bestGapCp >= 60 || Math.abs(evalToNumericCp(e.rev.evalBefore)) < 250) &&
      e.move.legalMovesCount >= 8 &&
      e.rev.bestGapCp >= 45
  );
  const hardTop1Hits = hardPositions.filter((e) => e.rev.isTop1 || e.rev.rank === 1).length;
  const hardTop1Rate = hardPositions.length ? (hardTop1Hits / hardPositions.length) * 100 : null;

  // Quiet tactical finds: NOT a capture and NOT a check, yet #1 move beats #2 by >= 90 cp!
  const quietCritical = evaluated.filter(
    (e) =>
      !e.move.isCapture &&
      !e.move.isCheck &&
      e.rev.bestGapCp >= 90 &&
      Math.abs(evalToNumericCp(e.rev.evalBefore)) <= 700
  );
  const quietCriticalHits = quietCritical.filter((e) => e.rev.isTop1 || e.rev.rank === 1);

  // 4) Longest exact Top-1 consecutive streak (non-book, non-forced)
  let longestStreak = 0;
  let longestStreakMoves = [];
  let curStreak = [];
  const allStreakIndices = new Set();

  for (const e of evaluated) {
    if (e.rev.isTop1 || e.rev.rank === 1) {
      curStreak.push(e);
      if (curStreak.length > longestStreak) {
        longestStreak = curStreak.length;
        longestStreakMoves = [...curStreak];
      }
    } else {
      if (curStreak.length >= 6) {
        for (const s of curStreak) allStreakIndices.add(s.index);
      }
      curStreak = [];
    }
  }
  if (curStreak.length >= 6) {
    for (const s of curStreak) allStreakIndices.add(s.index);
  }

  // 5) Phase breakdown (Opening / Middlegame / Endgame)
  const phases = { opening: [], middlegame: [], endgame: [] };
  for (const e of evaluated) {
    phases[getGamePhase(e.move.moveNumber, totalFullMoves)].push(e);
  }
  const phaseSummary = {};
  for (const p of ["opening", "middlegame", "endgame"]) {
    const arr = phases[p];
    phaseSummary[p] = {
      count: arr.length,
      accuracy: arr.length ? Math.round(mean(arr.map((e) => e.rev.accuracy)) * 10) / 10 : null,
      acpl: arr.length ? Math.round(mean(arr.map((e) => e.rev.cpl)) * 10) / 10 : null,
      top1Rate: arr.length
        ? Math.round((arr.filter((e) => e.rev.isTop1 || e.rev.rank === 1).length / arr.length) * 1000) / 10
        : null
    };
  }

  // 6) Mid-game accuracy spike ("switch-on" detector: 6-move sliding window jumps dramatically)
  let maxWindowShift = 0;
  let shiftStartMove = null;
  if (evaluated.length >= 10) {
    const winSize = Math.min(6, Math.floor(evaluated.length / 2));
    const earlyCpl = mean(evaluated.slice(0, winSize).map((e) => e.rev.cpl));
    const earlyTop1 = (evaluated.slice(0, winSize).filter((e) => e.rev.isTop1).length / winSize) * 100;
    for (let i = winSize; i <= evaluated.length - winSize; i++) {
      const slice = evaluated.slice(i, i + winSize);
      const sCpl = mean(slice.map((e) => e.rev.cpl));
      const sTop1 = (slice.filter((e) => e.rev.isTop1).length / winSize) * 100;
      const shift = (sTop1 - earlyTop1) * 0.6 + (earlyCpl - sCpl) * 0.4;
      if (sTop1 >= 80 && sCpl <= 12 && shift > maxWindowShift) {
        maxWindowShift = shift;
        shiftStartMove = slice[0].move.moveNumber;
      }
    }
  }

  // 7) Move-time / clock uniformity analysis (when PGN contains [%clk])
  const times = evaluated
    .map((e) => e.move.timeSpent)
    .filter((t) => t !== null && t !== undefined && t >= 0);
  let timeStats = null;
  let timeUniformityScore = null;
  if (times.length >= 8) {
    const tMean = mean(times);
    const tStd = stdDev(times);
    const cv = tMean > 0.5 ? tStd / tMean : 1; // coefficient of variation; very low CV = robotic pacing
    const robotCount = times.filter((t) => t >= 2.5 && t <= 12).length;
    timeStats = {
      count: times.length,
      meanSec: Math.round(tMean * 10) / 10,
      stdSec: Math.round(tStd * 10) / 10,
      cv: Math.round(cv * 100) / 100,
      robotBandPct: Math.round((robotCount / times.length) * 100)
    };
    // Low CV (<0.35) with >= 3s average time is notably uniform (like switching tabs to an engine)
    if (tMean >= 2.5) {
      timeUniformityScore = clamp(((0.62 - cv) / 0.45) * 100);
    } else {
      timeUniformityScore = 0; // ultra-fast bullet premoves aren't uniform engine tabs
    }
  }

  // --- Compute individual signal sub-scores (0..100) ---
  // Top-1 Match Rate signal (humans ~30-55%, strong humans ~55-68%, engines often >72%)
  const top1Score = clamp(((top1Rate - 42) / 42) * 100);

  // ACPL + Median CPL signal (engines typically <12 ACPL & 0 median CPL)
  const acplScore = clamp(((38 - acpl) / 33) * 100);
  const medScore = clamp(((12 - medCpl) / 12) * 100);
  const precisionScore = acplScore * 0.65 + medScore * 0.35;

  // Complexity / Hard-position signal
  const hardScore =
    hardPositions.length >= 4
      ? clamp(((hardTop1Rate - 38) / 45) * 100)
      : clamp(top1Score * 0.6);

  // Streak signal (7+ consecutive exact non-forced #1 moves is rare; 10+ is very rare)
  const streakScore = clamp(((longestStreak - 3) / 7) * 100);

  // Consistency / zero-blunder variance signal
  const zeroErrBonus = sampleSize >= 14 && majorErrors === 0 ? 25 : 0;
  const consistencyScore = clamp(((65 - cplStd) / 55) * 75 + zeroErrBonus);

  // Mid-game shift signal
  const shiftScore = clamp(((maxWindowShift - 18) / 40) * 100);

  // Weighted composite suspicion score (0..100)
  let weights = [
    { w: 0.24, s: top1Score },
    { w: 0.22, s: precisionScore },
    { w: 0.20, s: hardScore },
    { w: 0.14, s: streakScore },
    { w: 0.10, s: consistencyScore },
    { w: 0.10, s: shiftScore }
  ];
  if (timeUniformityScore !== null) {
    weights = [
      { w: 0.20, s: top1Score },
      { w: 0.19, s: precisionScore },
      { w: 0.18, s: hardScore },
      { w: 0.13, s: streakScore },
      { w: 0.08, s: consistencyScore },
      { w: 0.08, s: shiftScore },
      { w: 0.14, s: timeUniformityScore }
    ];
  }

  let composite = weights.reduce((acc, item) => acc + item.w * item.s, 0);

  // Sample-size dampening so tiny 8-12 move games don't explode to 95
  if (sampleSize < 12) composite *= 0.65;
  else if (sampleSize < 18) composite *= 0.85;

  // Extra boost if player had BOTH very high Top-3 (>94%), tiny ACPL (<15), AND zero errors on >= 15 moves
  if (sampleSize >= 15 && top3Rate >= 94 && acpl <= 15 && majorErrors === 0) {
    composite = Math.min(100, composite + 10);
  }

  composite = Math.round(clamp(composite));
  const tier = insufficient
    ? { key: "insufficient", label: "Too Few Moves", color: "#94a3b8" }
    : tierFromScore(composite);

  // --- Flag individual suspicious moves ---
  const flaggedMoves = [];
  for (const e of evaluated) {
    const reasons = [];
    let severity = 0;

    // Quiet non-obvious #1 tactical find
    if (
      !e.move.isCapture &&
      !e.move.isCheck &&
      (e.rev.isTop1 || e.rev.rank === 1) &&
      e.rev.bestGapCp >= 90 &&
      Math.abs(evalToNumericCp(e.rev.evalBefore)) <= 700
    ) {
      reasons.push(`Quiet #1 move (+${(e.rev.bestGapCp / 100).toFixed(2)} over #2)`);
      severity += 2;
    }

    // Part of a long consecutive #1 engine streak (>= 6 moves)
    if (allStreakIndices.has(e.index)) {
      reasons.push(`Part of ${longestStreak >= 6 ? "exact" : ""} Top-1 streak (${longestStreak} max)`);
      severity += 1;
    }

    // Brilliant / Great non-obvious find with tiny clock usage
    if (
      (e.rev.category === "brilliant" || e.rev.category === "great") &&
      e.rev.bestGapCp >= 120
    ) {
      reasons.push(`Only-move tactical find (${formatEval(e.rev.evalAfter)})`);
      severity += 1;
    }

    // Uniform engine-like timing on a complex move
    if (
      timeStats &&
      timeStats.cv < 0.35 &&
      e.move.timeSpent !== null &&
      e.move.timeSpent >= 3 &&
      e.rev.bestGapCp >= 80 &&
      (e.rev.isTop1 || e.rev.rank === 1)
    ) {
      reasons.push(`Uniform pacing (${e.move.timeSpent.toFixed(1)}s on sharp #1 move)`);
      severity += 1;
    }

    if (reasons.length > 0 && severity >= 1) {
      // Avoid flooding the list — keep genuinely interesting moves
      if (severity >= 2 || reasons.some((r) => r.startsWith("Quiet #1") || r.startsWith("Only-move"))) {
        flaggedMoves.push({
          ply: e.move.ply,
          moveNumber: e.move.moveNumber,
          san: e.move.san,
          color: e.move.color,
          cpl: e.rev.cpl,
          timeSpent: e.move.timeSpent,
          severity,
          reasons
        });
      }
    }
  }

  flaggedMoves.sort((a, b) => b.severity - a.severity || a.ply - b.ply);

  // Build readable signal breakdown bars
  const signals = [
    {
      name: "Top-1 Engine Match",
      value: `${top1Rate.toFixed(1)}%`,
      detail: `${top1Hits}/${sampleSize} moves exact #1 (${top3Rate.toFixed(1)}% Top-3)`,
      score: Math.round(top1Score)
    },
    {
      name: "ACPL & Precision",
      value: `${acpl.toFixed(1)} cp`,
      detail: `Median ${medCpl.toFixed(0)} cp • Accuracy ${avgAcc.toFixed(1)}%`,
      score: Math.round(precisionScore)
    },
    {
      name: "Sharp Position Match",
      value: hardTop1Rate !== null ? `${hardTop1Rate.toFixed(1)}%` : "N/A",
      detail:
        hardPositions.length >= 4
          ? `${hardTop1Hits}/${hardPositions.length} complex positions solved #1`
          : `Only ${hardPositions.length} complex positions`,
      score: Math.round(hardScore)
    },
    {
      name: "Exact Top-1 Streak",
      value: `${longestStreak} moves`,
      detail:
        longestStreak >= 6
          ? `Long consecutive run of non-book #1 choices`
          : `Typical streak length`,
      score: Math.round(streakScore)
    },
    {
      name: "Consistency / Variance",
      value: `σ ${cplStd.toFixed(1)}`,
      detail: `${majorErrors} major error${majorErrors === 1 ? "" : "s"} (${mistakes}?, ${blunders}??, ${misses}×)`,
      score: Math.round(consistencyScore)
    },
    {
      name: "Mid-Game Accuracy Shift",
      value: shiftStartMove ? `Move ${shiftStartMove}` : "Stable",
      detail: shiftStartMove
        ? `Sudden rise to >=80% Top-1 & <=12 ACPL detected`
        : `No sharp mid-game jump detected`,
      score: Math.round(shiftScore)
    }
  ];

  if (timeStats) {
    signals.push({
      name: "Move-Time Uniformity",
      value: `CV ${timeStats.cv}`,
      detail: `Avg ${timeStats.meanSec}s ± ${timeStats.stdSec}s (${timeStats.robotBandPct}% in 2.5–12s band)`,
      score: Math.round(timeUniformityScore)
    });
  }

  return {
    color,
    sampleSize,
    insufficient,
    suspicionScore: composite,
    tier,
    top1Rate: Math.round(top1Rate * 10) / 10,
    top3Rate: Math.round(top3Rate * 10) / 10,
    acpl: Math.round(acpl * 10) / 10,
    medianCpl: Math.round(medCpl * 10) / 10,
    cplStd: Math.round(cplStd * 10) / 10,
    accuracy: Math.round(avgAcc * 10) / 10,
    longestStreak,
    quietCriticalCount: quietCriticalHits.length,
    quietCriticalTotal: quietCritical.length,
    shiftStartMove,
    timeStats,
    phaseSummary,
    signals,
    flaggedMoves: flaggedMoves.slice(0, 14),
    perMoveSeries: evaluated.map((e) => ({
      ply: e.move.ply,
      moveNumber: e.move.moveNumber,
      san: e.move.san,
      cpl: e.rev.cpl,
      isTop1: Boolean(e.rev.isTop1 || e.rev.rank === 1),
      inStreak: allStreakIndices.has(e.index),
      timeSpent: e.move.timeSpent
    }))
  };
}
