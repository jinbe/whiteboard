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
- Version tags sign the app, Node runtime, and Apple Vision helper with Developer ID and the hardened runtime. The app signature and the bundled server are checked. Runtime smoke tests start the bundled Node executable in a temporary directory without `node_modules`, serve the UI, execute Apple Vision, and exercise WebSocket persistence.
- Version tags submit the signed app to Apple, staple its notarization ticket, build a DMG containing the stapled app, then notarize and staple the DMG. Both must pass Gatekeeper assessment before publishing.
- Each architecture uploads a DMG, ZIP, and SHA-256 checksum file as a workflow artifact.
- A matching version tag publishes a GitHub Release only after all checks and both native builds succeed. Normal branch and PR builds only upload artifacts.

Actions are pinned to commit hashes; Dependabot proposes updates. The workflow uses the repository's `GITHUB_TOKEN`, with write access limited to the release job. It does not need an npm token. Signing credentials are available only to version-tag builds through the `macos-release` environment; branch and PR builds remain ad-hoc signed. Missing credentials or rejected notarization stop a release.

## Signing and installation

The initial v0.1.0 release is ad-hoc signed and not notarized. Developer ID signing and notarization are configured for subsequent version-tag builds, but require the following environment secrets before a new release can be published.

In GitHub **Settings → Environments → macos-release**, configure:

| Secret                       | Value                                                                                          |
| ---------------------------- | ---------------------------------------------------------------------------------------------- |
| `APPLE_CERTIFICATE`          | Base64-encoded PKCS#12 export of the Developer ID Application certificate **and private key**. |
| `APPLE_CERTIFICATE_PASSWORD` | Password protecting that PKCS#12 export.                                                       |
| `APPLE_API_PRIVATE_KEY`      | Contents of the App Store Connect `.p8` API key.                                               |
| `APPLE_API_KEY`              | The API key's Key ID.                                                                          |
| `APPLE_API_ISSUER`           | The matching API Issuer ID from App Store Connect.                                             |

The default signing identity is `Developer ID Application: Stephen Grehan (Y35XDMQK6U)`; `APPLE_SIGNING_IDENTITY` can override it for local commands. The certificate must match this identity. GitHub encrypts the secrets; none belongs in source control. Export only this Developer ID identity from Keychain Access, rather than all identities in the keychain.

The release environment permits only `v*` tags. Active GitHub rulesets allow only `sirsjg` to update `main` or create, change, or delete version tags. Public contributors can still open pull requests; they cannot merge into `main`. Only `sirsjg` has collaborator access. These are GitHub settings, so they must be reapplied if the repository is recreated.

The release runner imports credentials into a temporary keychain, validates notarization authentication, and deletes the keychain even after failures. Node alone receives the JIT entitlement; the app and Vision helper have no added entitlements. The runtime smoke test exercises the signed binaries from the actual app bundle, using temporary board storage.

For a local signed release, first store notarization credentials in a `notarytool` Keychain profile named `whiteboard` (or set `NOTARY_PROFILE` to an existing profile). Then run:

```sh
npm run desktop:build -- --bundles app,dmg
npm run desktop:sign
npm run desktop:test
npm run desktop:notarize
npm run desktop:package
```

Signing alone does not remove the Gatekeeper warning: notarization and stapling must also succeed. See [Tauri's signing guide](https://v2.tauri.app/distribute/sign/macos/) for Apple credential setup.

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
