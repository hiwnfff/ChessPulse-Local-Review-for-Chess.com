import { Chess } from "../lib/chess.js";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const RANKS = ["8", "7", "6", "5", "4", "3", "2", "1"];

function pieceAssetUrl(color, type) {
  const name = `${color}${type.toUpperCase()}.svg`;
  if (typeof chrome !== "undefined" && chrome.runtime?.getURL) {
    return chrome.runtime.getURL(`assets/pieces/${name}`);
  }
  return `./assets/pieces/${name}`;
}

export class ChessBoardUI {
  constructor(container, { onUserMove = null } = {}) {
    this.container = container;
    this.onUserMove = onUserMove;
    this.flipped = false;
    this.fen = new Chess().fen();
    this.lastMove = null; // { from, to }
    this.badge = null; // { square, symbol, color, label }
    this.arrows = []; // [{ from, to, color, opacity }]
    this.selectedSquare = null;
    this.legalTargets = [];
    this.dragState = null;

    this.build();
  }

  build() {
    this.container.innerHTML = "";
    this.container.classList.add("cb-root");

    this.gridEl = document.createElement("div");
    this.gridEl.className = "cb-grid";

    this.arrowSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    this.arrowSvg.setAttribute("viewBox", "0 0 800 800");
    this.arrowSvg.classList.add("cb-arrows");

    this.promoOverlay = document.createElement("div");
    this.promoOverlay.className = "cb-promo-overlay hidden";

    this.squaresMap = new Map();
    for (let i = 0; i < 64; i++) {
      const sq = document.createElement("div");
      sq.className = "cb-square";
      sq.addEventListener("pointerdown", (e) => this.handlePointerDown(e, sq.dataset.square));
      this.squaresMap.set(i, sq);
      this.gridEl.appendChild(sq);
    }

    this.container.appendChild(this.gridEl);
    this.container.appendChild(this.arrowSvg);
    this.container.appendChild(this.promoOverlay);

    // Global drag listeners
    window.addEventListener("pointermove", (e) => this.handlePointerMove(e));
    window.addEventListener("pointerup", (e) => this.handlePointerUp(e));
  }

  setFlipped(flipped) {
    this.flipped = Boolean(flipped);
    this.render();
  }

  flip() {
    this.flipped = !this.flipped;
    this.render();
  }

  setState({ fen, lastMove = null, badge = null, arrows = [] }) {
    if (fen) this.fen = fen;
    this.lastMove = lastMove;
    this.badge = badge;
    this.arrows = arrows || [];
    this.selectedSquare = null;
    this.legalTargets = [];
    this.render();
  }

  setArrows(arrows) {
    this.arrows = arrows || [];
    this.renderArrows();
  }

  setTheme(theme) {
    this.container.dataset.theme = theme;
  }

  getSquareAtPoint(clientX, clientY) {
    const rect = this.gridEl.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    const fileIdx = this.flipped ? 7 - col : col;
    const rankIdx = this.flipped ? 7 - row : row;
    if (fileIdx < 0 || fileIdx > 7 || rankIdx < 0 || rankIdx > 7) return null;
    return `${FILES[fileIdx]}${RANKS[rankIdx]}`;
  }

  handlePointerDown(e, square) {
    if (e.button !== 0 || !square) return;
    if (!this.onUserMove) return;

    const chess = new Chess(this.fen);
    const piece = chess.get(square);

    // If a square is already selected and clicked square is a legal destination -> move!
    if (this.selectedSquare && this.legalTargets.some((m) => m.to === square)) {
      this.tryExecuteMove(this.selectedSquare, square);
      return;
    }

    // Select piece of side to move
    if (piece && piece.color === chess.turn()) {
      this.selectedSquare = square;
      this.legalTargets = chess.moves({ square, verbose: true });
      this.render();

      // Start drag ghost
      const ghost = document.createElement("img");
      ghost.src = pieceAssetUrl(piece.color, piece.type);
      ghost.className = "cb-drag-ghost";
      const sqSize = this.gridEl.getBoundingClientRect().width / 8;
      ghost.style.width = `${sqSize * 1.05}px`;
      ghost.style.height = `${sqSize * 1.05}px`;
      ghost.style.left = `${e.clientX}px`;
      ghost.style.top = `${e.clientY}px`;
      document.body.appendChild(ghost);

      this.dragState = {
        from: square,
        ghost,
        startX: e.clientX,
        startY: e.clientY,
        moved: false
      };

      const origImg = this.gridEl.querySelector(`[data-square="${square}"] .cb-piece`);
      if (origImg) origImg.style.opacity = "0.25";
    } else {
      this.selectedSquare = null;
      this.legalTargets = [];
      this.render();
    }
  }

  handlePointerMove(e) {
    if (!this.dragState) return;
    const dx = e.clientX - this.dragState.startX;
    const dy = e.clientY - this.dragState.startY;
    if (Math.hypot(dx, dy) > 4) this.dragState.moved = true;
    this.dragState.ghost.style.left = `${e.clientX}px`;
    this.dragState.ghost.style.top = `${e.clientY}px`;
  }

  handlePointerUp(e) {
    if (!this.dragState) return;
    const { from, ghost, moved } = this.dragState;
    ghost.remove();
    this.dragState = null;

    if (moved) {
      const target = this.getSquareAtPoint(e.clientX, e.clientY);
      if (target && target !== from && this.legalTargets.some((m) => m.to === target)) {
        this.tryExecuteMove(from, target);
        return;
      }
      // Restore opacity on cancelled drag
      const origImg = this.gridEl.querySelector(`[data-square="${from}"] .cb-piece`);
      if (origImg) origImg.style.opacity = "1";
    }
  }

  tryExecuteMove(from, to) {
    const chess = new Chess(this.fen);
    const candidates = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (!candidates.length) {
      this.selectedSquare = null;
      this.legalTargets = [];
      this.render();
      return;
    }

    const isPromo = candidates.some((m) => m.promotion);
    if (isPromo) {
      this.showPromotionPicker(chess.turn(), from, to);
      return;
    }

    this.selectedSquare = null;
    this.legalTargets = [];
    this.onUserMove({ from, to });
  }

  showPromotionPicker(color, from, to) {
    this.promoOverlay.innerHTML = "";
    this.promoOverlay.classList.remove("hidden");

    const box = document.createElement("div");
    box.className = "cb-promo-box";
    for (const p of ["q", "r", "b", "n"]) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cb-promo-btn";
      const img = document.createElement("img");
      img.src = pieceAssetUrl(color, p);
      btn.appendChild(img);
      btn.addEventListener("click", () => {
        this.promoOverlay.classList.add("hidden");
        this.selectedSquare = null;
        this.legalTargets = [];
        this.onUserMove({ from, to, promotion: p });
      });
      box.appendChild(btn);
    }

    this.promoOverlay.onclick = (e) => {
      if (e.target === this.promoOverlay) {
        this.promoOverlay.classList.add("hidden");
        this.selectedSquare = null;
        this.legalTargets = [];
        this.render();
      }
    };
    this.promoOverlay.appendChild(box);
  }

  render() {
    const chess = new Chess(this.fen);
    const board = chess.board();
    const inCheck = chess.isCheck();
    const turn = chess.turn();
    let kingSquare = null;
    if (inCheck) {
      for (let r = 0; r < 8; r++) {
        for (let f = 0; f < 8; f++) {
          const p = board[r][f];
          if (p && p.type === "k" && p.color === turn) {
            kingSquare = `${FILES[f]}${RANKS[r]}`;
          }
        }
      }
    }

    const legalSet = new Set(this.legalTargets.map((m) => m.to));
    const captureSet = new Set(this.legalTargets.filter((m) => m.captured).map((m) => m.to));

    for (let visualRow = 0; visualRow < 8; visualRow++) {
      for (let visualCol = 0; visualCol < 8; visualCol++) {
        const idx = visualRow * 8 + visualCol;
        const sqEl = this.squaresMap.get(idx);
        const rIdx = this.flipped ? 7 - visualRow : visualRow;
        const fIdx = this.flipped ? 7 - visualCol : visualCol;
        const sqName = `${FILES[fIdx]}${RANKS[rIdx]}`;
        const isLight = (rIdx + fIdx) % 2 === 0;

        sqEl.dataset.square = sqName;
        sqEl.className = `cb-square ${isLight ? "light" : "dark"}`;

        if (this.lastMove && (this.lastMove.from === sqName || this.lastMove.to === sqName)) {
          sqEl.classList.add("last-move");
        }
        if (this.selectedSquare === sqName) {
          sqEl.classList.add("selected");
        }
        if (kingSquare === sqName) {
          sqEl.classList.add("in-check");
        }

        sqEl.innerHTML = "";

        // Coordinates along left and bottom edges
        if (visualCol === 0) {
          const rankLabel = document.createElement("span");
          rankLabel.className = "cb-coord cb-coord-rank";
          rankLabel.textContent = RANKS[rIdx];
          sqEl.appendChild(rankLabel);
        }
        if (visualRow === 7) {
          const fileLabel = document.createElement("span");
          fileLabel.className = "cb-coord cb-coord-file";
          fileLabel.textContent = FILES[fIdx];
          sqEl.appendChild(fileLabel);
        }

        // Legal target dots / rings
        if (legalSet.has(sqName)) {
          const dot = document.createElement("span");
          dot.className = captureSet.has(sqName) ? "cb-legal-ring" : "cb-legal-dot";
          sqEl.appendChild(dot);
        }

        // Piece image
        const piece = board[rIdx][fIdx];
        if (piece) {
          const img = document.createElement("img");
          img.src = pieceAssetUrl(piece.color, piece.type);
          img.alt = `${piece.color}${piece.type}`;
          img.className = "cb-piece";
          img.draggable = false;
          sqEl.appendChild(img);
        }

        // Move classification badge pinned to top-right corner of destination square
        if (this.badge && this.badge.square === sqName) {
          const b = document.createElement("div");
          b.className = "cb-badge";
          b.style.background = this.badge.color;
          b.title = this.badge.label || "";
          b.textContent = this.badge.symbol;
          if (this.badge.symbol.length >= 2) b.classList.add("cb-badge-wide");
          sqEl.appendChild(b);
        }
      }
    }

    this.renderArrows();
  }

  squareCenter(sq) {
    const fIdx = FILES.indexOf(sq[0]);
    const rIdx = RANKS.indexOf(sq[1]);
    const col = this.flipped ? 7 - fIdx : fIdx;
    const row = this.flipped ? 7 - rIdx : rIdx;
    return { x: col * 100 + 50, y: row * 100 + 50 };
  }

  renderArrows() {
    while (this.arrowSvg.firstChild) this.arrowSvg.removeChild(this.arrowSvg.firstChild);
    if (!this.arrows || !this.arrows.length) return;

    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    this.arrowSvg.appendChild(defs);

    this.arrows.forEach((arr, idx) => {
      if (!arr?.from || !arr?.to || arr.from === arr.to) return;
      const p1 = this.squareCenter(arr.from);
      const p2 = this.squareCenter(arr.to);
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) return;

      const ux = dx / len;
      const uy = dy / len;
      const startX = p1.x + ux * 18;
      const startY = p1.y + uy * 18;
      const headLen = 30;
      const headWidth = 22;
      const lineEndX = p2.x - ux * (headLen - 2);
      const lineEndY = p2.y - uy * (headLen - 2);

      const perpX = -uy;
      const perpY = ux;
      const tipX = p2.x - ux * 6;
      const tipY = p2.y - uy * 6;
      const b1x = lineEndX + perpX * headWidth;
      const b1y = lineEndY + perpY * headWidth;
      const b2x = lineEndX - perpX * headWidth;
      const b2y = lineEndY - perpY * headWidth;

      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("opacity", String(arr.opacity ?? 0.86));

      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", String(startX));
      line.setAttribute("y1", String(startY));
      line.setAttribute("x2", String(lineEndX));
      line.setAttribute("y2", String(lineEndY));
      line.setAttribute("stroke", arr.color || "#81b64c");
      line.setAttribute("stroke-width", "18");
      line.setAttribute("stroke-linecap", "round");

      const head = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
      head.setAttribute("points", `${tipX},${tipY} ${b1x},${b1y} ${b2x},${b2y}`);
      head.setAttribute("fill", arr.color || "#81b64c");

      g.appendChild(line);
      g.appendChild(head);
      g.dataset.arrowIdx = String(idx);
      this.arrowSvg.appendChild(g);
    });
  }
}
