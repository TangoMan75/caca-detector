Change Log
==========

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/)
and this project adheres to [Semantic Versioning](http://semver.org/).

## [1.0.0](https://github.com/TangoMan75/caca-detector/releases/tag/1.0.0)

- Added: Popup now lists detections for the current page and lets you click visible matches to scroll to and highlight the matching page text.
- Added: Added a persisted **Hide animation** setting in the popup that suppresses the on-page notification and animation.
- Added: Added match visibility detection so non-visible matches such as `<title>`, metadata attributes, and image `alt` snippets are muted and non-clickable in the popup.
- Changed: Refreshed popup and options screenshots and updated the README and GitHub Pages documentation for popup match navigation.
- Fixed: Toolbar and in-page notifications now appear immediately when a detection occurs, without waiting for log persistence.
- Fixed: Per-tab toolbar icon updates are serialized so asynchronous `setIcon` calls cannot apply out of order.
- Fixed: Match resolution now handles truncated HTML snippets, prefers the correct duplicate occurrence, and avoids highlighting arbitrary text for non-visible matches.

## [0.1.2](https://github.com/TangoMan75/caca-detector/releases/tag/0.1.2)
- Added: `npm run package` command that builds the extension and creates a distributable ZIP archive in `release/caca-detector-<version>.zip` for the Chrome Web Store.
- Changed: Refactored project layout with Vite build pipeline (`src/`, `public/`, `dist/`).
- Added: Initial project structure and setup.
- Added: Core detection logic.
- Added: Popup and options UI.
- Added: Unit tests.
- Added: Log retention setting (7, 30, 90 days, or no expiry) with automatic pruning. Defaults to 30 days.
- Added: Migration of the legacy per-URL log to the bounded log format.
- Changed: Logs are capped at 200 pages and 100 matches per page, with long lines truncated.
- Changed: Detection ignores base64 data, data URIs, URLs, hashes, and words containing _"caca"_ (such as _"cacahuete"_).
- Fixed: Stale detections are removed when a page no longer contains _"caca"_.
- Fixed: The toolbar icon resets when navigating to a page without a match.
- Fixed: Log content is HTML-escaped when rendered.
- Added: Responsive GitHub Pages documentation site in `doc/` with screenshots, social preview, lightbox, copy controls, and accessible mobile navigation.
- Changed: Migrated toolchain and CI from Yarn to npm, adding a build step before unit tests.

## [0.1.1](https://github.com/TangoMan75/caca-detector/releases/tag/0.1.1)
- Removed: Unnecessary _scripting_ permission.
- Changed: Updated README_with Chrome Web Store caca detector extension page and test instructions.

## [0.1.0](https://github.com/TangoMan75/caca-detector/releases/tag/0.1.0)

- 🎉 Initial Release
- Added: Initial project structure and setup.
- Added: Core detection logic.
- Added: Popup and options UI.
- Added: Unit tests.
