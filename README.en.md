# DSH Article Reading

A community DeepSeek Harness plugin with AI chat on the left and a selectable PDF on the right. Derived from [Cite Lens](https://github.com/adithyanraj03/dsh-cite-lens); upstream attribution and the MIT license are preserved. This is not an official DeepSeek plugin. **0.6.0-beta.1 is a prerelease.**

[中文](README.md) · [Downloads](https://github.com/jinxiao123580-hub/dsh-articlereading/releases) · [Validation](docs/VALIDATION.md)

Features: a dedicated “论文阅读” preset; PDF import/drop/paste; text questions; clickable source citations; embedded-image selection and manual figure cropping; background full-paper translation with persistent sentence-aligned caches, pause and resume; optional confirmed page/region OCR through MinerU.

Download the `.tgz` from Releases, install it through the official DSH Desktop third-party plugin manager, enable both components and fully restart DSH. Start a new chat, choose “论文阅读” and import a PDF. The bundle includes PDF.js and its worker. Development targeted official Desktop 0.2.2-rc.5. Do not enable this and upstream `dsh-cite-lens` together: their PDF previews and `/cite-links` command overlap.

Imported PDFs and translation caches are stored locally under `${DSH_HOME}/storages/dsh-articlereading/`, or `~/.dsh/storages/dsh-articlereading/` without `DSH_HOME`. A custom `stateFile` selects its containing data directory.

**Local storage is not offline translation.** Initial pretranslation sends extracted text to the default model configured in DSH and consumes model usage. Questions include the imported paper text; figure questions include the cropped image. OCR sends a page or crop to MinerU only after confirmation. Service availability, quotas and provider data policies apply. Cached translations avoid new model calls. No keys or papers are included in this repository.

Short selections show the cached translation of their containing sentence; use the precise-selection action for a word/phrase-specific translation, which is also cached. Text extraction and OCR have limitations: confirm formulas, tables and quotations against the source. Import limit: 40 MB; pretranslation: 300 pages / 1.2 million characters; question context: first 120,000 characters, with truncation disclosed.

The preset adds a paper-questioning persona without enabling extra filesystem, shell or web-search tools. As with any third-party plugin, its code runs with host permissions.

Logic tests and isolated-browser checks cover import and caching. The local compatibility ancestor completed a real-provider 612-sentence translation in official Desktop, retained the cache across a full quit/relaunch, returned cached selection translations, and passed a second PDF import and a real-answer citation jump with passage highlighting. The public namespace and portable storage path have not been separately installed for native testing. See the validation report before relying on this prerelease.

Build with Node.js 22.13+: `npm ci --ignore-scripts`, `npm run build`, `npm test`, `npm run check:package`, `npm pack --ignore-scripts`. Runtime React is supplied by DSH. See [third-party notices](THIRD_PARTY_NOTICES.md) for licensing.


PDF annotations: select text and choose 标注 (highlight), one of five color swatches (yellow, green, blue, pink, purple), or 笔记 (note). Click a saved color block to edit its color/note or delete it. The 撤销 / 重做 buttons undo/redo up to twenty edits, including deletion, across restarts. History is invalidated after external PDF edits. The 标注与笔记 panel lists annotations, edits/deletes this plugin's entries, adds page-level sticky notes and exports the PDF. Changes are saved into the **imported PDF copy**, not the pre-import source file. Standard Highlight/Text annotations and Unicode Contents remain visible to other annotation-capable readers. Bounded original/previous backups are kept. Existing third-party annotations are preserved and read-only in the panel. Encrypted and digitally signed PDFs are not modified; select within one page for each highlight.


Paper library: a native sidebar page with collections, subcollections, multiple membership, favorites, batch/folder import and search across original titles, generated Chinese names, summaries and keywords. New imports use the configured DSH model to generate cached Chinese metadata; existing records can be filled on demand. Model summaries use bounded extracted-text evidence and should be checked. The catalog is local; classification does not move PDF files. Reading sessions are reused per paper, and reimporting the original PDF under another filename preserves the existing annotated copy.


## Hover focus and download handoff (0.7)

The PDF toolbar includes **悬停放大** (hover focus). After a short mouse dwell, the hovered AI or PDF pane becomes wider. Text selection, image dragging and dialogs suspend changes; switching off restores the previous split and manual resizing takes precedence. Narrow/fullscreen/floating layouts stay manual. The current DSH 0.2.2 adapter reads its registered root layout handle and calls native width actions; unsupported hosts disable the adapter.

The library's **导入下载结果** accepts successful PaperSearch JSON (including successful items in a partial batch), PDF Capture output, or an explicit local PDF path. The agent tool `article_library_import` offers the same handoff. Existing canonical annotated PDFs and translation caches are reused. Provenance and preprint status are retained. For scanned originals, prefer the whole-document searchable PDF; regional OCR remains supplementary evidence. This does not embed PaperSearch login/progress UI or automatically run OCR/downloads again.
