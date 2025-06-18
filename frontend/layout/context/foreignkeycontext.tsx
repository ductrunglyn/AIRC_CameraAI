'use client';

import React, { createContext, use, useContext, useState } from 'react';
import axios from 'axios';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

interface ForeignKeyMap{
    [endpoint: string]: Record<string, string>;
}

const ForeignKeyContext = createContext<{
    dropdownMap: ForeignKeyMap;
    fetchDropdown: (endpoint: string, displayField: string) => Promise<void>;
}>({
    dropdownMap: {},
    fetchDropdown: async () => {}
});

export const ForeignKeyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [dropdownMap, setDropdownMap] = useState<ForeignKeyMap>({});

    const fetchDropdown = async (endpoint: string, displayField: string) => {
        if (dropdownMap[endpoint]) return; // Avoid fetching if already fetched
        try {
            const response = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/${endpoint}/dropdown`);
            const map: Record<string, string> = {};
            response.data.data.forEach((item: any) => {
                map[item._id] = item[displayField];
            });
            setDropdownMap((prev) => ({ ...prev, [endpoint]: map }));
        } catch (error) {
            console.error(`Error fetching ${endpoint} dropdown:`, error);
        }
    };

    return (
        <ForeignKeyContext.Provider value={{ dropdownMap, fetchDropdown }}>
            {children}
        </ForeignKeyContext.Provider>
    );
}

export const useForeignKey = () => useContext(ForeignKeyContext);

