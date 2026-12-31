### 🔥 Fewer renders, a lighter first screen

No API changed, and the components look and behave as before, except for two things inside `DataTable` cells and `InfiniteSelect` rows. A cell is now rendered again only for a new `cell` function, a new item, or a result that differs from what it shows; a row likewise, with `renderItem`. So check for these:

- **A component in a cell that reads something by itself while it renders is no longer refreshed along with the table**: the clock, a module variable, an i18next instance as react-i18next's `<Trans>` does. Read the value in `cell` and pass it down, let the component subscribe to it, or give the column a new `cell` when it changes.
- **The callbacks it gets under `on…` are functions that forward to yours**, so that a press calls the latest one even in a cell that was not rendered again. Comparing one with `===` to another function no longer works, and a function named `on…` that is called while rendering (like antd's `onRow`) does not render the cell when it alone changes.

Nothing else needs a change: `cell` is still called on every render, so what it reads is current, and an item changed in place is noticed. What is worth knowing:

- **Tables profit when `cell` is the same function between renders.** Keep the column definitions outside the component or in `useMemo`, and the callbacks they use in `useCallback`; with a new `cell` every time a table renders as much as before. Wrapping the columns in new objects on the way (`columns.map(column => ({ ...defaults, ...column }))`) is fine.
- **`Spinner` runs on the browser's `animate()` instead of Motion**, with the same shape and timing, and stands still inside a hidden `LoadingOverlay` or an idle `Button`. `TooltipProvider` is a module of its own. An app whose entry uses only these no longer has Motion and the popups in it.
