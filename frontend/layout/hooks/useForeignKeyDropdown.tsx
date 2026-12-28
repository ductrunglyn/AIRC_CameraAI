import { useQuery } from '@tanstack/react-query';
import axios from 'axios';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export async function fetchForeignKeyDropdown(endpoint: string, displayField: string) {
    const response = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/${endpoint}/dropdown`);
    const data = response.data.data || [];
    const map: Record<string, string> = {};
    const options: { label: string; value: string }[] = [];
    data.forEach((item: any) => {
        // Camera chính phải nhận ra được ở MỌI ô chọn, không chỉ ở trang quản lý
        // camera. Ô chọn chỉ nhận nhãn là chuỗi nên gắn thẳng vào nhãn — người
        // dùng thấy ngay mình đang lọc theo camera nào mà không phải mở trang khác.
        const label = item.is_main ? `${item[displayField]} — MAIN` : item[displayField];
        map[item._id] = label;
        options.push({ label, value: item._id });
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
