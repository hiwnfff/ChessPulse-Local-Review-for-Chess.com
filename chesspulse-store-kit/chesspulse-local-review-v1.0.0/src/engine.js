// Stockfish 19 WASM Web Worker Manager
// Supports both full-game review (sequential MultiPV search per ply)
// and live interactive position analysis as the user navigates or plays moves.

function createStockfishWorker() {
  const workerUrl =
    typeof chrome !== "undefined" && chrome.runtime?.getURL
      ? chrome.runtime.getURL("engine/stockfish-19-lite-single.js")
      : "./engine/stockfish-19-lite-single.js";
  return new Worker(workerUrl);
}

/**
 * Parse a Stockfish UCI `info ...` line into structured fields.
 */
function parseInfoLine(line) {
  if (!line.startsWith("info ")) return null;
  if (!line.includes(" pv ")) return null;

  const depthMatch = line.match(/\bdepth (\d+)/);
  const multipvMatch = line.match(/\bmultipv (\d+)/);
  const npsMatch = line.match(/\bnps (\d+)/);
  const scoreMatch = line.match(/\bscore (cp|mate) (-?\d+)/);
  const pvMatch = line.match(/\bpv (.+)$/);

  if (!scoreMatch || !pvMatch) return null;

  const isBound = /\b(upperbound|lowerbound)\b/.test(line);
  const pvMoves = pvMatch[1].trim().split(/\s+/).filter(Boolean);

  return {
    depth: depthMatch ? Number(depthMatch[1]) : 0,
    multipv: multipvMatch ? Number(multipvMatch[1]) : 1,
    nps: npsMatch ? Number(npsMatch[1]) : 0,
    isBound,
    score: {
      type: scoreMatch[1],
      value: Number(scoreMatch[2])
    },
    pv: pvMoves,
    uci: pvMoves[0] || null
  };
}

/**
 * Flip score sign so every stored evaluation is always in WHITE's perspective.
 */
function normalizeScoreToWhite(score, fen) {
  const turn = fen.split(" ")[1] || "w";
  const sign = turn === "w" ? 1 : -1;
  return {
    type: score.type,
    value: score.value === 0 ? 0 : score.value * sign
  };
}

/**
 * Return exact terminal evaluation for checkmate/stalemate/draw FEN without hitting Stockfish.
 */
function getTerminalEval(chessInstance) {
  if (chessInstance.isCheckmate()) {
    const loser = chessInstance.turn();
    // If White is to move and checkmated -> Black wins (-M0); else White wins (+M0)
    return {
      depth: 99,
      nps: 0,
      bestMove: null,
      lines: [
        {
          multipv: 1,
          uci: null,
          pv: [],
          eval: { type: "mate", value: loser === "w" ? 0 : 0 },
          mateSide: loser === "w" ? "b" : "w"
        }
      ],
      isTerminal: true
    };
  }
  return {
    depth: 99,
    nps: 0,
    bestMove: null,
    lines: [
      {
        multipv: 1,
        uci: null,
        pv: [],
        eval: { type: "cp", value: 0 }
      }
    ],
    isTerminal: true
  };
}

/**
 * Single reusable Stockfish worker with clean Promise-based UCI evaluation API.
 */
export class StockfishEngine {
  constructor() {
    this.worker = null;
    this.ready = false;
    this.readyPromise = null;
    this.currentResolve = null;
    this.currentHandlers = null;
    this.multiPv = 3;
    this.cancelled = false;
  }

  async init() {
    if (this.readyPromise) return this.readyPromise;
    this.readyPromise = new Promise((resolve, reject) => {
      try {
        this.worker = createStockfishWorker();
      } catch (err) {
        reject(new Error(`Failed to start Stockfish worker: ${err.message}`));
        return;
      }

      const timeout = setTimeout(() => {
        reject(new Error("Stockfish initialization timed out."));
      }, 15000);

      this.worker.onmessage = (e) => {
        const line = typeof e.data === "string" ? e.data : String(e.data || "");

        if (line === "uciok") {
          this.worker.postMessage("setoption name Threads value 1");
          this.worker.postMessage("setoption name Hash value 32");
          this.worker.postMessage(`setoption name MultiPV value ${this.multiPv}`);
          this.worker.postMessage("isready");
          return;
        }

        if (line === "readyok" && !this.ready) {
          this.ready = true;
          clearTimeout(timeout);
          resolve();
          return;
        }

        if (this.currentHandlers) {
          this.currentHandlers(line);
        }
      };

      this.worker.onerror = (err) => {
        clearTimeout(timeout);
        reject(new Error(err?.message || "Stockfish worker crashed."));
      };

      this.worker.postMessage("uci");
    });

    return this.readyPromise;
  }

  setMultiPV(n) {
    const clamped = Math.max(1, Math.min(5, Number(n) || 3));
    if (clamped !== this.multiPv && this.worker && this.ready) {
      this.multiPv = clamped;
      this.worker.postMessage(`setoption name MultiPV value ${clamped}`);
    } else {
      this.multiPv = clamped;
    }
  }

  stop() {
    this.cancelled = true;
    if (this.worker && this.ready) {
      this.worker.postMessage("stop");
    }
  }

  terminate() {
    this.cancelled = true;
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.ready = false;
      this.readyPromise = null;
    }
  }

  /**
   * Evaluate a single position (FEN) to target depth with MultiPV.
   * Calls onUpdate(partialResult) on each completed depth update.
   */
  async analyzePosition(fen, { depth = 14, multiPv = 3, onUpdate = null, ChessClass = null } = {}) {
    if (ChessClass) {
      const ch = new ChessClass(fen);
      if (ch.isGameOver()) {
        return getTerminalEval(ch);
      }
    }

    await this.init();

    // Stop any previous search cleanly
    if (this.currentHandlers) {
      await new Promise((res) => {
        const prev = this.currentHandlers;
        this.currentHandlers = (line) => {
          prev(line);
          if (line.startsWith("bestmove")) res();
        };
        this.worker.postMessage("stop");
      });
    }

    this.cancelled = false;
    this.setMultiPV(multiPv);

    return new Promise((resolve) => {
      const lineMap = new Map();
      let maxDepth = 0;
      let latestNps = 0;
      let finished = false;

      const buildResult = (bestMove = null) => {
        const lines = Array.from(lineMap.values())
          .sort((a, b) => a.multipv - b.multipv)
          .slice(0, multiPv);
        return {
          depth: maxDepth,
          nps: latestNps,
          bestMove: bestMove || lines[0]?.uci || null,
          lines
        };
      };

      const finish = (bestMove) => {
        if (finished) return;
        finished = true;
        this.currentHandlers = null;
        resolve(buildResult(bestMove));
      };

      this.currentHandlers = (line) => {
        if (line.startsWith("info ")) {
          const parsed = parseInfoLine(line);
          if (!parsed) return;
          if (parsed.nps > 0) latestNps = parsed.nps;
          // Prefer exact scores over upper/lower bounds at same depth
          const prev = lineMap.get(parsed.multipv);
          if (!prev || parsed.depth > prev.depth || (parsed.depth === prev.depth && (!parsed.isBound || prev.isBound))) {
            lineMap.set(parsed.multipv, {
              multipv: parsed.multipv,
              depth: parsed.depth,
              uci: parsed.uci,
              pv: parsed.pv,
              eval: normalizeScoreToWhite(parsed.score, fen)
            });
            if (parsed.depth > maxDepth) maxDepth = parsed.depth;
            if (onUpdate && !parsed.isBound) {
              onUpdate(buildResult(null));
            }
          }
          return;
        }

        if (line.startsWith("bestmove ")) {
          const bm = line.split(/\s+/)[1];
          finish(bm && bm !== "(none)" ? bm : null);
        }
      };

      this.worker.postMessage(`position fen ${fen}`);
      this.worker.postMessage(`go depth ${Math.max(6, Math.min(28, depth))}`);
    });
  }
}
