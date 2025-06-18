import { useQuery } from '@tanstack/react-query';
import axios from 'axios';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export async function fetchForeignKeyDropdown(endpoint: string, displayField: string) {
    const response = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/${endpoint}/dropdown`);
    const data = response.data.data || [];
    const map: Record<string, string> = {};
    const options: { label: string; value: string }[] = [];
    data.forEach((item: any) => {
        map[item._id] = item[displayField];
        options.push({ label: item[displayField], value: item._id });
    });
    return {
        map,
        options
    };
}
    
export function useForeignKeyDropdown(endpoint: string, displayField: string) {
    return useQuery({
        queryKey: [endpoint, displayField, 'dropdown'],
        queryFn: () => fetchForeignKeyDropdown(endpoint, displayField),
        staleTime: 10 * 60 * 1000 // 10 minutes, tweak as needed
    });
}
