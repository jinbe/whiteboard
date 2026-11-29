# Releases

## Version policy

The version is kept in `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, and the Whiteboard entry in `src-tauri/Cargo.lock`. `npm run version:check` validates agreement and SemVer. In a tag build it also checks that `v<version>` matches the tag.

Use patch releases for fixes, minor releases for compatible features, and major releases for breaking changes. Before 1.0, minor releases may include breaking changes; describe them in the changelog. Explicit prereleases such as `0.2.0-beta.1` are supported and published as GitHub prereleases.

## Prepare a release

1. Start from an up-to-date `main` branch and a clean working tree.
2. Run `npm run version:bump -- patch` (or `minor`, `major`, or an explicit higher SemVer).
3. Update `CHANGELOG.md`, check the documentation, and run the tests.
4. Commit the version changes and push `main`.
5. Create and push the matching tag:

```sh
git tag -a v0.1.1 -m 'Whiteboard 0.1.1'
git push origin v0.1.1
```

Replace the example tag with the version in the manifests. Never move a published version tag; make a new release instead.

## What CI does

The [Build workflow](../.github/workflows/ci.yml) runs on pushes to main, pull requests, version tags, and manual dispatch:

- Linux validates versions, runs the tests, and builds the web UI.
- Native `macos-15` and `macos-15-intel` runners build the Apple Silicon and Intel apps and DMGs. CI sets a macOS 13.5 deployment target for Rust and Swift.
- The app signature and the bundled server are checked. Runtime smoke tests start the bundled Node executable in a temporary directory without `node_modules`, serve the UI, find Apple Vision, and exercise WebSocket persistence.
- Each architecture uploads a DMG, ZIP, and SHA-256 checksum file as a workflow artifact.
- A matching version tag publishes a GitHub Release only after all checks and both native builds succeed. Normal branch and PR builds only upload artifacts.

Actions are pinned to commit hashes; Dependabot proposes updates. The workflow uses the repository's `GITHUB_TOKEN`, with write access limited to the release job. It does not need an npm token or Apple credentials.

## Signing and installation

These builds use ad-hoc signing for local execution. They are not Developer ID signed or notarized. Release notes and the README make this clear so users know what to expect from macOS Gatekeeper. Apple credentials are not stored or inferred from the development machine.

The local Tauri configuration leaves `minimumSystemVersion` unset to work with the development Mac's Xcode beta linker. The separate CI configuration uses the stable runner toolchain and macOS 13.5. The app is compiled natively for each architecture, including its Node runtime and Swift recognition helper.

## Manual packaging

On a Mac matching the desired architecture:

```sh
npm ci
npm run desktop:build -- --bundles app,dmg
npm run desktop:test
npm run desktop:package
```

Downloads are written to `release-assets/` and excluded from git. Third-party license notices are generated during preparation and embedded in the application along with `LICENSE` and `EULA.md`.
