// ChessPulse Local Review - Chess.com DOM Extractor
// Runs in the active Chess.com tab when the user clicks the extension icon.
// Extracts move list (including figurine-icon piece letters), player info, clocks, and PGN.

(() => {
  try {
    const url = window.location.href;
    const urlMatch =
      url.match(/\/(?:analysis\/)?game\/(live|daily|computer)\/(\d+)/i) ||
      url.match(/\/game\/(\d+)/i);
    let gameType = "live";
    let gameId = null;
    if (urlMatch) {
      if (urlMatch.length === 3) {
        gameType = urlMatch[1].toLowerCase();
        gameId = urlMatch[2];
      } else {
        gameId = urlMatch[1];
      }
    }

    // Check if an existing PGN textarea or element is already open on the page
    let existingPgn = null;
    const pgnAttrEl = document.querySelector("[pgn]");
    if (pgnAttrEl?.getAttribute("pgn")) {
      existingPgn = pgnAttrEl.getAttribute("pgn").trim();
    }
    if (!existingPgn) {
      const ta = document.querySelector(
        "textarea.share-menu-tab-pgn-textarea, textarea[aria-label*='PGN' i]"
      );
      if (ta && ta.value && /\b1\./.test(ta.value)) {
        existingPgn = ta.value.trim();
      }
    }

    // Detect board orientation to accurately map top/bottom players to White/Black
    const boardEl = document.querySelector("wc-chess-board, chess-board, .board");
    const isFlipped = !!(
      boardEl?.classList?.contains("flipped") ||
      boardEl?.getAttribute?.("flipped") === "true"
    );

    const extractPlayerCard = (selectorList) => {
      for (const sel of selectorList) {
        const container = document.querySelector(sel);
        if (!container) continue;
        const nameEl =
          container.querySelector("[data-test-element='user-tagline-username']") ||
          container.querySelector(".user-username-component, .user-tagline-username, a.user-tagline-username") ||
          container.querySelector("a[href*='/member/']");
        const ratingEl =
          container.querySelector("[data-test-element='user-tagline-rating']") ||
          container.querySelector(".user-tagline-rating, .user-tagline-compact-rating");

        const rawName = nameEl?.textContent?.trim() || null;
        const rawRating = ratingEl?.textContent?.replace(/[^\d]/g, "") || null;
        if (rawName) {
          return { name: rawName, rating: rawRating ? Number(rawRating) : null };
        }
      }
      return { name: null, rating: null };
    };

    const topPlayer = extractPlayerCard([
      "#player-top",
      ".player-top",
      ".board-layout-top",
      "[data-test-element='player-top']"
    ]);
    const bottomPlayer = extractPlayerCard([
      "#player-bottom",
      ".player-bottom",
      ".board-layout-bottom",
      "[data-test-element='player-bottom']"
    ]);

    let white = isFlipped ? topPlayer : bottomPlayer;
    let black = isFlipped ? bottomPlayer : topPlayer;

    // Fallback: inspect tagline usernames directly if top/bottom containers missing
    if (!white.name && !black.name) {
      const userEls = Array.from(
        document.querySelectorAll("[data-test-element='user-tagline-username'], .user-tagline-username")
      );
      if (userEls.length >= 2) {
        const p1 = { name: userEls[0].textContent.trim(), rating: null };
        const p2 = { name: userEls[1].textContent.trim(), rating: null };
        white = isFlipped ? p1 : p2;
        black = isFlipped ? p2 : p1;
      }
    }

    // Helper: read a single SAN move from a Chess.com move node (handles figurine glyphs!)
    const readMoveNodeText = (node) => {
      if (!node) return "";
      const figEl = node.querySelector("[data-figurine]");
      let fig = figEl?.getAttribute("data-figurine") || "";

      // Map Unicode chess figurine symbols just in case
      const unicodeMap = {
        "♔": "K", "♕": "Q", "♖": "R", "♗": "B", "♘": "N",
        "♚": "K", "♛": "Q", "♜": "R", "♝": "B", "♞": "N"
      };

      // Clone node to strip timestamp / annotation sub-elements
      const clone = node.cloneNode(true);
      clone.querySelectorAll(".node-highlight-content-timestamp, .move-time, .timestamp, .icon-font-chess, .comment").forEach((el) => {
        if (el.hasAttribute?.("data-figurine")) {
          // keep figurine attribute via outer var
          el.textContent = "";
        } else {
          el.remove();
        }
      });

      // Extract text cleanly
      let txt = clone.textContent.replace(/\s+/g, "").trim();

      // Convert any unicode figurine character at start
      if (txt && unicodeMap[txt[0]]) {
        txt = unicodeMap[txt[0]] + txt.slice(1);
      }

      // Normalize castling zeroes to capital O
      txt = txt.replace(/^0-0-0/, "O-O-O").replace(/^0-0/, "O-O");

      // Remove leading move numbers if accidentally present
      txt = txt.replace(/^\d+\.+/, "");

      // Strip trailing NAG symbols like !, ?, !!, ??
      txt = txt.replace(/[!?]+$/, "");

      // Prepend figurine piece letter if Chess.com rendered piece as icon + text (e.g. [N] + "f3")
      if (fig && /^[KQRBN]$/i.test(fig) && !txt.startsWith(fig.toUpperCase()) && !txt.startsWith("O-O")) {
        // Avoid double piece letter if clone already included it
        if (!/^[KQRBN]/.test(txt)) {
          txt = fig.toUpperCase() + txt;
        }
      }

      // Basic SAN sanity check
      if (/^(O-O(-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?[+#]?)$/.test(txt)) {
        return txt;
      }
      return "";
    };

    // Extract moves from Chess.com move list DOM
    let moves = [];
    const plyNodes = Array.from(
      document.querySelectorAll(
        "wc-simple-move-list .node, vertical-move-list .node, .move-list-wrapper-component .node, [data-node] .node, .main-line-row .node"
      )
    );

    if (plyNodes.length > 0) {
      // Deduplicate by data-node or DOM order
      const seen = new Set();
      for (const node of plyNodes) {
        if (node.closest(".variation, .variation-line")) continue;
        const key = node.getAttribute("data-node");
        if (key && seen.has(key)) continue;
        if (key) seen.add(key);

        const san = readMoveNodeText(node);
        if (san) moves.push(san);
      }
    }

    // Fallback selector: [data-ply] elements (newer Chess.com move list)
    if (moves.length === 0) {
      const dataPlyNodes = Array.from(document.querySelectorAll("[data-ply]"))
        .filter((el) => !el.closest(".variation"))
        .sort((a, b) => Number(a.getAttribute("data-ply")) - Number(b.getAttribute("data-ply")));
      const seenPly = new Set();
      for (const el of dataPlyNodes) {
        const ply = Number(el.getAttribute("data-ply"));
        if (!ply || seenPly.has(ply)) continue;
        seenPly.add(ply);
        const san = readMoveNodeText(el);
        if (san) moves.push(san);
      }
    }

    // Extract result if displayed
    let result = "*";
    const resultEl = document.querySelector(".result-row, .game-result, [data-test-element='game-over-result']");
    if (resultEl) {
      const rt = resultEl.textContent.trim();
      if (/1-0/.test(rt)) result = "1-0";
      else if (/0-1/.test(rt)) result = "0-1";
      else if (/1\/2|½/.test(rt)) result = "1/2-1/2";
    }

    // Build PGN if moves were collected from DOM
    let pgn = existingPgn;
    if (!pgn && moves.length > 0) {
      const headers = [
        `[Event "Chess.com ${gameType === "daily" ? "Daily" : "Live"} Game"]`,
        `[Site "Chess.com"]`,
        `[White "${(white.name || "White").replace(/"/g, '\\"')}"]`,
        `[Black "${(black.name || "Black").replace(/"/g, '\\"')}"]`,
        ...(white.rating ? [`[WhiteElo "${white.rating}"]`] : []),
        ...(black.rating ? [`[BlackElo "${black.rating}"]`] : []),
        `[Result "${result}"]`,
        `[Link "${url.replace(/"/g, '\\"')}"]`
      ];

      const bodyParts = [];
      for (let i = 0; i < moves.length; i++) {
        if (i % 2 === 0) bodyParts.push(`${Math.floor(i / 2) + 1}. ${moves[i]}`);
        else bodyParts.push(moves[i]);
      }
      if (result !== "*") bodyParts.push(result);
      pgn = `${headers.join("\n")}\n\n${bodyParts.join(" ")}`;
    }

    return {
      gameId,
      gameType,
      url,
      white,
      black,
      result,
      moveCount: moves.length,
      pgn
    };
  } catch (err) {
    return {
      error: err?.message || String(err),
      pgn: null
    };
  }
})();
