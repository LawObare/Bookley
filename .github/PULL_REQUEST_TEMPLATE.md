## Summary

<!-- Briefly describe what this PR changes and why. -->

## Type of Change

- [ ] `feat` — New feature
- [ ] `fix` — Bug fix
- [ ] `docs` — Documentation or screenshots
- [ ] `refactor` — Behavior-preserving refactor
- [ ] `perf` — Performance improvement
- [ ] `test` — Tests only
- [ ] `ci` / `chore` — Workflows, dependencies, or maintenance

## Verification

<!-- Check what you ran and note any platform/device testing (Linux desktop, Android, browser). -->

- [ ] `npm run typecheck`
- [ ] `npm run test`
- [ ] `npm run build`
- [ ] `cargo check --manifest-path src-tauri/Cargo.toml` (if `src-tauri/` or desktop code changed)
- [ ] `appstreamcli validate --pedantic packaging/flatpak/app.bookley.reader.metainfo.xml` (if packaging metadata changed)

## Screenshots

<!-- Attach before/after screenshots for UI, layout, or reader changes (desktop and/or mobile). -->

## Checklist

- [ ] Targets `main` from a feature branch (linear history; rebased onto latest `main`, no merge commits)
- [ ] PR title uses Conventional Commits (`<type>(<scope>): <summary>`) since `main` squash-merges
- [ ] Changes stay strictly offline-first (no CDN assets, telemetry, or mandatory API keys)
- [ ] Third-party asset/dependency licenses verified and attribution updated if added
- [ ] No unrelated changes, temporary files, or secrets included
