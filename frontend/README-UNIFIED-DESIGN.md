# NOACare unified design update

## What changed
- Added `src/design-system.css` as the single shared visual design system.
- Added `src/components/AssessmentFrame.jsx` to provide one consistent NOACare logo header across assessment Steps 1–5.
- Updated `Dashboard.jsx` to render the original logo as an image in its existing navigation header.
- Updated `index.css` to remove the Vite starter dark-mode and oversized typography defaults.
- Updated `index.html` with the NOACare title and Poppins font loading.
- Updated `App.jsx` to use the shared assessment frame and load the unified stylesheet last.

## Install
1. Extract this ZIP.
2. Copy the contents of the `frontend` folder into your existing frontend folder, or use this extracted folder as the frontend project.
3. Confirm the logo exists at `public/assets/noacare-logo.png`.
4. Run `npm install` if dependencies are not installed.
5. Run `npm run dev`.

## Important
The existing patient, clinical, laboratory, medication, interaction and review component logic has been preserved. This update changes presentation and shared page framing only.
The old visual patch stylesheets have been removed from this package because they are no longer imported. Component-specific CSS files remain for their local layout rules, with the shared design system overriding the common brand styling.
