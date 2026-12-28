import axios from 'axios';
import { lamMoiPhien } from './phien';

export const api = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_BASE_URL || 'http://192.168.88.31:8081',
    headers: {
        'Content-Type': 'application/json'
    },
    withCredentials: true
});

api.interceptors.request.use(
    (request) => {
        if (typeof window !== 'undefined') {
            const accessToken = localStorage.getItem('accessToken');
            if (accessToken) {
                request.headers['Authorization'] = `Bearer ${accessToken}`;
            }
        }
        return request;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// Làm mới phiên dùng CHUNG một đường với axios mặc định và fetch (phien.ts):
// refresh token xoay vòng, hai lần làm mới song song sẽ đá nhau ra khỏi phiên.
api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const { config, response } = error;
        if (response?.status === 401 && config && !config._retry && !config.url?.includes('/auth/login') && !config.url?.includes('/auth/refresh-token')) {
            config._retry = true;
            const accessToken = await lamMoiPhien();
            if (accessToken) {
                config.headers['Authorization'] = `Bearer ${accessToken}`;
                return api(config);
            }
        }
        return Promise.reject(error);
    }
);
