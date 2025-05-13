const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export type TestRequest = {
    test_request: {
        doctor_infor: {
            doctor_name: string;
            department: string;
            diagnostic: string;
        };
        patient_infor: {
            patient_name: string;
            dob: string;
            gender: string;
            address: string;
            insurance_info: {
                number_insurance: string;
                start_date: string;
                end_date: string;
            };
        };
    };
    test_lists: string[];
};

export const CreateTestRequest = async (test_request: TestRequest) => {
    try {
        // Get authorization headers
        const headers = {
            Authorization: `Bearer ${localStorage.getItem('accessToken')}`,
            'Content-Type': 'application/json'
        };
        const response = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/test-requests`, {
            method: 'POST',
            headers,
            body: JSON.stringify(test_request)
        });
        if (!response.ok) {
            throw new Error('Failed to fetch test request');
        }
        return response.json();
    } catch (error) {
        console.error('An error occurred while create test request:', error);
    }
};
