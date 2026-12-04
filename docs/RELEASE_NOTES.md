Fix PDF import/open failures in the paper-reading mode.

- Match native DSH document tabs: absolute files are opened through the current session resource scope.
- Convert legacy absolute resource links, preserve Windows/POSIX/UNC paths and improve reopen error messages.
- 32 logic tests pass; browser import tests now enforce the native session-only tab contract.
- The local ancestor successfully reopened an imported PDF in official Desktop, started real-provider preparation for 612 sentences, and returned cached Chinese text on repeated selection. All 612 sentences subsequently completed; a full quit/relaunch retained the cache and selection lookup hit it. A second PDF import and a real-answer citation jump to page 3 with yellow passage highlighting also passed in the local ancestor.

Download the `.tgz`, install through the official DSH Desktop plugin manager, enable both components and restart. Do not enable upstream Cite Lens at the same time. Translation and confirmed OCR use remote providers; see the README and validation report. This remains a beta.
