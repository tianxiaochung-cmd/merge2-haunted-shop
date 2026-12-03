---
inclusion: always
---

# Visual effects and assets

For new or revised visual effects, use the pixelfx skill and search the pixelfx
catalog before implementing anything. Prefer an existing effect with palette,
direction, timing, or density adjustments. If none fits, use the pixelfx
effect format and validate/export it with pixelfx tooling rather than adding a
separate handwritten effect path. Keep runtime assets local, preserve the
`file://` atlas fallback, and record the source and license in `ASSETS-CREDITS.md`.
