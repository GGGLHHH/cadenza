### 🩹 Math formulas in `@gedatou/cadenza-ai`

`@gedatou/cadenza-ai/styles.css` took the `katex` stylesheet from a newer line (^0.18, then ^0.19) than the `katex` that renders the formulas, the ^0.16 inside `@streamdown/math`. The two only fit within one 0.x line, so superscripts and subscripts came out at full size, overlines were missing and the limits of a sum were too large. This has been the case since the package was first released in 0.7.1.

The package now depends on `katex` ^0.16.27, the same range as `@streamdown/math`. Nothing to change in your app, unless you pinned or overrode `katex` yourself: keep it on 0.16.x until `@streamdown/math` moves.
