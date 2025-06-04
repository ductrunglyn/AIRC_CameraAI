import { api } from '../api/api';
import { Base } from '@/types';

class WorkstationService {
    private baseUrl: string;

    constructor() {
        this.baseUrl = `/workstations`;
    }

    async getWorkstations(): Promise<{ data: Base.WorkstationData[]; success: boolean }> {
        try {
            const response = await api.get(this.baseUrl, {});

            return response.data;
        } catch (error) {
            console.error('Error fetching workstations:', error);
            throw error;
        }
    }
    async updateWorkstation(_id: string, name: string, path: string): Promise<{ message: string; success: boolean; data: Base.WorkstationData }> {
        try {
            const response = await api.put(
                `${this.baseUrl}/${_id}`,
                {
                    name: name,
                    path: path
                },
                {}
            );
            return response.data;
        } catch (error) {
            console.error('Error updating workstation:', error);
            throw error;
        }
    }
    async createWorkstation(_id: string, data: Partial<Base.WorkstationData>): Promise<{ message: string; success: boolean }> {
        try {
            const response = await api.put(`${this.baseUrl}/${_id}`, data, {});
            return response.data;
        } catch (error) {
            console.error('Error creating workstation:', error);
            throw error;
        }
    }

    async deleteWorkstation(_id: string, data: Partial<Base.WorkstationData>): Promise<{ message: string; success: boolean }> {
        try {
            const response = await api.put(`${this.baseUrl}/${_id}`, data, {});
            return response.data;
        } catch (error) {
            console.error('Error deleting workstation:', error);
            throw error;
        }
    }
}

export default new WorkstationService();
