import { getCookie } from 'cookies-next';
import { api } from '../api/api';

class KeyService {
    private baseUrl: string;

    constructor() {
        this.baseUrl = `/keys`;
    }

    async getKeys(page: number, limit: number) {
        try {
            const response = await api.get(this.baseUrl, {
                params: { page, limit },
            });
            return response.data;
        } catch (error) {
            console.error('Failed to fetch keys:', error);
            throw error;
        }
    }

    async createKeys(quantity: number) {
        try {
            const response = await api.post(this.baseUrl, { quantity }, {
            });
            return response.data;
        } catch (error) {
            console.error('Failed to create keys:', error);
            throw error;
        }
    }
}

export default new KeyService();