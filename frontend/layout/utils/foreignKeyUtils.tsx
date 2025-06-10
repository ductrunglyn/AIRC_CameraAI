import axios from 'axios';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

// Simple in-memory cache
const dropdownCache: Record<string, Record<string, string>> = {};

export function clearDropdownCache(endpoint?: string, displayField?: string) {
  if (endpoint && displayField) {
    const key = `${endpoint}::${displayField}`;
    delete dropdownCache[key];
  } else {
    // Clear all
    Object.keys(dropdownCache).forEach((k) => delete dropdownCache[k]);
  }
}

export async function fetchDropdownMap(
  endpoint: string,
  displayField: string
): Promise<Record<string, string>> {
  const cacheKey = `${endpoint}::${displayField}`;
  if (dropdownCache[cacheKey]) {
    return dropdownCache[cacheKey];
  }
  try {
    const response = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/${endpoint}/dropdown`);
    const data = response.data.data || [];
    const map: Record<string, string> = {};
    data.forEach((item: any) => {
      map[item._id] = item[displayField];
    });
    return map;
  } catch (error) {
    console.error(`Error fetching ${endpoint} dropdown:`, error);
    return {};
  }
}

export function getIdFromDisplayValue(map: Record<string, string>, display: string): string | undefined {
  return Object.entries(map).find(([_, v]) => v === display)?.[0];
}