# Attribution and licenses

This project extends **Cite Lens**, by **adithyanraj03**:

- Upstream: https://github.com/adithyanraj03/dsh-cite-lens
- Imported baseline commit: `47f3dfad22fed058c5d83ce210b3e7e2fb240d78`
- License: MIT, retained in `LICENSE`.
- Derived areas include PDF rendering, selection handling, citation matching/highlighting, per-chat citation mode and the icon asset.

The maintained fork adds a dedicated paper-reading preset, local PDF import and source context, Chinese controls, DSH v4 message-source compatibility, image click/crop attachments, default-model translation, persistent sentence-aligned pretranslation caches, and confirmed page/region OCR. It uses a distinct package/module namespace and removes machine-specific configuration.

**PDF.js** / `pdfjs-dist` is bundled into `lib/client.js`, including its worker. Copyright Mozilla Foundation and contributors. Apache-2.0; the full license is in `licenses/Apache-2.0.txt`. `src/textlayer.css` and selection adaptations also derive from PDF.js. Upstream project: https://github.com/mozilla/pdf.js

**esbuild** is a build-time dependency (MIT) and is not shipped as a runtime dependency. **React** is supplied by DSH and is not bundled. DSH itself is not redistributed.

MinerU is an optional remote OCR service, not redistributed software. Its API documentation is https://mineru.net/apiManage/docs . No permanent free quota is promised.


**pdf-lib** 1.17.1 is bundled into `lib/annotations.js` for standard PDF Highlight/Text annotations. MIT, Andrew Dillon. Its bundled dependencies are @pdf-lib/standard-fonts (MIT), @pdf-lib/upng (MIT), pako (MIT/Zlib) and tslib (0BSD). Their distributed notices are retained in `licenses/pdf-*.txt`. Source: https://github.com/Hopding/pdf-lib . No external PDF editing service is used.
