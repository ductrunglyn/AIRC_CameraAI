import AuthService from '@/modules/admin/service/AuthService';
import { deleteCookie, getCookie } from 'cookies-next';

// ✅ **Hàm xóa toàn bộ dữ liệu trên client**
const clearClientStorage = () => {
    console.log('🗑 Clearing all authentication data...');

    // Xóa cookies từ phía client (chỉ áp dụng với non-HttpOnly cookies)
    ['accessToken', 'refreshToken', 'permissions', 'grantAll'].forEach((cookie) => deleteCookie(cookie));

    // Xóa LocalStorage & SessionStorage
    // localStorage.clear(); 
    localStorage.removeItem('accessToken');
    localStorage.removeItem('user');
    sessionStorage.clear();
};

const getAuthHeaders = () => {
    const token = getCookie('token'); // 🔄 Đảm bảo tên token đúng

    if (!token) {
        console.warn('⚠ No token found in Cookie. Skipping authentication headers.');
        return null; // ✅ Trả về `null` thay vì throw error
    }

    return {
        Authorization: `Bearer ${token}`
    };
};

export const login = async (username: string, password: string) => {
    // Gọi login từ AuthService
    const response_data = await AuthService.login(username, password);
    return response_data;
};

export const logout = async () => {
    try {
        
        // 1️⃣ Gọi API logout từ backend
        const response = await AuthService.logout();
        const result = await response.data;
        
        if (result.success) {
            console.log('✅ Logout successful:', result.message);
        } else {
            console.error('❌ Logout failed:', result.message);
        }
        
        // 2️⃣ Xóa toàn bộ dữ liệu xác thực trên client
        clearClientStorage();
        
        // // 3️⃣ Chuyển hướng đến trang login
        // window.location.replace('/guest');
    } catch (error) {
        console.error('🚨 Error during logout:', error);
        clearClientStorage();

        setTimeout(() => {
            window.location.replace('/auth/login');
        }, 3000); // 3000ms = 3 giây
    }
};
