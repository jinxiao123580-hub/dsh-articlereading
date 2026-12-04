Community prerelease based on Cite Lens, with original MIT attribution preserved.

- Dedicated paper-reading mode, PDF import/drop/paste and source-grounded questions.
- Text and figure selection, clickable citations and confirmed OCR.
- Background whole-paper translation with persistent sentence caches and pause/resume.
- Current DSH session/v4 message-source compatibility and portable data directories.

Install the attached `.tgz` through official DSH Desktop's third-party plugin manager, enable both components and fully restart DSH. Do not enable upstream Cite Lens at the same time.

The build and 31 logic tests pass. Full real-provider dedicated-mode import-to-cache acceptance remains pending; this is a beta. Translation sends text to the configured DSH model, and confirmed OCR sends a page/crop to MinerU. See the README and validation report before installing.
