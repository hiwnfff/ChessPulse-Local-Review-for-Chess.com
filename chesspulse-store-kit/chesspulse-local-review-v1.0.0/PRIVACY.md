# Privacy Policy — ChessPulse — Local Review for Chess.com

Last updated: December 26, 2026

ChessPulse runs **100% locally** inside your Chrome browser.

## Data Collection
- **No personal data collected:** ChessPulse does not collect, sell, rent, or transmit your browsing history, account credentials, identity, or game data to any developer-owned server or third party.
- **No ads, no analytics, no tracking:** This extension contains no advertising scripts, analytics SDKs, cookies, or telemetry.

## How Game Data Is Handled
- When you click the extension icon on a `chess.com` game page, the extension reads the game PGN/moves from the active tab (and, when available for archived games, fetches the game PGN directly from Chess.com's public read-only API at `https://api.chess.com`).
- The extracted game is temporarily saved in `chrome.storage.local` solely to pass it to the extension's local review tab (`review.html`). Only the 6 most recent imports are kept locally and older entries are automatically removed.
- All Stockfish 19 analysis, move categorization, and engine-use pattern detection execute strictly on your device inside a local Web Worker.

## Third-Party Links
- The optional **Support ChessPulse** section displays a static Cash App link (`https://cash.app/$hiwnf`) and a local Bitcoin QR code/address. Clicking the link opens Cash App in a new tab under Cash App's own privacy policy.

## Contact
If you have questions about this privacy policy, contact the developer through the Chrome Web Store listing support tab.
