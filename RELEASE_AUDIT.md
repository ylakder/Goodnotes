# Release audit

## Current update
- Returning from an opened notebook or PDF clears transient search state and restores the main library, including the save-before-leaving path.
- Pen settings now use a centered, fixed popover below the editor toolbar. The conflicting absolute positioning of the inner settings area is neutralized.
- PDF bookmark creation is icon-only.
- Bookmark navigation uses a three-line menu icon at the far end of the toolbar and opens a dedicated side drawer listing all saved page bookmarks.
- Windows uses an Electron title-bar overlay tinted to match the active Goodnotes light/dark theme.

## Checks completed
- TypeScript/TSX syntax transpilation passed for edited files.
- Electron main/preload `node --check` passed.
- CSS brace balance passed for edited stylesheets.
- ZIP integrity check passed.

## Not verified in this environment
- Full `tsc -b` / Vite production build.
- Windows NSIS installer build and runtime visual QA.
- Native Windows caption overlay behavior on the user's specific Windows theme/display scaling.
