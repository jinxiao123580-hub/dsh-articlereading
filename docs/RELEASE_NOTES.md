Add PDF-native highlights and notes.

- Select text to save a standard Highlight annotation, with optional Chinese notes.
- Add page-level Text sticky notes; list, edit and delete plugin annotations.
- Save into the imported PDF copy with bounded original/previous backups and conflict detection; export the annotated PDF.
- Preserve existing PDF content, links and annotations. Rotation/CropBox coordinates are tested; encrypted/signed PDFs are rejected.
- 37 logic checks and 19 supplementary local browser checks pass. PDF.js and independent PyMuPDF both read the saved Chinese notes; independent rendering shows the persistent highlights and sticky-note icon. The local compatibility package also passed native Desktop highlight/note saving and WPS PDF display of the saved highlight and Chinese note.

Download the `.tgz`, install through the official DSH Desktop plugin manager, enable both components and restart. Do not enable upstream Cite Lens at the same time. Translation and confirmed OCR use remote providers; PDF annotation editing stays local.
