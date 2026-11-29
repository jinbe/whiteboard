# README media

The main README uses `sync.gif`: a mostly empty whiteboard with a dark zigzag scribble being drawn, plus a bottom-right iPhone inset receiving the stroke in real time. Clicking the animation opens `sync.png`, its still-image alternative. The extra feature screenshots have been removed from the README.

This is a screen recording of two live Whiteboard views connected to the same disposable local board. The stroke is drawn through pointer input in approximately 1.65 seconds, with a short pause before drawing and a longer hold on the finished scribble before the loop restarts. The mobile view was checked to receive live previews during the stroke, and the final stroke paths were checked to match. The ink animation is not simulated or composited.

The desktop viewport is 1440 × 900, and the mobile viewport is 390 × 730. Both run in iframes inside a decorative Mac window and iPhone frame. The iOS/Safari chrome is illustrative; this is browser device sizing, not a recording from iPhone hardware. Empty-board guidance and remote cursor overlays are hidden for the recording only. The app itself is unchanged.

The source recording is 1820 × 1160 at 25 fps. The README GIF is 1280 pixels wide at 20 fps and loops in about four seconds. `sync.png` retains the full 1820 × 1160 composition. The older `board.png` sample screenshot remains available separately.

Use disposable sample content for replacement screenshots. Avoid personal boards, connection QR codes, network addresses, or local file paths.
