# Validation scope

Date: 2026-12-04. Public package: `dsh-articlereading@0.5.0-beta.1`.

## Automated checks

The source includes portable logic tests with synthetic PDFs and mock providers. They exercise quoting and draft preservation; citation parsing; PDF.js extraction; active-session resolution; per-chat citation mode and v4 producer attribution; transform-aware image geometry and PNG attachment insertion; route authentication markers and input validation; OCR service URL constraints; persistent sentence-aligned cache reuse; precise-selection caching; partial-job resume; model separation; at-most-two concurrent requests; pause/resume; and imported-source context without additional file tools.

The local ancestor also passed 14 isolated-browser checks covering split layout, selection translation, quote insertion, exact citation highlighting, bad-page warnings, confirmed OCR, real-PDF image/crop geometry, import/drop and eager eight-page preparation, repeated cache lookups and bounded idle activity. The host, translation and OCR responses in that browser fixture were mocked; it made no real provider calls. The fixture used an externally supplied paper that is deliberately not included in this public repository, so those checks are supplementary local evidence, not the public CI suite.

## Native Desktop observations

On official DSH Desktop 0.2.2-rc.5, the ancestor's PDF selection, translation, real image attachment/question response, citation jumps and v4 attribution fix were observed working. The dedicated “论文阅读” preset and import panel were also observed in the official mode selector.

**Import fix in beta.2:** an imported PDF outside the chat workspace was successfully reopened in the official Desktop using the native session-file contract, and real-provider background preparation started for 612 sentences. Repeated title-selection translation in the native reader displayed the local sentence-cache badge and returned the cached Chinese text. This removes the observed `no registered tab type claims` failure and verifies native cache lookup while pretranslation continues. The real-provider job subsequently completed all 612/612 sentences without error. After exiting the app through its Quit menu and relaunching official Desktop, the reader still showed 612/612 cached sentences and a new selection returned the local-cache badge and cached Chinese translation; the persisted job SHA-256 was unchanged. A different PDF was then imported through the native file chooser, opened in the right pane and started automatic preparation for 476 sentences. A real-model answer citation was clicked from page 1, moving the reader to page 3 and highlighting the quoted passage in yellow. The public namespace and portable-path adaptation are covered by the public logic/build/package checks, not a separate installed public-package run.

## Reporting problems

Include the package and DSH versions, precise steps, whether the document is scanned, the cache status shown, and a redacted error. Do not include credentials, private papers, profile directories or chat exports.


## PDF annotation checks (0.5)

37 unit checks include standard annotation parsing by PDF.js, Unicode note round-trips, update/delete preservation of original links/text/metadata, rotated CropBox geometry, stale-write rejection, bounded backups, signed-document refusal and path/route validation. The local isolated browser suite passed 19 checks, exercising the real annotation host implementation (no mocked annotation saves), full UI editing, export byte equality and reload without sidecar note state. It uses an external test paper kept out of this repository. Independent PyMuPDF parsing found two Highlight annotations and one Text annotation with intact Chinese contents, and rendered the saved PDF with permanent highlights and the note icon. The local compatibility package was installed through the official Desktop manager and fully restarted. A dedicated local demo PDF was imported; selecting a word and choosing highlight wrote a standard annotation, and the native note editor saved its Chinese contents. WPS PDF then opened that same file, displayed the persistent yellow highlight, and showed the identical Chinese note when clicked. No test notes were written into the user's research papers. The installed client, host annotation bundle and paper routes matched the reviewed build hashes. The independent public package namespace still has no separate native installation test.
