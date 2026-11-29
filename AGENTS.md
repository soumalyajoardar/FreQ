# FreQ Desktop Workspace Rules

## Release & "What's New" Requirement

Whenever preparing, building, or pushing any new release of FreQ Desktop (`npm run dist`, `git tag`, or `gh release create`):

1. **Always update `src/data/changelog.ts` (`CHANGELOG`)** with a new top entry whose `version` matches the release version in `package.json`, `date` (`YYYY-MM-DD`), concise `title`, and clear user-facing `items` covering every feature, fix, and UI/UX change shipped since the previous release.
2. **Verify `What's New` gating** (`getPendingReleaseNotes` in `src/data/changelog.ts` and `CHANGELOG` order) before running `npm run dist` so installed updates automatically display the new release's "What's new" window on first launch after updating.
3. **Include the same release highlights in the GitHub Release notes** (`gh release create ... --notes ...`) and verify the uploaded release assets (`FreQ.Setup.<version>.exe`, `FreQ-Portable-<version>.exe`, `.blockmap`, `latest.yml`).
