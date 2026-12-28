# Chrome Web Store Publishing Kit — ChessPulse

## Upload File
- Ready-to-upload zip: `chesspulse-local-review-v1.0.0.zip`

## Store Listing Copy

### Title
ChessPulse — Local Review for Chess.com

### Short Summary (manifest description, <= 132 chars)
Local Stockfish 19 review for Chess.com games: move grades, adjustable depth, PGN import & engine-use detection. 100% local.

### Detailed Description
Review your chess games locally with **Stockfish 19 WASM** — fast, private, and completely free with no ads.

**One-Click Import from Chess.com**
Click the ChessPulse toolbar icon while viewing any live, daily, analysis, or archived Chess.com game to immediately open it in a full-page local review tab. No copy-pasting required.

**Key Features**
- **Move Categorization:** Automatically grades every move as **Brilliant (!!)**, **Great (!)**, **Best (★)**, **Good (✓)**, **Book**, **Inaccuracy (?!)**, **Miss (×)**, **Mistake (?)**, or **Blunder (??)** with square badges and coach explanations.
- **Adjustable Stockfish 19 Analysis:** Run full-game reviews from depth 8 to 22 and live multi-line exploration from depth 10 to 24 (1–5 PV lines) directly on your device inside a Web Worker.
- **Engine-Use Pattern Check:** Compares each player's moves against Stockfish across Top-1/Top-3 match rate, ACPL, sharp-position accuracy, longest `#1` streak, consistency, mid-game accuracy shifts, and clock uniformity (when PGN timestamps exist). Includes an explicit disclaimer that statistical heuristics flag patterns and cannot prove cheating.
- **PGN Import & Interactive Board:** Paste raw PGN or upload `.pgn` files, explore custom "what-if" lines with drag-and-drop or click-to-move, flip the board, switch themes (Green / Wood / Slate), and use keyboard shortcuts (`←`, `→`, `↑`, `↓`, `Space`, `F`).
- **100% Local & Ad-Free:** Zero accounts, zero servers, zero tracking, zero ads.

*Note: ChessPulse is an independent open-source-powered tool and is not affiliated with or endorsed by Chess.com. Includes Stockfish 19 (GPLv3), chess.js (BSD-2-Clause), and cburnett chess piece SVGs (CC BY-SA 3.0); see `LICENSES/` inside the package.*

### Category
Productivity (or Tools)

### Language
English

---

## Developer Dashboard — Privacy & Permission Fields

### Single Purpose Statement
Extracts the currently open Chess.com game when clicked and analyzes it locally in the browser using a bundled Stockfish 19 engine.

### Permission Justifications
- **`activeTab`**: Needed so clicking the extension icon can read the URL and extract the active game from the current Chess.com tab.
- **`scripting`**: Needed to inject the local `extractor.js` script into the active Chess.com tab when the user clicks the toolbar icon to read moves, player names, and ratings.
- **`storage`**: Needed to temporarily store the extracted PGN in `chrome.storage.local` so the newly opened local review tab can load it immediately.
- **Host permissions (`https://www.chess.com/*`, `https://api.chess.com/*`)**: Needed to extract in-progress game PGNs on Chess.com and fetch archived game PGNs (with `[%clk]` timestamps) from Chess.com's public read-only API.

### Remote Code Certification
- **Does this extension use remotely hosted code?** → **NO** (All JS and Stockfish WASM are bundled locally inside the package.)

### Data Usage Certification
- **Does this extension collect or transmit user data?** → **NO** (No personal data is sent to any developer server. Game PGNs are fetched directly from Chess.com's public API only when requested by the user and processed strictly locally.)

### Privacy Policy URL
Upload `PRIVACY.md` to a public GitHub repo / Gist / static page and paste that URL in the Developer Dashboard.

---

## Promotional Assets Included in `store-assets/`
- `store-icon-128x128.png` (copy of extension `assets/icons/icon-128.png`)
- `promo-small-440x280.png` (Small promo tile)
- `screenshot-1280x800.png` (Store screenshot graphic showcasing board, move categories, Stockfish depth, & engine check)

## Open-Source Compliance Note (Stockfish GPLv3)
Stockfish 19 is licensed under GPLv3 (`LICENSES/Stockfish-GPL-3.0.txt`). When publishing publicly on the Chrome Web Store, link to a public repository containing the extension source code (or state where users can obtain the source) to satisfy GPLv3 redistribution terms cleanly.

## Pre-Upload Checklist
1. Register at https://chrome.google.com/webstore/devconsole (\$5 one-time fee).
2. Upload `chesspulse-local-review-v1.0.0.zip`.
3. Upload `store-assets/promo-small-440x280.png` and `store-assets/screenshot-1280x800.png` (plus any live browser screenshots you grab after loading unpacked!).
4. Paste the Title, Description, Single Purpose, and Permission Justifications above.
5. Host `PRIVACY.md` at a public URL and enter it in the Privacy tab.
6. Set Visibility to Public (or Unlisted while testing) and submit for review.
