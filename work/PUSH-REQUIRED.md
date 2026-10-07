# Push required before two features are fully usable

**Nothing here has been pushed. No commit has been made.**

Two features are complete and verified locally, but both depend on one server
file that is not on `origin/master` yet. Vercel deploys from Git, so the change
has to reach `origin/master` before the deployed `/api/upload` will honour it.

---

## Exactly what needs to be pushed

**One file: `server/assetUpload.js`** — +49 lines, no deletions.

Nothing else in this file changed. The additions are:

| Addition | Why |
|---|---|
| `FOLDER_PREFIX.moduleFile = 'modules'` | The Modules feature's upload folder. Without it the endpoint answers `unknown_folder`. |
| `ALLOWED_TYPES.moduleFile` | A **named** MIME list for module material. `application/octet-stream` is deliberately *not* in it — it is never a MIME match anywhere in this file. |
| `ALLOWED_EXTENSIONS.moduleFile` | `.pdf .doc .docx .xls .xlsx .xlsm .ppt .pptx .csv .tsv .txt .md .rtf .zip` + images. |
| `MAX_BYTES.moduleFile = 100 MB` | Module material is a ceiling, not a target; past 4 MB it travels on the same signed-storage route a part video uses. |
| `'.db', '.sqlite', '.sqlite3'` in `datasetFile` and `partDataset` | Already written in the previous session. SQLite is a dataset format in its own right — exp2 opens `Students.db` with `sqlite3`. |

### Why this is safe to push

- **No bucket change.** Every prefix stays inside the existing `lab-assets` bucket.
- **No policy change.** `modules/` is a sibling of `experiments/`, not an overlap.
- **No widening of `application/octet-stream`.** A module file or a `.db` is still
  only accepted when its *extension* is named in that folder's allowlist **and** the
  browser reported no useful type. A `.db.exe` or a `.zip` renamed to `.docx` is
  still refused — proven by the eight refusal checks in `work/verify-asset-upload.mjs`.
- **Nothing else is loosened.** `logo`, `student`, `experiment`, `partVideo` and
  `experimentFile` are untouched.

---

## What is blocked until it is pushed

### 1. `Students.db` cannot be attached

Confirmed against the deployed endpoint:

```
POST https://mbu-data-science-laboratory.vercel.app/api/upload
  folder=partDataset  name=Students.db  contentType=application/octet-stream
→ HTTP 400  {"error":"type_not_allowed"}
   "A Students.db is not accepted here (reported as application/octet-stream)."
```

The file itself is ready and verified. It is not a supplied asset — **`exp2.ipynb`
creates it**, at `sqlite3.connect("Students.db")`, so it was produced by a real run
of that notebook:

- `C:\Users\My Pc\AppData\Local\Temp\students-db\work\Students.db`
- 8,192 bytes, magic `SQLite format 3\0`
- table `Students (id INTEGER, name TEXT)`
- one row, `(2, 'Syam')` — which is exactly the state the notebook leaves behind
  after its `DELETE WHERE id=1` and its then-no-op `UPDATE ... WHERE id=1`

(A `Students.db` already existed in the previous run's working directory, but it
held a row — `(2, 'mani')` — that this notebook never writes. That stale file is
**not** being uploaded; a clean one was generated instead.)

It belongs on **exp2 `part-2`**, the only part whose code opens it.

### 2. Module file uploads are refused

```
  folder=moduleFile  name=notes.pdf   → HTTP 400 {"error":"unknown_folder"}
  folder=moduleFile  name=marks.xlsx  → HTTP 400 {"error":"unknown_folder"}
  folder=moduleFile  name=data.csv    → HTTP 400 {"error":"unknown_folder"}
  folder=moduleFile  name=slides.pptx → HTTP 400 {"error":"unknown_folder"}
```

`Allowed: logo, student, experiment, experimentFile, datasetFile, partVideo, partDataset`

Everything else about Modules works today: the section renders, the list and file
rows render, the viewer reads PDF / image / text / CSV / XLSX, download works, and
the management panel creates, edits, reorders and deletes modules. Only the upload
button is inert, and it fails *honestly* — the server's own message is shown rather
than a blank failure.

---

## What is NOT blocked

- **All 20 existing videos** — unaffected. 20/20 verified playing to `ended` in real
  Chrome, byte-for-byte as uploaded.
- **The sixth experiment** — entirely client-side content; already written to
  Supabase and already live.
- **The broken-card-image fix**, the route fix, the layout change, the part GitHub
  link, the student social row and the Modules reader — all `src/`, all pure client
  code.

---

## The one command, once approved

```powershell
git add server/assetUpload.js work/verify-asset-upload.mjs work/verify-storage-rls.mjs
git commit -m "Allow SQLite datasets and add the module upload folder"
git push origin master
```

**`server/assetUpload.js` is the only file that has to be pushed for the features
to work.** The two `work/` files are the tests that cover it; push them together so
the change is not deployed without the checks that justify it.

Nothing in `src/` needs deploying for this to work — but the whole of `src/` is
also uncommitted, so pushing only `server/assetUpload.js` would deploy the upload
allowlist without the client code that uses it. **Either push all of it, or none of
it.** See the final report for the complete file list.