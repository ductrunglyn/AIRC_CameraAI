const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export const GetTestLists = async (page: number, limit: number) => {
    try {
        // Get authorization headers
        const headers = {
            Authorization: `Bearer ${localStorage.getItem('accessToken')}`,
            'Content-Type': 'application/json'
        };

        // Send a GET request to the backend workstations endpoint
        const response = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/test-lists?page=${page}&limit=${limit}`, {
            method: 'GET',
            headers
        });

        // Parse the response
        const result = await response.json();

        if (response.ok) {
            console.log('Test Lists fetched successfully:', result);
            return result;
        } else {
            console.error('Failed to fetch Test Lists:', result.message);
        }
    } catch (error) {
        console.error('An error occurred while fetching Test Lists:', error);
    }
};
