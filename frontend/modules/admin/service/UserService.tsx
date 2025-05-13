import axios from 'axios';
import { api } from '../api/api';
import { Base } from '@/types';

class UserService {
    private baseUrl: string;

    constructor() {
        this.baseUrl = '/users';
    }

    async getUsers(page: number, limit: number): Promise<{ data: any[]; total: number; limit: number; pages: number }> {
        const response = await api.get(this.baseUrl, {
            params: { page, limit }
        });
        const { data, total, limit: responseLimit, pages } = response.data;
        return { data, total, limit: responseLimit, pages };
    }

    async getUserById(_id: string): Promise<any> {
        const response = await api.get(`${this.baseUrl}/${_id}`);
        return response.data;
    }

    async createUser(user: { username: string; roles: Base.Role[]; password: string; detail_user: { user_code: string; name: string; birth_date: string; address: string; gender: string } }): Promise<any> {
        const roles = user.roles.map((role) => role._id);
        const userData = { ...user, roles, detail_user: user.detail_user };
        console.log('Request data:', JSON.stringify(userData, null, 2)); // Log dữ liệu gửi đi với định dạng đẹp
    
        try {
            const response = await api.post(this.baseUrl, userData);
            console.log('Response data:', JSON.stringify(response.data, null, 2)); // Log phản hồi từ server với định dạng đẹp
            return response.data;
        } catch (error) {
            if (axios.isAxiosError(error) && error.response) {
                console.error('Error response from server:', JSON.stringify(error.response.data, null, 2)); // Log chi tiết lỗi từ server
            } else {
                console.error('Error creating user:', error);
            }
            throw error;
        }
    }

    async addRoleToUser(userId: string, roles: string): Promise<any> {
        const response = await api.patch(`${this.baseUrl}/${userId}/add-role`, { roles });
        return response.data;
    }

    async deleteRoleFromUser(userId: string, roles: string): Promise<any> {
        const response = await api.patch(`${this.baseUrl}/${userId}/delete-role`, { roles });
        return response.data;
    }

    async changeUserStatus(_id: string, status: boolean): Promise<any> {
        const response = await api.put(`${this.baseUrl}/${_id}/change-status`, { status });
        return response.data;
    }

    async updateUser(userId: string, userData: { name?: string; password?: string; roles?: string[] }): Promise<any> {
        const response = await api.put(`${this.baseUrl}/${userId}`, userData);
        return response.data.data;
    }

    async changeManyUserStatus(userIds: string[], status: boolean): Promise<any> {
        const response = await api.post(`${this.baseUrl}/change-many-status`, { userIds, status });
        return response.data;
    }
}

export default UserService;