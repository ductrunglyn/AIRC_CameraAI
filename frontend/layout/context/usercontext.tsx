import { Base } from '@/types';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';

type User = Base.LoggedInUser;

const UserContext = createContext<{
    user: User | null;
    setUser: (user: User | null) => void;
    isAuthenticated: boolean;
    isLoading: boolean;
}>({
    user: null,
    setUser: () => {},
    isAuthenticated: false,
    isLoading: true
});

export const useUserContext = () => {
    const context = useContext(UserContext);
    return context;
};

export default function UserProvider({ children }: { children: React.ReactNode }) {
    const [user, setUserState] = useState<User | null>(() => null);
    const isAuthenticated = Boolean(user);
    const [isLoading, setIsLoading] = useState(true);
    const setUser = useCallback(
        (user: User | null) => {
            setUserState(user);
            localStorage.setItem('user', JSON.stringify(user));
            setIsLoading(false);
        },
        [setUserState]
    );

    useEffect(() => {
        const _user = localStorage.getItem('user');
        const daLuu = _user ? JSON.parse(_user) : null;
        setUserState(daLuu);
        setIsLoading(false);

        // Quyền lưu từ lúc đăng nhập có thể đã cũ (quản trị vừa đổi vai trò).
        // Hỏi lại backend một lần mỗi khi mở ứng dụng; chỉ cập nhật phần quyền,
        // giữ nguyên hồ sơ đã lưu.
        if (!daLuu || !localStorage.getItem('accessToken')) return;
        const API = process.env.NEXT_PUBLIC_API_BASE_URL || '/api';
        fetch(`${API}/auth/me`)
            .then((r) => (r.ok ? r.json() : null))
            .then((j) => {
                const me = j?.data;
                if (!me) return;
                setUserState((cu: any) => {
                    if (!cu) return cu;
                    const moi = { ...cu, grantAll: !!me.grantAll, permissions: me.permissions ?? [] };
                    localStorage.setItem('user', JSON.stringify(moi));
                    return moi;
                });
            })
            .catch(() => {});
    }, [setUserState]);

    return (
        <UserContext.Provider
            value={{
                user,
                setUser,
                isAuthenticated,
                isLoading
            }}
        >
            {children}
        </UserContext.Provider>
    );
}
