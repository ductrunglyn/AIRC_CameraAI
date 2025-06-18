const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export type ConnectInfo = {
    device_name: string;
    technical_link: {
        tcp_client?: {
            ip_address: string;
            port: number;
        };
        tcp_server?: {
            port: number;
        };
        serial?: {
            port: string;
            baud_rate: number;
            parity: number;
            data_bits: number;
            stop_bits: number;
        };
    };
    workstation: string;
};

export const TestConnect = async (connect: ConnectInfo) => {
    try {
        // Get authorization headers
        const headers = {
            Authorization: `Bearer ${localStorage.getItem('accessToken')}`,
            'Content-Type': 'application/json'
        };
        const response = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/devices/test-connection`, {
            method: 'POST',
            headers,
            body: JSON.stringify(connect)
        });
        //   if (!response.ok) {
        //     throw new Error("Failed to fetch device");
        //   }
        return response.json();
    } catch (error) {
        console.error('An error occurred while connect device:', error);
    }
};
