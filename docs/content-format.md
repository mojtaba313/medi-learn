# Note and ZIP Content Format

This document defines the JSON and ZIP formats accepted by the admin importer and
is intended to be used as a prompt/reference for AI content generation.

## Storage model

- Note metadata, blocks, questions, flashcards, progress and annotations are stored in PostgreSQL.
- Images and PDFs are uploaded to GitHub (Contents API) under `GITHUB_BUCKET_DIR`.
- The importer never writes files to the local filesystem.
- The note `id` becomes the URL slug: `/modules/{id}`. Use a stable ASCII slug.
- Every note uses the structured block format (`blocks`). There is no image-only or
  page-by-page PDF mode; scanned pages must be added as `image` blocks inside the
  normal structure.

## Accepted ZIP layouts

### 1. Single-note bundle (recommended)

```text
my-note.zip
├── note.json
└── assets/
    ├── page-001.jpg
    └── page-002.jpg
```

`note.json` contains the full note, including `blocks`, `questions`, `flashcards`
and an `assets` manifest.

### 2. Module bundle

```text
my-module.zip
├── module.json
├── lessons/
│   ├── 01-introduction.json
│   ├── 02-pathology.json
│   └── 03-treatment.json
└── assets/
    ├── figure-1.jpg
    └── figure-2.jpg
```

- `module.json` contains note-level metadata, questions, flashcards, assets and
  optional settings.
- Each file in `lessons/` is a lesson object with `id`, `title`, `order`, `blocks`.
- Lessons are sorted by `order` and merged into one note.
- Every lesson title is inserted as a level-2 heading, which creates the virtual
  lesson split in the reader.
- Lesson block IDs are rewritten with a suffix, so IDs only need to be unique
  within each lesson.

### 3. Lessons without a module manifest

A ZIP containing only JSON lesson files (objects with `id` and `blocks`) is also
accepted. The app creates a generated note ID and a generic title.

ZIP entries may be nested inside a root folder. Files are matched by basename, so
both `note.json` and `my-bundle/note.json` work. `__MACOSX` and dotfiles are ignored.

## Note object

```json
{
  "id": "genetics-chapter-1",
  "title": "فصل اول: ژنتیک پایه",
  "cardTitle": "ژنتیک پایه",
  "description": "خلاصه فصل اول",
  "order": 1,
  "number": 1,
  "eyebrow": "ژنتیک",
  "cardDescription": "توضیح کوتاه برای کارت",
  "pills": ["ژنتیک", "پاتولوژی"],
  "footer": "منبع: Robbins",
  "quiz": {
    "title": "آزمون فصل اول",
    "description": "سوالات مرور",
    "navLabel": "آزمون"
  },
  "references": {
    "title": "منابع",
    "intro": "مطالعه بیشتر",
    "html": "<p>Robbins Basic Pathology</p>"
  },
  "gallery": null,
  "blocks": [],
  "assets": [],
  "questions": [],
  "flashcards": [],
  "searchText": "متن جستجو (اختیاری)"
}
```

### Required fields

| Field | Type | Notes |
|---|---|---|
| `id` | string | Required, max 120 chars, only `A-Z a-z 0-9 _ . -` |
| `title` | string | Required |
| `description` | string | Defaults to `""` |
| `blocks` | array | Optional, max 5000 blocks |

### Format

Notes have a single content format: structured blocks. `blocks` is the only
content model the reader renders, so a note whose pages are scanned images should
place each page as an `image` block (optionally with a `heading`) rather than using
a different mode.

## Block types

Every block has a unique `id` and a `type`.

### Heading

```json
{ "id": "b1", "type": "heading", "level": 2, "text": "عنوان درس" }
```

`level` must be `2`, `3` or `4`. Only level-2 headings create separate lessons.

### Paragraph

```json
{ "id": "b2", "type": "paragraph", "text": "متن پاراگراف" }
```

### List

```json
{ "id": "b3", "type": "list", "ordered": false, "items": ["آیتم ۱", "آیتم ۲"] }
```

### Image

```json
{
  "id": "b4",
  "type": "image",
  "assetId": "figure-1",
  "alt": "توضیح جایگزین",
  "caption": "شکل ۱ — نمای میکروسکوپی"
}
```

`assetId` must exactly match an entry in the assets manifest or the filename stem
of an uploaded asset.

### Table

```json
{
  "id": "b5",
  "type": "table",
  "headers": ["ستون ۱", "ستون ۲"],
  "rows": [["مقدار ۱", "مقدار ۲"]]
}
```

### Callout

```json
{
  "id": "b6",
  "type": "callout",
  "tone": "warning",
  "title": "نکته مهم",
  "text": "متن هشدار"
}
```

`tone` is one of `info`, `warning`, `success`, `danger`.

### Quote

```json
{ "id": "b7", "type": "quote", "text": "نقل قول", "cite": "منبع" }
```

### Code

```json
{ "id": "b8", "type": "code", "language": "text", "text": "محتوا" }
```

### Divider

```json
{ "id": "b9", "type": "divider" }
```

## Assets manifest

```json
{
  "assets": [
    {
      "assetId": "figure-1",
      "fileName": "figure-1.jpg",
      "kind": "IMAGE",
      "mimeType": "image/jpeg",
      "width": 1200,
      "height": 800
    }
  ]
}
```

- `assetId` is the logical reference used by image blocks.
- `fileName` must match the uploaded file's basename for ZIP imports.
- `kind` is normally `IMAGE` or `PDF`.
- `width` and `height` are optional. The UI measures the real image after loading,
  but providing them avoids layout jumps.
- `storageKey` is optional and only needed when the file already exists in GitHub.

Supported asset extensions: `png`, `jpg`, `jpeg`, `webp`, `gif`, `svg`, `pdf`.

## Questions

```json
{
  "questions": [
    {
      "topic": "Human Genome",
      "blockId": "b2",
      "question": "کدام گزینه صحیح است؟",
      "choices": ["گزینه ۱", "گزینه ۲", "گزینه ۳", "گزینه ۴"],
      "correct": 1,
      "why": "توضیح پاسخ صحیح"
    }
  ]
}
```

- `choices` must contain four options.
- `correct` is zero-based (`0` = first choice).
- `topic` and `blockId` are optional.

## Flashcards

```json
{
  "flashcards": [
    { "term": "مارفان", "definition": "اختلال بافت همبند" }
  ]
}
```

## Module object

`module.json` uses the same note-level fields as above, plus assets. Lesson files
are separate:

```json
{
  "id": "lesson-1",
  "title": "ژنوم انسانی",
  "order": 1,
  "blocks": [
    { "id": "p1", "type": "paragraph", "text": "..." }
  ]
}
```

When merged, the reader displays lesson 1 as a level-2 section. Do not add a
duplicate level-2 heading at the start of a lesson unless you want a nested section.

## Complete minimal example

`note.json`:

```json
{
  "id": "example-note",
  "title": "جزوه نمونه",
  "cardTitle": "جزوه نمونه",
  "description": "یک جزوه آزمایشی",
  "blocks": [
    { "id": "h1", "type": "heading", "level": 2, "text": "مقدمه" },
    { "id": "p1", "type": "paragraph", "text": "این یک پاراگراف است." },
    {
      "id": "img1",
      "type": "image",
      "assetId": "figure-1",
      "caption": "شکل نمونه"
    }
  ],
  "assets": [
    {
      "assetId": "figure-1",
      "fileName": "figure-1.jpg",
      "kind": "IMAGE",
      "mimeType": "image/jpeg"
    }
  ],
  "questions": [
    {
      "question": "پاسخ صحیح کدام است؟",
      "choices": ["الف", "ب", "ج", "د"],
      "correct": 0,
      "why": "توضیح"
    }
  ],
  "flashcards": [
    { "term": "واژه", "definition": "تعریف" }
  ]
}
```

ZIP:

```text
example-note.zip
├── note.json
└── assets/
    └── figure-1.jpg
```

## Uploading

1. Sign in as an admin.
2. Open `/admin/modules`.
3. Upload the ZIP.
4. After import, use `/admin/modules/{id}` to edit metadata, upload assets, or delete the note.

The import API is `POST /api/modules/import` and accepts either:

- `multipart/form-data` with a `zip` file, or
- a JSON body shaped as `{ "note": { ... } }` / `{ "module": ..., "lessons": [...] }`
  when no new binary assets are required.

## Validation rules

- Note IDs must match `^[\w.-]+$`.
- Block IDs must be unique within the final note; the importer rewrites lesson block IDs.
- Every `image.assetId` must resolve to an asset.
- Every listed asset in a ZIP must either have a matching file or a `storageKey`.
- Blocks are limited to 5000, block text to 200,000 characters.
- Prefer UTF-8 JSON and ASCII asset filenames.

## AI generation prompt template

```text
Generate a medical study note as a single note.json file plus an assets manifest.
Rules:
- Return valid JSON only.
- The note must have a stable ASCII id (lowercase, hyphens).
- Use only these block types: heading(level 2-4), paragraph, list, image, table,
  callout, quote, code, divider.
- Give every block a unique id.
- Each image block must reference an assetId listed in assets.
- questions[].choices must contain exactly 4 strings.
- questions[].correct is zero-based (0-3).
- Include flashcards with term/definition.
- Keep level-2 headings for major sections; create separate lesson JSON files if
  producing a module bundle.
Output:
1. note.json (or module.json + lessons/*.json)
2. A list of required asset filenames under assets/
```
