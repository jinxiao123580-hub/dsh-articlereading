# Changelog

## 0.4.0-beta.2 — 2026-12-04

- Fix imported PDFs failing to open with `no registered tab type claims`: use DSH session-scoped resource addresses for absolute file paths, matching the native Files panel.
- Convert legacy absolute resource links on open, preserve POSIX/UNC paths, and show a short actionable error on reopen.
- Add native tab-contract regression coverage.

## 0.4.0-beta.1 — 2026-12-04

First public prerelease of the maintained Cite Lens derivative.

- Dedicated paper-reading preset and PDF import/drop/paste entry.
- Background sentence-aligned translation, persistent model/content caches, pause and resume.
- Text questions, citation jumps, image click/crop attachments and confirmed OCR.
- DSH v4 producer attribution and current-session compatibility fixes.
- Portable data paths, separate package identity, public build/tests and dependency notices.

Validation: logic and fixture-browser checks pass; native mode selection is verified. Complete real-provider import-to-full-pretranslation validation remains pending. See `docs/VALIDATION.md`.
