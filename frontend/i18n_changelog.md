# Version 2 - Changelog

## Added

- `i18n.tsx` config for i18next integration.
- JSON-based translation packs for `en` and `vi`.
- UI language toggle in `AppTopbar.tsx` with flag icons.
- Support for Toast messages with translated content.
- Parser config for auto-generating translation keys from source code.

## Refactored

- Most pages under `(main)/` converted to use `t()` from `react-i18next`.
- All static Toast messages now support multilingual display.

## Known Issues / Limitations

- Some dynamic API error messages may need mapping for translation consistency.
- Language preference is browser/session based — not yet stored in persistent user settings.
