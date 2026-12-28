import { NextResponse } from 'next/server';

/**
 * Sức khoẻ của frontend, dành cho công cụ giám sát.
 *
 * Đặt ở `/healthz` chứ KHÔNG phải `/api/health`: `next.config.js` có rewrite đẩy
 * mọi thứ dưới `/api/*` sang backend, nên `/api/health` là endpoint của backend.
 * Hai dịch vụ phải có hai địa chỉ riêng thì giám sát mới phân biệt được cái nào
 * chết.
 *
 * Chỉ trả lời được nghĩa là tiến trình Next còn phục vụ — đó là tất cả những gì
 * cần biết ở tầng này.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
    return NextResponse.json({
        status: 'ok',
        uptime_seconds: Math.round(process.uptime()),
        mode: process.env.NODE_ENV,
    });
}
