import { api } from '../api/api';
import { Base } from '@/types';

class DeviceService {
    private baseUrl: string;

    constructor() {
        this.baseUrl = `/devices`;
    }

    async getDevices(page: number, limit: number): Promise<{ data: Base.DeviceData[], total: number }> {
        try {
            const response = await api.get(this.baseUrl, {
                params: { page, limit }
            });
            return response.data;
        } catch (error) {
            console.error('Error fetching devices:', error);
            throw error;
        }
    }

    async createDevice(deviceData: Base.DeviceData): Promise<Base.DeviceData> {
        try {
            const response = await api.post(this.baseUrl, deviceData, {
            });
            return response.data;
        } catch (error) {
            console.error('Error creating device:', error);
            throw error;
        }
    }
    
    async deleteDevice(_id: string): Promise<void> {
        try {
            await api.put(`${this.baseUrl}/${_id}`, { status: false }, {
            });
        } catch (error) {
            console.error('Error deleting device:', error);
            throw error;
        }
    }

    async modidfyDevice(_id: string): Promise<void> {
        try {
            await api.put(`${this.baseUrl}/${_id}`, { status: false }, {
            });
        } catch (error) {
            console.error('Error deleting device:', error);
            throw error;
        }
    }
}

export default new DeviceService();