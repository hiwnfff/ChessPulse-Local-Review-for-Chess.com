import { Chess } from "../lib/chess.js";

/**
 * Sample games built right in so users can immediately test Brilliant/Great/Miss/Blunder
 * categorization and engine-pattern detection even without opening Chess.com.
 */
export const SAMPLE_GAMES = [
  {
    id: "opera",
    label: "Morphy's Opera Game (1858) — Classic Sacrifices",
    pgn: `[Event "Paris Opera"]
[Site "Paris FRA"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[WhiteElo "2550"]
[BlackElo "1800"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`
  },
  {
    id: "evergreen",
    label: "Anderssen's Immortal Game (1851) — Wild Tactics",
    pgn: `[Event "London"]
[Site "London ENG"]
[Date "1851.06.21"]
[White "Adolf Anderssen"]
[Black "Lionel Kieseritzky"]
[WhiteElo "2500"]
[BlackElo "2400"]
[Result "1-0"]

1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5
8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8
15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6
21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7# 1-0`
  },
  {
    id: "tactical-swing",
    label: "Rapid Game w/ Clocks — Missed Wins & Engine-Shift Demo",
    pgn: `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.12.20"]
[White "PlayerOne"]
[Black "PrecisionBot_Demo"]
[WhiteElo "1420"]
[BlackElo "1455"]
[TimeControl "600+0"]
[Result "0-1"]

1. e4 {[%clk 0:09:57.2]} 1... e5 {[%clk 0:09:54.8]}
2. Nf3 {[%clk 0:09:54.1]} 2... Nc6 {[%clk 0:09:50.2]}
3. Bc4 {[%clk 0:09:50.6]} 3... Nf6 {[%clk 0:09:44.9]}
4. d3 {[%clk 0:09:45.4]} 4... Bc5 {[%clk 0:09:38.5]}
5. c3 {[%clk 0:09:39.0]} 5... d6 {[%clk 0:09:31.2]}
6. O-O {[%clk 0:09:34.8]} 6... O-O {[%clk 0:09:24.8]}
7. h3 {[%clk 0:09:25.1]} 7... h6 {[%clk 0:09:16.9]}
8. Re1 {[%clk 0:09:18.0]} 8... a6 {[%clk 0:09:09.1]}
9. Bb3 {[%clk 0:09:10.3]} 9... Ba7 {[%clk 0:09:02.6]}
10. Nbd2 {[%clk 0:09:01.0]} 10... Re8 {[%clk 0:08:56.4]}
11. Nf1 {[%clk 0:08:51.8]} 11... Be6 {[%clk 0:08:50.1]}
12. Ng3 {[%clk 0:08:40.2]} 12... d5 {[%clk 0:08:43.9]}
13. exd5 {[%clk 0:08:28.5]} 13... Bxd5 {[%clk 0:08:37.6]}
14. Bxd5 {[%clk 0:08:19.2]} 14... Qxd5 {[%clk 0:08:31.4]}
15. Qe2 {[%clk 0:08:06.1]} 15... Rad8 {[%clk 0:08:25.0]}
16. Rd1 {[%clk 0:07:52.7]} 16... e4 {[%clk 0:08:18.8]}
17. Ne1 {[%clk 0:07:35.0]} 17... exd3 {[%clk 0:08:12.5]}
18. Qf1 {[%clk 0:07:12.4]} 18... Ne5 {[%clk 0:08:06.1]}
19. Bf4 {[%clk 0:06:58.3]} 19... Ne4 {[%clk 0:07:59.9]}
20. Nxe4 {[%clk 0:06:40.2]} 20... Qxe4 {[%clk 0:07:53.7]}
21. Bxe5 {[%clk 0:06:28.9]} 21... Rxe5 {[%clk 0:07:47.5]}
22. Nxd3 {[%clk 0:06:12.0]} 22... Red5 {[%clk 0:07:41.3]}
23. Nb4 {[%clk 0:05:51.4]} 23... Rd2 {[%clk 0:07:35.0]}
24. Rxd2 {[%clk 0:05:38.1]} 24... Rxd2 {[%clk 0:07:28.9]}
25. Re1 {[%clk 0:05:19.0]} 25... Qf5 {[%clk 0:07:22.6]}
26. Re2 {[%clk 0:05:01.2]} 26... Bxf2+ {[%clk 0:07:16.4]}
27. Rxf2 {[%clk 0:04:49.5]} 27... Qxf2+ {[%clk 0:07:10.2]}
28. Qxf2 {[%clk 0:04:42.8]} 28... Rxf2 {[%clk 0:07:04.1]}
29. Kxf2 {[%clk 0:04:39.1]} 0-1`
  }
];

/**
 * Parse a clock annotation like "0:09:57.2" or "1:02:03" into seconds.
 */
export function parseClockSeconds(str) {
  if (!str) return null;
  const parts = str.trim().split(":").map(Number);
  if (parts.some((n) => Number.isNaN(n))) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return null;
}

/**
 * Parse TimeControl header like "600+0" or "180+2" -> { base, increment }.
 */
export function parseTimeControl(tc) {
  if (!tc || tc === "-" || tc === "?") return { base: null, increment: 0 };
  const m = String(tc).match(/^(\d+)(?:\+(\d+))?$/);
  if (!m) return { base: null, increment: 0 };
  return { base: Number(m[1]), increment: m[2] ? Number(m[2]) : 0 };
}

/**
 * Format seconds nicely as "M:SS" or "H:MM:SS".
 */
export function formatClock(sec) {
  if (sec === null || sec === undefined || Number.isNaN(sec)) return "";
  const clamped = Math.max(0, sec);
  const s = Math.floor(clamped);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  if (clamped < 10) return `${m}:${String(rem).padStart(2, "0")}.${Math.floor((clamped - s) * 10)}`;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

/**
 * Parse PGN safely and extract full history: headers, FENs, moves, UCI, clocks, move times.
 */
export function parseGamePgn(rawPgn) {
  if (!rawPgn || typeof rawPgn !== "string") {
    throw new Error("Empty PGN input.");
  }

  let cleaned = rawPgn
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .trim();

  // Extract headers manually so weird extra headers never trip anything up
  const headers = {};
  const headerRegex = /^\[([A-Za-z0-9_]+)\s+"((?:\\.|[^"\\])*)"\]\s*$/gm;
  let hm;
  while ((hm = headerRegex.exec(cleaned)) !== null) {
    headers[hm[1]] = hm[2].replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }

  // Try full chess.js PGN load first
  const chess = new Chess();
  let loaded = false;
  try {
    chess.loadPgn(cleaned, { strict: false });
    loaded = true;
  } catch (_) {
    loaded = false;
  }

  // Fallback: strip comments/variations/NAGs and feed tokens one by one
  if (!loaded || chess.history().length === 0) {
    const body = cleaned
      .replace(/^\[[^\]]*\]\s*$/gm, " ")
      .replace(/\{[^}]*\}/g, " ")
      .replace(/;[^\n]*/g, " ")
      .replace(/\([^)]*\)/g, " ")
      .replace(/\$\d+/g, " ")
      .replace(/\b(1-0|0-1|1\/2-1\/2|\*)\b/g, " ");

    const tokens = body
      .replace(/\d+\.(\.\.)?/g, " ")
      .split(/\s+/)
      .map((t) => t.replace(/[!?]+$/, "").replace(/^0-0-0/, "O-O-O").replace(/^0-0/, "O-O"))
      .filter(Boolean);

    const startFen = headers.FEN || undefined;
    const retry = new Chess(startFen);
    for (const tok of tokens) {
      try {
        retry.move(tok, { strict: false });
      } catch (_) {
        // Stop cleanly at first unparseable trailing token if we already have moves
        if (retry.history().length > 0) break;
      }
    }
    if (retry.history().length === 0) {
      throw new Error("Could not parse any valid chess moves from the PGN.");
    }
    chess.loadPgn(retry.pgn());
  }

  // Extract comments/clock annotations aligned to plies from raw PGN
  const clockByPly = extractClocksFromPgnBody(cleaned);

  const history = chess.history({ verbose: true });
  const initialFen = headers.FEN || new Chess().fen();
  const replay = new Chess(initialFen);
  const { base: tcBase, increment: tcInc } = parseTimeControl(headers.TimeControl);

  const positions = [replay.fen()];
  const moves = [];
  const lastClock = { w: tcBase, b: tcBase };

  for (let i = 0; i < history.length; i++) {
    const fenBefore = replay.fen();
    const legalCount = replay.moves().length;
    const m = replay.move(history[i]);
    const fenAfter = replay.fen();
    positions.push(fenAfter);

    const ply = i + 1;
    const color = m.color; // 'w' or 'b'
    const clk = clockByPly[i] ?? null;
    let timeSpent = null;
    if (clk !== null && lastClock[color] !== null) {
      timeSpent = Math.max(0, lastClock[color] + tcInc - clk);
    }
    if (clk !== null) lastClock[color] = clk;

    moves.push({
      ply,
      moveNumber: Math.floor(i / 2) + 1,
      color,
      san: m.san,
      uci: m.from + m.to + (m.promotion || ""),
      from: m.from,
      to: m.to,
      piece: m.piece,
      captured: m.captured || null,
      promotion: m.promotion || null,
      flags: m.flags,
      isCheck: m.san.includes("+") || m.san.includes("#"),
      isCheckmate: m.san.includes("#"),
      isCapture: Boolean(m.captured),
      legalMovesCount: legalCount,
      fenBefore,
      fenAfter,
      clock: clk,
      timeSpent
    });
  }

  // Determine result
  let result = headers.Result || "*";
  if (result === "*") {
    if (replay.isCheckmate()) {
      result = replay.turn() === "w" ? "0-1" : "1-0";
    } else if (replay.isDraw() || replay.isStalemate()) {
      result = "1/2-1/2";
    }
  }

  return {
    headers: {
      event: headers.Event || "Chess Game",
      site: headers.Site || "",
      date: headers.Date || "",
      white: headers.White || "White",
      black: headers.Black || "Black",
      whiteElo: headers.WhiteElo || "",
      blackElo: headers.BlackElo || "",
      result,
      timeControl: headers.TimeControl || "",
      termination: headers.Termination || "",
      link: headers.Link || ""
    },
    initialFen,
    positions, // length = moves.length + 1
    moves,
    hasClocks: moves.some((m) => m.clock !== null),
    pgn: rawPgn
  };
}

/**
 * Walk PGN main-line body stripping nested variations so clock comments align to each ply.
 */
function extractClocksFromPgnBody(rawPgn) {
  let body = rawPgn.replace(/^\[[^\]]*\]\s*$/gm, " ");
  // Remove nested parenthetical variations cleanly
  let out = "";
  let depth = 0;
  let inBrace = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "{") inBrace = true;
    else if (ch === "}") inBrace = false;

    if (!inBrace && ch === "(") {
      depth++;
      continue;
    }
    if (!inBrace && ch === ")") {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth === 0) out += ch;
  }

  const clocks = [];
  // Tokenize into SAN moves and {...} comments in order
  const re = /\{([^}]*)\}|(\b(?:O-O-O|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)[!?]*)/g;
  let match;
  let lastMoveIdx = -1;
  while ((match = re.exec(out)) !== null) {
    if (match[1] !== undefined) {
      const clkMatch = match[1].match(/\[%clk\s+([0-9:.]+)\]/);
      if (clkMatch && lastMoveIdx >= 0) {
        clocks[lastMoveIdx] = parseClockSeconds(clkMatch[1]);
      }
    } else if (match[2] !== undefined) {
      lastMoveIdx++;
      if (clocks.length <= lastMoveIdx) clocks.push(null);
    }
  }
  return clocks;
}

/**
 * Convert a single UCI move like "e2e4" or "e7e8q" to SAN given FEN.
 */
export function uciToSan(fen, uci) {
  if (!uci || uci.length < 4) return uci || "";
  try {
    const ch = new Chess(fen);
    const m = ch.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length >= 5 ? uci[4].toLowerCase() : undefined
    });
    return m ? m.san : uci;
  } catch (_) {
    return uci;
  }
}

/**
 * Convert an array of UCI moves into formatted SAN sequence strings.
 */
export function uciLineToSan(fen, uciMoves, maxMoves = 8) {
  if (!Array.isArray(uciMoves) || uciMoves.length === 0) return "";
  try {
    const ch = new Chess(fen);
    const parts = [];
    const limit = Math.min(uciMoves.length, maxMoves);
    for (let i = 0; i < limit; i++) {
      const uci = uciMoves[i];
      if (!uci || uci.length < 4) break;
      const moveNum = ch.moveNumber();
      const turn = ch.turn();
      const m = ch.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length >= 5 ? uci[4].toLowerCase() : undefined
      });
      if (!m) break;
      if (turn === "w") parts.push(`${moveNum}. ${m.san}`);
      else if (i === 0) parts.push(`${moveNum}... ${m.san}`);
      else parts.push(m.san);
    }
    return parts.join(" ");
  } catch (_) {
    return uciMoves.slice(0, maxMoves).join(" ");
  }
}

/**
 * Compute material counts and captured piece lists from a FEN.
 */
export function getMaterialInfo(fen) {
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const val = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const white = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  const black = { p: 0, n: 0, b: 0, r: 0, q: 0 };

  const placement = fen.split(" ")[0];
  for (const ch of placement) {
    const lower = ch.toLowerCase();
    if (!(lower in start)) continue;
    if (ch === ch.toUpperCase()) white[lower]++;
    else black[lower]++;
  }

  let wScore = 0;
  let bScore = 0;
  const capturedByWhite = [];
  const capturedByBlack = [];

  for (const piece of ["q", "r", "b", "n", "p"]) {
    wScore += white[piece] * val[piece];
    bScore += black[piece] * val[piece];
    for (let i = 0; i < Math.max(0, start[piece] - black[piece]); i++) {
      capturedByWhite.push(piece);
    }
    for (let i = 0; i < Math.max(0, start[piece] - white[piece]); i++) {
      capturedByBlack.push(piece);
    }
  }

  return {
    whiteScore: wScore,
    blackScore: bScore,
    diff: wScore - bScore,
    capturedByWhite,
    capturedByBlack
  };
}
