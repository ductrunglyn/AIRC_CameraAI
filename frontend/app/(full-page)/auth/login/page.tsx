'use client';

// Trang đăng nhập — thiết kế lại 11/12/2026.
//
// Ý tưởng: người đăng nhập được "nhận diện" đúng như cách hệ thống nhận diện
// người trước camera. Biểu mẫu nằm trong một khung ngắm có bốn góc; chưa đăng
// nhập thì nhãn trên khung ghi "Người lạ" (màu cam như người lạ trong hệ thống),
// bấm Đăng nhập thì một vạch quét chạy dọc khung, đúng thì khung chuyển xanh và
// chào bằng tên — giống câu chào bằng giọng nói ở cửa. Sai thì khung đỏ, rung nhẹ
// và báo lỗi ngay dưới ô nhập (không phải thông báo nổi ở góc dễ bị bỏ qua).
//
// Hai mục cũ đã bỏ vì không làm gì cả: ô "Nhớ mật khẩu" (giá trị không được dùng
// ở đâu) và liên kết "Quên mật khẩu?" (không có đích).

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Form, Field } from 'react-final-form';
import { classNames } from 'primereact/utils';
import { InputText } from 'primereact/inputtext';
import { Password } from 'primereact/password';
import { Button } from 'primereact/button';
import { useTranslation } from 'react-i18next';

import { useUserContext } from '../../../../layout/context/usercontext';
import { login } from '@/app/api/authApi';
import ClientOnly from '@/layout/components/ClientOnly';
import ChangeLangMenu from '@/layout/components/ChangeLangMenu';

type TrangThai = 'cho' | 'quet' | 'dung' | 'sai';

// Thời gian giữ câu chào trước khi chuyển trang: đủ đọc hết tên, không đủ để
// thấy là phải chờ.
const GIU_LOI_CHAO_MS = 700;

const LoginPage = () => {
    const { t } = useTranslation();
    const { setUser } = useUserContext();
    const router = useRouter();

    const [trangThai, setTrangThai] = useState<TrangThai>('cho');
    const [loi, setLoi] = useState<string | null>(null);
    const [ten, setTen] = useState('');
    const khungRef = useRef<HTMLDivElement>(null);
    const henGio = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(
        () => () => {
            if (henGio.current) clearTimeout(henGio.current);
        },
        []
    );

    const validate = (data: any) => {
        const errors: any = {};
        if (!data.username) errors.username = t('Username is required');
        if (!data.password) errors.password = t('Password is required');
        return errors;
    };

    const onSubmit = async (data: any) => {
        setLoi(null);
        setTrangThai('quet');
        try {
            const response = await login(data.username, data.password);
            localStorage.setItem('accessToken', response.accessToken);
            setTen(response.data?.detail_user?.name || response.data?.username || data.username);
            setTrangThai('dung');
            henGio.current = setTimeout(() => {
                setUser(response.data);
                router.push('/');
            }, GIU_LOI_CHAO_MS);
        } catch (error: any) {
            // Máy chủ trả câu tiếng Anh ("Invalid credentials") — dịch qua i18n; mất kết nối thì báo rõ.
            const msg = error.response?.data?.message;
            setLoi(msg ? t(msg) : t('Cannot reach the server. Please try again.'));
            setTrangThai('sai');
            rung();
        }
    };

    // Rung ngang hai nhịp khi sai. Dùng Web Animations API chứ không đổi `key`
    // để chạy lại hiệu ứng CSS: đổi key là dựng lại cả biểu mẫu, mất chữ vừa gõ.
    const rung = () => {
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        khungRef.current?.animate([{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }], { duration: 360, easing: 'ease-out' });
    };

    const nhan: Record<TrangThai, { chu: string; icon: string }> = {
        cho: { chu: t('Stranger'), icon: 'pi pi-user' },
        quet: { chu: t('Recognizing…'), icon: 'pi pi-spin pi-spinner' },
        dung: { chu: t('Hello, {{name}}', { name: ten }), icon: 'pi pi-check' },
        sai: { chu: t('Not recognized'), icon: 'pi pi-times' }
    };

    const loiO = (meta: any) => (meta.touched && meta.error ? meta.error : null);

    return (
        <ClientOnly>
            <div className="dn-trang">
                <header className="dn-dau">
                    <div className="dn-thuong-hieu">
                        <img src="/layout/images/logo_ITI.png" alt="" width={32} height={32} />
                        <img src="/layout/images/logo_AIRC.png" alt="" width={32} height={32} className="dn-logo-tron" />
                        <span>{t('Smart Camera')}</span>
                    </div>
                    <ChangeLangMenu buttonClassName="p-link text-600 flex align-items-center gap-2" />
                </header>

                <main className="dn-giua">
                    <div ref={khungRef} className={classNames('dn-khung', `is-${trangThai}`)}>
                        <span className="dn-goc dn-goc-tt" aria-hidden="true" />
                        <span className="dn-goc dn-goc-tp" aria-hidden="true" />
                        <span className="dn-goc dn-goc-dt" aria-hidden="true" />
                        <span className="dn-goc dn-goc-dp" aria-hidden="true" />
                        <span className="dn-quet" aria-hidden="true" />

                        {/* Nhãn trạng thái đặt trên mép khung, như nhãn tên trên hộp nhận diện. */}
                        <div className="dn-nhan" role="status" aria-live="polite">
                            <i className={nhan[trangThai].icon} aria-hidden="true" />
                            <span>{nhan[trangThai].chu}</span>
                        </div>

                        <div className="dn-noi-dung">
                            <h1 className="dn-tieu-de">{t('Login')}</h1>
                            <p className="dn-phu">{t('Sign in to watch the cameras and manage recognition.')}</p>

                            <Form
                                onSubmit={onSubmit}
                                initialValues={{ username: '', password: '' }}
                                validate={validate}
                                render={({ handleSubmit }) => (
                                    <form onSubmit={handleSubmit} className="dn-form" noValidate>
                                        <Field
                                            name="username"
                                            render={({ input, meta }) => (
                                                <div className="dn-o">
                                                    <label htmlFor="username">{t('Username')}</label>
                                                    <InputText
                                                        id="username"
                                                        {...input}
                                                        autoFocus
                                                        autoComplete="username"
                                                        aria-invalid={!!loiO(meta)}
                                                        aria-describedby={loiO(meta) ? 'username-loi' : undefined}
                                                        className={classNames('w-full', { 'p-invalid': !!loiO(meta) })}
                                                    />
                                                    {loiO(meta) && (
                                                        <small id="username-loi" className="p-error">
                                                            {loiO(meta)}
                                                        </small>
                                                    )}
                                                </div>
                                            )}
                                        />

                                        <Field
                                            name="password"
                                            render={({ input, meta }) => (
                                                <div className="dn-o">
                                                    <label htmlFor="password">{t('Password')}</label>
                                                    <Password
                                                        inputId="password"
                                                        {...input}
                                                        toggleMask
                                                        feedback={false}
                                                        autoComplete="current-password"
                                                        aria-invalid={!!loiO(meta)}
                                                        className={classNames('w-full', { 'p-invalid': !!loiO(meta) })}
                                                        inputClassName="w-full"
                                                    />
                                                    {loiO(meta) && <small className="p-error">{loiO(meta)}</small>}
                                                </div>
                                            )}
                                        />

                                        {loi && (
                                            <div className="dn-loi" role="alert">
                                                <i className="pi pi-exclamation-circle" aria-hidden="true" />
                                                <span>{loi}</span>
                                            </div>
                                        )}

                                        <Button type="submit" label={trangThai === 'quet' ? t('Signing in…') : t('Login')} loading={trangThai === 'quet'} disabled={trangThai === 'dung'} className="w-full dn-nut" />
                                    </form>
                                )}
                            />
                        </div>
                    </div>

                    <Link href="/guest" className="dn-khach">
                        <i className="pi pi-video" aria-hidden="true" />
                        {t('Watch the cameras without signing in')}
                    </Link>
                </main>
            </div>

            <style jsx global>{`
                /* Nền: lưới chấm rất nhạt — gợi điểm ảnh của cảm biến, không tranh
                   chỗ với biểu mẫu. */
                .dn-trang {
                    min-height: 100vh;
                    min-height: 100svh;
                    display: flex;
                    flex-direction: column;
                    background-color: var(--surface-ground);
                    background-image: radial-gradient(color-mix(in srgb, var(--text-color) 9%, transparent) 1px, transparent 1.2px);
                    background-size: 22px 22px;
                    --dn-mau: var(--primary-color);
                    --dn-cam: #c2410c;
                    --dn-xanh: #15803d;
                    --dn-do: #b91c1c;
                    --dn-ease: cubic-bezier(0.2, 0.7, 0.2, 1);
                }
                .dn-dau {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 1rem clamp(1rem, 4vw, 2.5rem);
                }
                .dn-thuong-hieu {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    font-family: var(--font-display), var(--font-family);
                    font-weight: 700;
                    font-size: 1.05rem;
                    color: var(--text-color);
                }
                .dn-logo-tron {
                    border-radius: 50%;
                }
                .dn-giua {
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    gap: 1.75rem;
                    /* 1.5rem hai bên: các góc khung thò ra 10px, cần chỗ thở với mép màn. */
                    padding: 2rem 1.5rem 4rem;
                }

                /* ---- Khung ngắm ---- */
                .dn-khung {
                    position: relative;
                    width: min(26rem, 100%);
                    padding: 2.75rem clamp(1.25rem, 5vw, 2.25rem) 2.25rem;
                    background: var(--surface-card);
                    border-radius: 6px;
                    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04), 0 18px 40px -24px rgba(30, 10, 60, 0.35);
                }
                .dn-goc {
                    position: absolute;
                    width: 26px;
                    height: 26px;
                    border: 0 solid var(--dn-goc-mau, var(--dn-mau));
                    transition: border-color 0.25s ease;
                    /* Khoảnh khắc duy nhất lúc mở trang: bốn góc từ ngoài thu vào ôm
                       lấy khung, như ống kính lấy nét. */
                    animation: dn-ngam 0.7s var(--dn-ease) 0.05s backwards;
                }
                .dn-goc-tt {
                    top: -10px;
                    left: -10px;
                    border-top-width: 3px;
                    border-left-width: 3px;
                    --dx: -18px;
                    --dy: -18px;
                }
                .dn-goc-tp {
                    top: -10px;
                    right: -10px;
                    border-top-width: 3px;
                    border-right-width: 3px;
                    --dx: 18px;
                    --dy: -18px;
                }
                .dn-goc-dt {
                    bottom: -10px;
                    left: -10px;
                    border-bottom-width: 3px;
                    border-left-width: 3px;
                    --dx: -18px;
                    --dy: 18px;
                }
                .dn-goc-dp {
                    bottom: -10px;
                    right: -10px;
                    border-bottom-width: 3px;
                    border-right-width: 3px;
                    --dx: 18px;
                    --dy: 18px;
                }
                @keyframes dn-ngam {
                    from {
                        opacity: 0;
                        transform: translate(var(--dx), var(--dy));
                    }
                }

                /* Nhãn trên mép khung, giống nhãn tên trên hộp nhận diện. */
                .dn-nhan {
                    position: absolute;
                    top: -10px;
                    left: 26px;
                    transform: translateY(-50%);
                    display: inline-flex;
                    align-items: center;
                    gap: 0.4rem;
                    padding: 0.28rem 0.6rem;
                    border-radius: 4px;
                    font-size: 0.8rem;
                    font-weight: 600;
                    color: #fff;
                    background: var(--dn-nhan-mau, var(--dn-cam));
                    transition: background-color 0.25s ease;
                    animation: dn-hien 0.3s ease 0.6s backwards;
                    max-width: calc(100% - 52px);
                }
                .dn-nhan span {
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .dn-nhan i {
                    font-size: 0.75rem;
                }
                @keyframes dn-hien {
                    from {
                        opacity: 0;
                    }
                }
                .dn-khung.is-quet {
                    --dn-nhan-mau: #6d28d9;
                }
                .dn-khung.is-dung {
                    --dn-goc-mau: var(--dn-xanh);
                    --dn-nhan-mau: var(--dn-xanh);
                }
                .dn-khung.is-sai {
                    --dn-goc-mau: var(--dn-do);
                    --dn-nhan-mau: var(--dn-do);
                }

                /* Vạch quét: chỉ chạy trong lúc chờ máy chủ trả lời. */
                .dn-quet {
                    position: absolute;
                    left: 0;
                    right: 0;
                    top: 0;
                    height: 2px;
                    background: linear-gradient(90deg, transparent, var(--dn-mau) 20%, var(--dn-mau) 80%, transparent);
                    box-shadow: 0 0 12px 1px color-mix(in srgb, var(--dn-mau) 45%, transparent);
                    opacity: 0;
                    pointer-events: none;
                }
                .dn-khung.is-quet .dn-quet {
                    animation: dn-quet 1.2s ease-in-out infinite alternate;
                }
                /* Chạy theo 'top' tính bằng % để vạch đi hết chiều cao THẬT của
                   khung — khung cao lên khi có dòng báo lỗi. */
                @keyframes dn-quet {
                    from {
                        opacity: 1;
                        top: 0;
                    }
                    to {
                        opacity: 1;
                        top: calc(100% - 2px);
                    }
                }

                /* ---- Nội dung ---- */
                .dn-tieu-de {
                    font-family: var(--font-display), var(--font-family);
                    font-size: 1.875rem;
                    font-weight: 700;
                    letter-spacing: -0.02em;
                    line-height: 1.15;
                    margin: 0 0 0.4rem;
                    color: var(--text-color);
                }
                .dn-phu {
                    margin: 0 0 1.75rem;
                    color: var(--text-color-secondary);
                    line-height: 1.5;
                }
                .dn-form {
                    display: flex;
                    flex-direction: column;
                    gap: 1.1rem;
                }
                .dn-o {
                    display: flex;
                    flex-direction: column;
                    gap: 0.4rem;
                }
                .dn-o label {
                    font-weight: 600;
                    font-size: 0.9rem;
                    color: var(--text-color);
                }
                .dn-o .p-password {
                    display: flex;
                }
                .dn-loi {
                    display: flex;
                    gap: 0.5rem;
                    align-items: flex-start;
                    padding: 0.65rem 0.75rem;
                    border-radius: 6px;
                    font-size: 0.9rem;
                    line-height: 1.4;
                    color: var(--dn-do);
                    background: color-mix(in srgb, var(--dn-do) 9%, transparent);
                    animation: dn-hien 0.2s ease;
                }
                .dn-loi i {
                    margin-top: 0.15rem;
                }
                .dn-nut.p-button {
                    margin-top: 0.4rem;
                    padding-top: 0.8rem;
                    padding-bottom: 0.8rem;
                }
                .dn-khung.is-dung .dn-nut.p-button {
                    background: var(--dn-xanh);
                    border-color: var(--dn-xanh);
                    opacity: 1;
                }

                .dn-khach {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.5rem;
                    color: var(--text-color-secondary);
                    font-weight: 500;
                    padding: 0.4rem 0.6rem;
                    border-radius: 6px;
                    transition: color 0.15s ease, background-color 0.15s ease;
                }
                .dn-khach:hover {
                    color: var(--primary-color);
                    background: color-mix(in srgb, var(--primary-color) 8%, transparent);
                }
                .dn-khach:focus-visible {
                    outline: 2px solid var(--primary-color);
                    outline-offset: 2px;
                }

                @media (prefers-reduced-motion: reduce) {
                    .dn-khung.is-quet .dn-quet {
                        animation: none;
                        opacity: 1;
                    }
                }
            `}</style>
        </ClientOnly>
    );
};

export default LoginPage;
export const dynamic = 'force-dynamic';
