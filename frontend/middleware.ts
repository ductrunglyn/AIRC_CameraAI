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
    // `models` phải nằm trong danh sách loại trừ: đó là trọng số face-api.js trong
    // public/models, trình duyệt tải bằng fetch thường. Thiếu nó thì middleware
    // chuyển hướng 307 sang trang đăng nhập và face-api nhận về HTML thay vì JSON,
    // báo "không tải được mô hình nhận diện góc mặt" dù file vẫn nằm đúng chỗ.
    // `healthz` cũng phải loại trừ: công cụ giám sát gọi nó khi chưa đăng nhập,
    // để middleware xử lý thì nó nhận 307 sang /guest và tưởng frontend vẫn khoẻ
    // dù thực tế chỉ là một lần chuyển hướng.
    matcher: ['/((?!api|healthz|_next/static|_next/image|static|layout|themes|locales|models|favicon.ico).*)']
};
