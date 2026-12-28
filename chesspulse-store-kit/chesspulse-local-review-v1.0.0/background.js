// ChessPulse Local Review - MV3 Service Worker
// One click on the toolbar icon extracts the active Chess.com game (if open)
// and launches the bundled local review page in a new tab.

const IMPORT_PREFIX = "chesspulse_import_";
const MAX_STORED_IMPORTS = 6;

chrome.action.onClicked.addListener(async (tab) => {
  try {
    const url = tab?.url || "";
    const isChessCom = /^https?:\/\/(www\.)?chess\.com\//i.test(url);

    if (!isChessCom || !tab?.id) {
      await chrome.tabs.create({ url: chrome.runtime.getURL("review.html") });
      return;
    }

    const extracted = await extractChessComGame(tab.id, url);
    const importKey = `${IMPORT_PREFIX}${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    await pruneOldImports();
    await chrome.storage.local.set({
      [importKey]: {
        ...extracted,
        sourceUrl: url,
        capturedAt: Date.now()
      }
    });

    const reviewUrl = chrome.runtime.getURL(`review.html?import=${encodeURIComponent(importKey)}`);
    await chrome.tabs.create({ url: reviewUrl });
  } catch (err) {
    console.error("ChessPulse background error:", err);
    // Still open local review page even if extraction hits a snag, carrying the error message
    const fallbackUrl = chrome.runtime.getURL(
      `review.html?error=${encodeURIComponent(err?.message || "Could not extract Chess.com game.")}`
    );
    await chrome.tabs.create({ url: fallbackUrl });
  }
});

async function pruneOldImports() {
  try {
    const all = await chrome.storage.local.get(null);
    const keys = Object.keys(all)
      .filter((k) => k.startsWith(IMPORT_PREFIX))
      .sort();
    if (keys.length >= MAX_STORED_IMPORTS) {
      const toRemove = keys.slice(0, keys.length - MAX_STORED_IMPORTS + 1);
      await chrome.storage.local.remove(toRemove);
    }
  } catch (_) {
    // Ignore cleanup errors
  }
}

function parseGameInfoFromUrl(url) {
  try {
    const u = new URL(url);
    const path = u.pathname;
    // Matches /game/live/12345, /game/daily/12345, /analysis/game/live/12345, /game/12345, /analysis/game/daily/12345
    let m = path.match(/\/(?:analysis\/)?game\/(live|daily|computer)\/(\d+)/i);
    if (m) return { gameType: m[1].toLowerCase(), gameId: m[2] };

    m = path.match(/\/game\/(\d+)/i);
    if (m) return { gameType: "live", gameId: m[1] };

    // Matches /live#g=12345
    if (u.hash) {
      const hm = u.hash.match(/g=(\d+)/i);
      if (hm) return { gameType: "live", gameId: hm[1] };
    }
  } catch (_) {}
  return { gameType: null, gameId: null };
}

async function extractChessComGame(tabId, url) {
  const urlInfo = parseGameInfoFromUrl(url);

  // 1) Try grabbing live game PGN via Chess.com board component in MAIN world
  let mainWorldPgn = null;
  try {
    const mwRes = await chrome.scripting.executeScript({
      target: { tabId },
      world: "MAIN",
      func: () => {
        try {
          const boards = document.querySelectorAll("wc-chess-board, chess-board, .board");
          for (const b of boards) {
            if (b?.game && typeof b.game.getPGN === "function") {
              const pgn = b.game.getPGN();
              if (pgn && pgn.trim().length > 0) return pgn;
            }
          }
          // Try global game controller if exposed
          if (window.chessboard?.game?.getPGN) {
            const pgn = window.chessboard.game.getPGN();
            if (pgn && pgn.trim().length > 0) return pgn;
          }
        } catch (_) {}
        return null;
      }
    });
    mainWorldPgn = mwRes?.[0]?.result || null;
  } catch (_) {
    // Ignore if page blocks MAIN world execution
  }

  // 2) Run isolated-world DOM extractor for player metadata, game moves, clocks, ratings, result
  let domData = null;
  try {
    const domRes = await chrome.scripting.executeScript({
      target: { tabId },
      files: ["extractor.js"]
    });
    domData = domRes?.[0]?.result || null;
  } catch (err) {
    console.warn("DOM extraction failed:", err);
  }

  const gameId = domData?.gameId || urlInfo.gameId || null;
  const gameType = domData?.gameType || urlInfo.gameType || "live";
  const whiteName = domData?.white?.name || null;
  const blackName = domData?.black?.name || null;

  // 3) Try official Chess.com Public API for completed games (includes full headers & [%clk] timestamps!)
  let apiPgn = null;
  if (gameId && (whiteName || blackName)) {
    const candidateUsers = [whiteName, blackName].filter(Boolean);
    for (const user of candidateUsers) {
      apiPgn = await fetchPgnFromPublicApi(user, gameId);
      if (apiPgn) break;
    }
  }

  // Choose richest PGN source:
  // Official API PGN usually has exact headers, Result, TimeControl, and [%clk] timestamps.
  if (apiPgn && hasActualMoves(apiPgn)) {
    return {
      pgn: apiPgn,
      source: "chesscom-api",
      gameId,
      gameType,
      meta: domData || {}
    };
  }

  // Next best: Chess.com's own board.game.getPGN() (works even during live games!)
  if (mainWorldPgn && hasActualMoves(mainWorldPgn)) {
    return {
      pgn: enrichPgnIfNeeded(mainWorldPgn, domData, url),
      source: "chesscom-board",
      gameId,
      gameType,
      meta: domData || {}
    };
  }

  // Next best: Chess.com DOM move list reconstruction
  if (domData?.pgn && hasActualMoves(domData.pgn)) {
    return {
      pgn: domData.pgn,
      source: "chesscom-dom",
      gameId,
      gameType,
      meta: domData
    };
  }

  // Nothing found yet
  return {
    pgn: null,
    source: "none",
    gameId,
    gameType,
    meta: domData || {},
    error: "No game moves found on this Chess.com page. Open a live, daily, analysis, or archived game and click the extension icon again (or paste PGN directly)."
  };
}

function hasActualMoves(pgn) {
  if (!pgn || typeof pgn !== "string") return false;
  const body = pgn.replace(/\[[^\]]*\]/g, " ").replace(/\{[^}]*\}/g, " ").trim();
  return /\b1\./.test(body) || /[a-h][1-8]|O-O/.test(body);
}

function enrichPgnIfNeeded(pgn, domData, url) {
  const hasWhite = /\[White\s+"[^"]+"/i.test(pgn);
  const hasBlack = /\[Black\s+"[^"]+"/i.test(pgn);
  const headers = [];
  if (!hasWhite && domData?.white?.name) {
    headers.push(`[White "${escapeHeader(domData.white.name)}"]`);
  }
  if (!hasBlack && domData?.black?.name) {
    headers.push(`[Black "${escapeHeader(domData.black.name)}"]`);
  }
  if (!/\[WhiteElo\s+"/i.test(pgn) && domData?.white?.rating) {
    headers.push(`[WhiteElo "${domData.white.rating}"]`);
  }
  if (!/\[BlackElo\s+"/i.test(pgn) && domData?.black?.rating) {
    headers.push(`[BlackElo "${domData.black.rating}"]`);
  }
  if (!/\[Link\s+"/i.test(pgn) && url) {
    headers.push(`[Link "${escapeHeader(url)}"]`);
  }
  if (headers.length === 0) return pgn;
  if (pgn.trim().startsWith("[")) {
    return `${headers.join("\n")}\n${pgn}`;
  }
  return `${headers.join("\n")}\n\n${pgn}`;
}

function escapeHeader(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

async function fetchPgnFromPublicApi(username, gameId) {
  const cleanUser = encodeURIComponent(username.trim().toLowerCase());
  try {
    // Check archives list (last 2 months is fast and catches current & recent games)
    const archRes = await fetch(`https://api.chess.com/pub/player/${cleanUser}/games/archives`, {
      headers: { "Accept": "application/json" }
    });
    if (!archRes.ok) return null;
    const archJson = await archRes.json();
    const archives = Array.isArray(archJson?.archives) ? archJson.archives.slice(-2).reverse() : [];

    for (const monthUrl of archives) {
      const mRes = await fetch(monthUrl, { headers: { "Accept": "application/json" } });
      if (!mRes.ok) continue;
      const mJson = await mRes.json();
      const games = Array.isArray(mJson?.games) ? mJson.games : [];
      const found = games.find((g) => {
        if (!g?.url) return false;
        return g.url.endsWith(`/${gameId}`) || g.url.includes(`/${gameId}?`);
      });
      if (found?.pgn) return found.pgn;
    }
  } catch (_) {
    // Network/API errors fall back cleanly to board/DOM extraction
  }
  return null;
}
