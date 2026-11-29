# Contributing

Thanks for taking a look at Whiteboard. Bug reports, documentation fixes, and focused pull requests are welcome.

## Local setup

Use Node.js 22 (`.nvmrc`), then run `npm ci`. The web app runs with `npm run dev`; the desktop wrapper runs with `npm run desktop:dev` on macOS with Rust and Xcode installed.

Use a disposable data directory when testing changes that create or modify boards:

```sh
PORT=4313 DATA_DIR=/tmp/whiteboard-dev npm run dev
```

Please keep your own board data, screenshots containing private content, generated binaries, signing keys, and environment files out of commits.

## Before opening a pull request

```sh
npm run version:check
npm test
npm run build
```

For desktop changes on macOS, also run `npm run desktop:build` and `npm run desktop:test`. CI builds Apple Silicon and Intel app bundles and DMGs. You do not need signing credentials for local development.

Use clear commit messages and explain the problem, the change, and how you checked it. Add a regression test for behaviour changes where it provides useful coverage. Please leave version bumps to release preparation rather than changing the version in every pull request.

Contributions are provided under the repository's [MIT License](LICENSE). No contributor license agreement is required.
