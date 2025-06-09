# Version 3 - AJAX Input Suggestions (Planned)

## Goal

Enhance user experience on search/filter inputs by implementing real-time suggestions through **AJAX query hinting**. This allows users to see matching results as they type, without needing to press "Enter" or click "Apply".

## Target Field(s)

- `Person Full Name` in `person_managements/page.tsx` (initial implementation)
- Other fields (e.g., `camera_code`, `location_name`) to be added in future versions

## Features to be Implemented

### 1. AutoComplete Integration

- Replace static `<InputText>` fields with `AutoComplete` from **PrimeReact**
- Trigger search suggestions dynamically based on input text

### 2. Debounced API Requests

- Use `setTimeout` + `clearTimeout` to debounce input by ~300ms
- Avoid excessive calls to the backend on every keystroke

### 3. Backend Query Support

- Query API endpoint like:
  - GET /people?keyword=per00
- Handle responses and format them for `AutoComplete` (label/value)

### 4. Reusability

- Create reusable component (e.g., `AutocompleteSearch.tsx`)
- Accept props for:
- placeholder
- API function
- onSelect callback
- debounce time

## Planned File Changes

| File/Folder | Description |
|-------------|-------------|
| `layout/components/AutocompleteSearch.tsx` | New reusable AutoComplete input |
| `service/PersonService.tsx` | Add query function for person search |
| `pages/person_managements/page.tsx` | Replace `full_name` input with autocomplete |

## Technologies Used

- **React** + **PrimeReact AutoComplete**
- **Axios** for backend calls
- **TypeScript** for strict typing

## Optional Enhancements

- Highlight matching text in suggestions
- Show loading spinner while fetching
- Handle "No results found" gracefully

## Next Steps

- Finalize API behavior for person search
- Implement and test AutoComplete field
- Extend to other entities and refactor for global reuse
