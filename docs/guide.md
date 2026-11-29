# Whiteboard

Local whiteboards for a laptop, iPad, and iPhone. The laptop runs the server and saves the boards. Other devices open the app in a browser on the same network.

## Mac app

The Tauri wrapper is a normal macOS application. Launch **Whiteboard.app** from Applications when installed with Homebrew, or from `~/Applications` for an existing manual build. It starts the bundled local server automatically; Node.js, the project directory, and a Terminal window are not needed to run the installed app. iPad/iPhone connections continue to use the address under **Connect a device**.

Closing the window keeps the server running for your other devices. Click the Dock icon to reopen it. Use **Whiteboard → Quit Whiteboard** (Command-Q) to stop the app and its server.

Existing project data is copied on first launch to `~/Library/Application Support/local.steve.whiteboard/data`. The original project copy is retained. Subsequent desktop and command-line launches use the Application Support copy. The app never writes boards into its own application bundle. Logs are under `~/Library/Logs/local.steve.whiteboard/server.log`.

Native menus provide board switching, new boards, export, undo/redo, copy/paste, and select all. Exports download to the Downloads folder, using a new filename if one already exists.

## Homebrew installation and updates

The [Homebrew tap](https://github.com/sirsjg/homebrew-whiteboard) is prepared, pending the first signed and notarized release. The old v0.1.0 installer downloads have been withdrawn. Once the cask is published, install it with:

```sh
brew install --cask sirsjg/whiteboard/whiteboard
```

Quit Whiteboard before upgrading:

```sh
brew update
brew upgrade --cask sirsjg/whiteboard/whiteboard
```

Homebrew selects the native Mac build and installs it in Applications. It does not bypass Gatekeeper or add an automatic updater inside the app. Remove an old manual app copy before switching, while keeping your Application Support data. `brew uninstall --cask sirsjg/whiteboard/whiteboard` removes the app and preserves saved boards.

## Start from the project

Double-click **Start Whiteboard.command** in Finder. It builds the app, starts the server, and opens the board. Keep the Terminal window open while using it; press Control-C to stop.

Or use a terminal in this folder:

```sh
npm install
npm run ocr:build
npm run dev
```

Open **http://localhost:4310**. For regular use without the development server:

```sh
npm run build
npm start
```

Requires Node.js 22 or later. Local recognition also requires macOS and the Swift compiler included with Xcode or Apple's Command Line Tools. Drawing and syncing do not require recognition.

## Connect an iPad or iPhone

1. Connect it to the same Wi-Fi as the laptop.
2. Click **Connect a device** on the laptop.
3. Scan the QR code, or open the displayed address in Safari.
4. Allow local network access if prompted. The link opens the selected whiteboard.

The laptop must stay running and awake. The server listens on your network interfaces. Anyone able to reach its address can edit the boards; use it on your trusted local network. There is no external hosting, account, or cloud AI service.

## Boards and saving

Use **Whiteboards** at the top left to search, open, or create a board. Edit the name beside the picker to rename the current board. Each board saves automatically and keeps its own contents and view position. Each device can open a different board; devices viewing the same board receive live updates.

**Saved locally** means the laptop has written the change to disk. Changes made while a previously loaded page is disconnected wait in that tab and retry when it reconnects. Keep the tab open until they sync. New files, new boards, and recognition require a connection to the laptop.

By default on macOS, boards are saved in `~/Library/Application Support/local.steve.whiteboard/data/boards/<board-id>.json`; attachments are in the adjacent `files/` folder. Back up that entire `data/` directory to preserve everything. An explicit `DATA_DIR` overrides this location. A legacy `data/board.json` is automatically copied into the first board on startup if no boards exist; the original file is retained.

The export menu downloads the current board as a portable JSON backup with its attachments, or as a PNG. Importing a backup adds its contents to the current board. Create a new board first to restore into an empty board. Individual attachments are limited to 20 MB; JSON imports to 100 MB and 5,000 objects. Unreferenced uploaded files are kept so undo and older backups remain usable.

## Controls

- **Pen / highlighter:** draw with the mouse, a finger, or Apple Pencil.
- **Eraser:** erase entire ink strokes. Select other objects and use Delete to remove them.
- **Select:** click objects, drag a selection box, move selections, or drag the bottom-right corner to resize. Images keep their proportions. Hold Shift for proportional resizing of other objects.
- **Lasso:** circle objects to select them, then drag the selection. Lasso uses object centres; frames are selected by their headings or borders.
- **Text / sticky note:** click to add text. Double-click an existing item to edit, or use the selected item's edit button. Click outside to save; Escape cancels.
- **Images / files:** drag files in, use the image tool, or paste from the clipboard. Common image formats appear on the board; other files appear as downloadable cards. Paste text and links as text objects.
- **Sections:** draw a named frame. Drag its heading to move it and all fully enclosed objects. Use the sections panel to jump to a frame.
- **Pan / zoom:** scroll to pan, hold Space and drag, or choose the Hand tool. Pinch to zoom. In Pencil mode, a finger pans while Pencil draws. Touches arriving during a Pencil stroke are ignored.
- **Colours:** charcoal, green, blue, coral, yellow, and purple are in the side palette. Choosing a colour also recolours selected ink or text.

On a plain HTTP network address, browsers may restrict programmatic clipboard access. Normal paste shortcuts and file selection work without enabling HTTPS. Actual iPad/Safari and Pencil hardware should be checked on your device; touch drawing, finger panning, and pinch zoom were tested in mobile Chromium emulation.

| Action                | Shortcut                    |
| --------------------- | --------------------------- |
| Select / pan          | V / H                       |
| Pen / highlighter     | P / M                       |
| Eraser / lasso        | E / L                       |
| Text / note / section | T / N / F                   |
| Undo / redo           | Command-Z / Command-Shift-Z |
| Copy / paste / cut    | Command-C / V / X           |
| Duplicate             | Command-D                   |
| Select all            | Command-A                   |
| Delete selection      | Backspace or Delete         |
| Fit board             | 0                           |
| Zoom                  | + / -                       |

Use Control in place of Command on Windows or Linux. Undo history is local to the open board session. Concurrent edits to different objects are merged; simultaneous edits to the same object use the last change received by the laptop.

## Handwriting recognition

The Mac uses Apple's Vision framework locally. Build the helper once with `npm run ocr:build` and refresh the page. If Vision cannot read the handwriting confidently and Ollama is already running, the app can use an installed local vision model as a fallback. It prefers `qwen3.5:9b`, then `qwen3.5:4b`; cloud models are excluded and no model is downloaded automatically. Set `WHITEBOARD_OCR_MODEL` to choose another installed local vision model.

Lasso existing handwriting and choose **Convert to text**, or turn on **Auto text** for new pen strokes. Automatic conversion starts after a 1.8-second pause, followed by local processing time. The setting persists across board switches and refreshes on that device. A status below the toolbar shows progress or a failure, with Retry when needed. Unrecognized partial words stay available for the next nearby strokes; unrelated writing elsewhere starts a separate batch. Starting another stroke while recognition runs prevents its delayed result from replacing the incomplete word.

Conversion is undoable. Recognition works best with clear, larger lettering; arbitrary sketches and messy handwriting may not be recognized accurately. If nothing is recognized, the ink remains. The iPad sends the selected ink image to your laptop for processing.

## Build the Mac app

Requires Node.js 22+, Rust/Cargo, and Xcode or Command Line Tools on macOS. The first build downloads and compiles the Tauri dependencies.

```sh
npm install
npm run desktop:build
npm run desktop:test
```

The built app is `src-tauri/target/release/bundle/macos/Whiteboard.app`. Copy it to `~/Applications`. `npm run desktop:dev` runs the wrapper from source. The bundled Node runtime is copied from the Node installation used to build; the build checks that its library dependencies are macOS system libraries. The app currently targets the build Mac's architecture. This default local build is ad-hoc signed. For Developer ID signing and notarization, follow the [release signing instructions](releases.md#signing-and-installation).

The wrapper reuses an already running compatible Whiteboard server instead of starting a duplicate. It stops only a server it started. The backend also detects when its wrapper process has exited, so a forced quit does not leave it running indefinitely.

For isolated desktop QA, run the built executable with `WHITEBOARD_PORT=4312 DATA_DIR=/tmp/whiteboard-desktop-qa`. This does not read or migrate your real boards.

## Development and checks

React + TypeScript + Vite, with a Node/Express server and WebSockets. Boards use ordered per-object operations, operation replay detection, and atomic file replacement before save acknowledgement. No database service is needed.

```sh
npm test
npm run build
```

Tests cover drawing geometry, normalization-safe undo comparisons, concurrent sync, board isolation and renaming, restart persistence, replay detection, invalid input, attachment downloads, and portable backups. Browser checks covered drawing, live previews, lasso movement, section movement, text and image insertion, export, handwriting conversion and undo/redo, board switching, and mobile touch gestures.

Set a different port or data location if needed:

```sh
PORT=4311 DATA_DIR=/path/to/board-data npm run dev
```
