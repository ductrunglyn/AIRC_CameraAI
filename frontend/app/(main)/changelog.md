# Version 1 - Changelog

## Added

- Initial CRUD pages for the following modules:
  - `behavior/page.tsx`
  - `camera/page.tsx`
  - `location/page.tsx`
  - `person_managements/page.tsx`
  - `position/page.tsx`
  - `severity/page.tsx`
- Form dialogs for Add/Edit functionality.
- Toast notifications for feedback (e.g., success, error).
- Integrated search filter fields with:
  - `Enter` key listener (`onKeyDown`)
  - `Clear Filters` function that also resets sorting
- Pagination and sorting in DataTable using backend parameters.

## Refactored

- Unification of page layout and structure across modules.
- Created reusable action button logic.
- Standardized table, filter, and dialog patterns across entity pages.

## Fixed

- State resets on form closure.
- Inconsistent spacing and misaligned inputs in dialogs.
- Fixed scroll behavior and initial load states.

## Known Issues / Limitations

- Lacks language toggle (i18n) — only in English for now.
- No instant search or AJAX suggestion yet.
- Some repeated logic still needs to be componentized.
