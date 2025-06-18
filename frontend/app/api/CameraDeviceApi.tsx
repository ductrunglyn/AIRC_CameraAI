import { Camera } from '@/types/camera';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export const AddCamreaDevice = async (camera: Camera) => {
    try {
        // Get authorization headers
        const headers = {
            Authorization: `Bearer ${localStorage.getItem('accessToken')}`,
            'Content-Type': 'application/json'
        };
        const body = JSON.stringify(camera);
        console.log('body:', body);
        const response = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/cameras`, {
            method: 'POST',
            body
        });
        if (!response.ok) {
            throw new Error('Failed to fetch device');
        }
        return response.json();
    } catch (error) {
        console.error('An error occurred while creating device:', error);
    }
};
