# Third-party notices

Whiteboard uses open-source software, including React, Express, ws, Zod, QRCode, Tauri, and the Node.js runtime. Those components retain their own copyrights and licenses; the Whiteboard MIT License does not replace them.

The layers symbol in the app, favicon, and application icon is Lucide's `Layers2` icon. Lucide is licensed under the ISC License:

> Copyright (c) for portions of Lucide are held by Cole Bemis 2013–2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.
>
> Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
>
> THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

Builds generate `desktop-runtime/THIRD_PARTY_NOTICES.txt` from installed production npm packages, Rust package licenses, and the bundled Node.js distribution. That file, the Whiteboard license, and the end-user license summary are included in the app bundle. Development dependencies and target-specific Rust packages may also be listed even when they are not shipped in that particular build.

Dependency versions are recorded in [package-lock.json](package-lock.json) and [Cargo.lock](src-tauri/Cargo.lock). Apple frameworks are provided by macOS. Ollama and any handwriting model are optional, separate installations and are not bundled with Whiteboard.
