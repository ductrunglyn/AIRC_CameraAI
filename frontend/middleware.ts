import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Danh sách các đường dẫn công khai
const PUBLIC_PATHS = ['/auth/login', '/auth/access', '/auth/error', '/guest'];

export function middleware(request: NextRequest) {
    const { pathname } = request.nextUrl;
    // Lấy token từ cookie (hoặc bạn có thể kiểm tra header nếu cần)
    const token = request.cookies.get('refreshToken')?.value;

    // Nếu private path và không có token thì chuyển hướng về trang guest
    if (!PUBLIC_PATHS.some((path) => pathname.startsWith(path)) && !token) {
        const guestUrl = new URL('/guest', request.url);
        return NextResponse.redirect(guestUrl);
    }

    // Nếu public path và có token thì chuyển hướng về trang chính
    if (pathname.startsWith('/auth/login') && token) {
        const mainUrl = new URL('/', request.url);
        return NextResponse.redirect(mainUrl);
    }

    return NextResponse.next();
}

// See "Matching Paths" below to learn more
export const config = {
    matcher: ['/((?!api|_next/static|_next/image|static|layout|themes|locales|demo|favicon.ico).*)']
};
