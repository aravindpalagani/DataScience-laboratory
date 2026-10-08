# RESOLVED - the upload allowlist is live

**Status: closed.** This file used to list work that could not ship without a git
push. It no longer does.

## What happened

`server/assetUpload.js` (+49 lines) was committed and pushed together with the rest of
`src/` in checkpoint **`78d68d4` "Complete contextual editing and modules"**. Vercel
deploys from Git, so the deployed `/api/upload` now honours both additions. Verified
against the live endpoint on 2026-10-08.

## Verified against the deployed endpoint

Permission requests only - nothing was written, so no object was created:

| Folder | Name | Response |
|---|---|---|
| `moduleFile` | `notes.pdf` | **granted** |
| `moduleFile` | `marks.xlsx` | **granted** |
| `moduleFile` | `data.csv` | **granted** |
| `partDataset` | `Students.db` | **granted** |
| `datasetFile` | `Students.db` | **granted** |
| `moduleFile` | `payload.exe` | refused `400 type_not_allowed` |

The last row is the one that matters: the allowlist was widened by exactly two named
things, and nothing else. `application/octet-stream` was **not** added as a blanket
accept - a `.db` is still only allowed because `.db` is named in that folder's
extension list, and an `.exe` in the same folder is still refused. The eight refusal
checks in `work/verify-asset-upload.mjs` remain the standing proof of that.

## Both former blockers are gone

1. **`Students.db` can be attached.** It belongs on **exp2 `part-2`**, the only part
   whose code opens it (`sqlite3.connect("Students.db")`). The notebook creates it, so
   it is a genuine artefact of a real run rather than a supplied file.

   It has deliberately **not** been attached. The task this work came from was scoped
   to Experiment 6's videos and a source-fidelity audit, and attaching a dataset to
   Experiment 2 is neither. It remains a correct, source-supported improvement whenever
   it is wanted.

2. **Module file uploads work.** The Modules feature is complete end to end: create,
   edit, reorder, delete, upload, and a viewer that reads PDF, image, text, CSV and
   XLSX, with working downloads.

## Not done, and why

No `Students.db` was uploaded and no module record was created. Neither was asked for,
and both would have added production data beyond the stated scope. Nothing was deleted
to make room, and the superseded notebooks and three superseded clips remain in storage
unreferenced rather than removed.