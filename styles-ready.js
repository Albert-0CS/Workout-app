// Empty on purpose. It stands right after a page's stylesheets, with no defer or async, so the browser cannot go past it
// before they have loaded. Safari needs that (2026-12-22): the blocking="render" on app-navigation.js makes it stop
// waiting for ordinary stylesheets, so it showed a page unstyled, found no @view-transition rule and swapped pages with
// no move. Chrome waits either way. docs/motion.md, tools/test-page-moves.cjs.
