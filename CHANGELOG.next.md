### ⚠️ Motion 15

The packages now build on `motion` 15. The components look and behave as before; what an app has to do:

- **Move `motion` to 15 together with this release**, if the app depends on it itself. With two majors installed, both end up in the bundle, and `MotionGlobalConfig` reaches only one of them.
- **A closing popup is `inert`.** While a dialog, tooltip or collapsible animates out it can no longer be focused or clicked. A test that clicks or queries by role on its way out has to wait for it to be gone instead.
- **Check your own drawn strokes.** For a shape that animates `pathLength` with a round `strokeLinecap`, set `pathSpacing: 1` beside it. Without it Motion 15 shows a dot at the end of the path while the stroke draws. The icons of this library already do.
- **Check your own SVG shapes that animate a whole `transform` string.** Set `transformBox: 'fill-box'` and `transformOrigin: '50% 50%'` on them: Motion 15 no longer adds these, and the shape turns around the corner of the `viewBox`.

Layout and drag code now loads the first time something uses it, so a page that does neither downloads about 10 kB less (gzip). The data table's column picker follows the pointer exactly while a column is dragged; it used to sit about 5px off.
