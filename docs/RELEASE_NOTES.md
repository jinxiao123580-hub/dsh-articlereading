Add a persistent paper library and multicolor PDF annotations.

- Library with batch/folder import, nested collections, favorites and search across original/Chinese titles, summaries and keywords.
- DSH default model generates cached Chinese titles, brief summaries and topic classification; all metadata remains editable. Opening a paper reuses its reading session and provides a usable workspace even from a cold-start global panel.
- Five standard PDF highlight colors. Click a saved block to edit its color or Chinese note, or delete it.
- Persistent twenty-step undo/redo for additions, edits and deletions; external PDF changes invalidate old history.
- Imported PDFs, translation caches and existing annotations are preserved; repeated import of the same original PDF keeps its annotated copy.

Install the `.tgz` through the official DSH Desktop plugin manager, enable both components and fully restart. Avoid enabling upstream Cite Lens at the same time. Translation and AI summaries use the configured DSH default model; confirmed OCR uses MinerU. Annotation editing stays local.
