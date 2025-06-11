import { fetchDropdownMap } from './foreignKeyUtils';

export async function sanitizeSearchKeywords(
  rawKeywords: Record<string, any>
): Promise<Record<string, any>> {
  const cleaned: Record<string, any> = { ...rawKeywords };

  const displayKeys = Object.keys(cleaned).filter((key) => key.endsWith('_display'));

  await Promise.all(
    displayKeys.map(async (displayKey) => {
      const base = displayKey.replace('_display', '');
      const endpoint = `${base}s`; // e.g. position → positions
      const idKey = `${base}_id`;

      const dropdownMap = await fetchDropdownMap(endpoint, `${base}_display`);
      const id = Object.entries(dropdownMap).find(([_, label]) => label === cleaned[displayKey])?.[0];

      if (id) {
        cleaned[idKey] = id;
        delete cleaned[displayKey]; // Remove the display key
      }
    })
  );

  return cleaned;
}
