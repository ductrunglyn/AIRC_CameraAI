'use client';
import CameraName from '@/layout/components/CameraName';

import axios from 'axios';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Card } from 'primereact/card';
import { ProgressSpinner } from 'primereact/progressspinner';
import { Button } from 'primereact/button';
import { Panel } from 'primereact/panel';
import { Message } from 'primereact/message';
import { InputSwitch } from 'primereact/inputswitch';
import { InputNumber } from 'primereact/inputnumber';
import { SelectButton } from 'primereact/selectbutton';
import { useTranslation } from 'react-i18next';
import { useQuyen } from '@/layout/hooks/useQuyen';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

interface CameraDropdownItem {
    _id: string;
    camera_display: string;
    is_main?: boolean;
    connection_string: string;
    /** true = mở được, false = không mở được, null = chưa xác định (AI Server không phản hồi) */
    online?: boolean | null;
    status_message?: string;
    status_reason?: string;
}

/** Công tắc từng phần của mô hình AI. Mặc định chỉ bật nhận diện khuôn mặt —
 *  nhận diện hành động và xử lý khung người tốn nhiều thời gian mỗi khung hình. */
interface AiFeatures {
    face: boolean;
    person: boolean;
    action: boolean;
    /** Chào bằng giọng nói khi nhận ra người đã có trong CSDL. Cần bật `face`. */
    greet: boolean;
}

const DEFAULT_FEATURES: AiFeatures = { face: true, person: false, action: false, greet: true };

/** Một bản dịch của câu chào. `audio` là mã file WAV, null nếu máy chủ không tổng
 *  hợp được giọng nói (khi đó trình duyệt tự đọc bằng Web Speech API). */
interface GreetingVariant {
    text: string;
    audio: string | null;
}

/** Một câu chào do AI Server phát sinh.
 *
 *  `text`/`audio` ở ngoài là bản đang phát trên loa của máy đặt camera.
 *  `variants` chứa các bản theo ngôn ngữ; trang web chọn bản khớp với ngôn ngữ
 *  đang hiển thị. Người được khai `lang` riêng trong greeting_names.json chỉ có
 *  đúng một bản, nên khách nước ngoài luôn nghe tiếng Anh dù web để tiếng Việt. */
interface GreetingEvent {
    id: number;
    at: string;
    lang: string;
    text: string;
    audio: string | null;
    variants?: Record<string, GreetingVariant>;
    name: string | null;
    known: boolean;
}

/** WAV rỗng 44 byte. Phát nó ngay trong sự kiện click sẽ "mở khoá" quyền tự phát
 *  âm thanh của tab, nhờ đó các câu chào sau này phát được mà không cần bấm gì. */
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQAAAAA=';

const SOUND_PREF_KEY = 'smartcamera.greetingSound';
const VIEW_PREF_KEY = 'smartcamera.stream.view';
/** Lưới hiện tối đa ngần này camera — quá 4 thì ô nào cũng nhỏ, mà băng thông
 *  nhân lên theo số ô. */
const GRID_MAX = 4;

/** Chấm tròn báo tình trạng camera: xanh = kết nối được, đỏ = không, xám = chưa rõ. */
/** Đồng hồ HH:MM:SS chạy từng giây, cho lớp chữ trên hình camera. */
function DongHo({ className }: { className?: string }) {
    const [bay, setBay] = useState(() => new Date());
    useEffect(() => {
        const h = setInterval(() => setBay(new Date()), 1000);
        return () => clearInterval(h);
    }, []);
    return <span className={className}>{bay.toLocaleTimeString('vi-VN', { hour12: false })}</span>;
}

function StatusDot({ online }: { online?: boolean | null }) {
    const color = online === true ? '#22C55E' : online === false ? '#EF4444' : '#9CA3AF';
    return (
        <span
            className="border-circle flex-shrink-0"
            style={{
                width: 10,
                height: 10,
                backgroundColor: color,
                display: 'inline-block',
                // Quầng sáng nhẹ cho dễ thấy trên nền trắng
                boxShadow: `0 0 0 3px ${color}22`
            }}
        />
    );
}

export default function VideoFeed() {
    const { t, i18n } = useTranslation();
    const queryClient = useQueryClient();
    const { chiXem } = useQuyen();

    const [selectedCamera, setSelectedCamera] = useState<CameraDropdownItem | null>(null);
    // Ban đầu KHÔNG loading: chưa chọn camera và chưa bấm Start thì không có gì để tải.
    // Để true như trước sẽ hiện vòng xoay "Connecting..." vĩnh viễn ngay khi vào trang.
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [videoUrl, setVideoUrl] = useState<string>('');
    const videoUrlRef = useRef('');
    videoUrlRef.current = videoUrl;
    const videoRef = useRef<HTMLImageElement>(null);
    const [isRecording, setIsRecording] = useState(false);
    const [connectionStatus, setConnectionStatus] = useState<'connected' | 'disconnected' | null>(null);

    // Danh sách camera KÈM tình trạng kết nối (chấm xanh/đỏ) — HAI lần hỏi.
    //
    // 1) NHANH (probe=false, ~0,01 s): camera nào ĐANG PHÁT. Đủ để hiện hình ngay.
    // 2) ĐẦY ĐỦ (dò thử, ~5 s): camera chưa chạy có mở được không — chỉ để tô màu
    //    chấm trong ô chọn, chạy nền, KHÔNG chặn gì cả.
    //
    // Trước 2/10/2026 trang chỉ dùng lần hỏi đầy đủ. Nó phải chờ các camera RTSP
    // đã chết hết thời gian (~5 s mỗi cái), nên mở trang là đứng ~6 s với nhãn đỏ
    // OFFLINE và "Đang tải dữ liệu…" — nhìn tưởng camera hỏng.
    const fastHealth = useQuery<CameraDropdownItem[]>({
        // Dùng chung khoá với hộp ghi danh khuôn mặt (cùng một câu hỏi).
        queryKey: ['cameras', 'health', 'dang-chay'],
        queryFn: async () => (await axios.get(`${API_BASE_URL}/cameras/health`, { params: { probe: false } })).data.data,
        // 15 giây để đổi camera chính ở trang quản lý thì trang này biết ngay.
        refetchInterval: 15_000,
        // Luôn lấy lại khi mở trang: camera vừa bị xoá không được còn trong ô chọn.
        staleTime: 0,
        refetchOnMount: 'always'
    });
    const fullHealth = useQuery<CameraDropdownItem[]>({
        queryKey: ['cameras', 'health'],
        queryFn: async () => (await axios.get(`${API_BASE_URL}/cameras/health`)).data.data,
        // Mỗi lần dò phải mở thử luồng RTSP nên khá tốn; 60 giây một lần là đủ.
        refetchInterval: 60_000,
        staleTime: 30_000
    });
    // Camera đang phát: tin lần hỏi nhanh. Camera chưa chạy: lấy kết quả dò nếu đã có.
    // useMemo: mảng mới ở MỖI lần vẽ sẽ làm effect phụ thuộc [cameras] chạy liên
    // tục và giật lựa chọn camera về camera chính.
    const cameras: CameraDropdownItem[] | undefined = useMemo(
        () =>
            fastHealth.data?.map((c) => {
                if (c.status_reason === 'streaming') return c;
                const full = fullHealth.data?.find((f) => f._id === c._id);
                return full && full.status_reason !== 'streaming' ? { ...c, ...full } : c;
            }),
        [fastHealth.data, fullHealth.data]
    );
    const isCamerasLoading = fastHealth.isLoading;
    const isHealthFetching = fastHealth.isFetching || fullHealth.isFetching;
    const refetchHealth = () => {
        fastHealth.refetch();
        fullHealth.refetch();
    };

    // Xem MỘT camera, hay LƯỚI mọi camera đang phát. Nhớ lựa chọn trong trình duyệt.
    const [cheDo, setCheDo] = useState<'mot' | 'luoi'>('mot');
    useEffect(() => {
        try {
            const v = localStorage.getItem(VIEW_PREF_KEY);
            if (v === 'mot' || v === 'luoi') setCheDo(v);
        } catch {}
    }, []);
    const doiCheDo = (v: 'mot' | 'luoi') => {
        setCheDo(v);
        try {
            localStorage.setItem(VIEW_PREF_KEY, v);
        } catch {}
    };

    // useEffect(() => {
    //     // Set video URL with timestamp to prevent caching
    //     setVideoUrl(`${API_BASE_URL}/cameras/stream`);

    //     // Add a timer to check for loading status
    //     const loadingTimer = setTimeout(() => {
    //         if (isLoading) {
    //             setIsLoading(false);
    //         }
    //     }, 5000);

    //     return () => {
    //         clearTimeout(loadingTimer);
    //     };
    // }, []);

    // ===== Công tắc mô hình AI =====
    const { data: aiFeatures } = useQuery<AiFeatures>({
        queryKey: ['cameras', 'ai-features'],
        queryFn: async () => {
            const res = await axios.get(`${API_BASE_URL}/cameras/ai-features`);
            return { ...DEFAULT_FEATURES, ...(res.data?.data?.features ?? {}) };
        },
        // AI server giữ trạng thái này trong bộ nhớ, không cần hỏi lại liên tục
        staleTime: 30_000,
        retry: false
    });

    const featuresMutation = useMutation({
        mutationFn: async (patch: Partial<AiFeatures>) => {
            const res = await axios.post(`${API_BASE_URL}/cameras/ai-features`, patch);
            return { ...DEFAULT_FEATURES, ...(res.data?.data?.features ?? {}) } as AiFeatures;
        },
        onSuccess: (features) => {
            // Dùng thẳng trạng thái AI server trả về: bật "hành động" sẽ tự kéo
            // theo "phát hiện người" nên giao diện phải khớp với thực tế.
            queryClient.setQueryData(['cameras', 'ai-features'], features);
        },
        onError: (err: any) => {
            setError(err?.response?.data?.message || err?.message || t('cameraStartError'));
        }
    });

    const features = aiFeatures ?? DEFAULT_FEATURES;

    // ===== Chào bằng giọng nói =====
    // AI Server dựng câu chào và tổng hợp sẵn file WAV; ở đây chỉ hỏi định kỳ xem
    // có câu nào mới rồi phát lần lượt. Nhờ vậy người xem từ xa qua tunnel cũng
    // nghe được đúng giọng như loa của máy đặt camera.
    const [soundOn, setSoundOn] = useState(true);
    const [latestGreeting, setLatestGreeting] = useState<GreetingEvent | null>(null);

    const soundOnRef = useRef(true);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    // Thẻ audio riêng chỉ để mở khoá quyền phát — xem unlockAudio().
    const unlockRef = useRef<HTMLAudioElement | null>(null);
    const greetQueueRef = useRef<GreetingEvent[]>([]);
    const isSpeakingRef = useRef(false);
    // Mã các câu đã phát. Máy chủ trả về theo `after` nên bình thường không lặp,
    // nhưng chỉ cần một lần hỏi lỗi giữa chừng là mốc `after` lùi lại và cả loạt
    // câu cũ được đọc lại lần nữa.
    const spokenIdsRef = useRef<Set<number>>(new Set());
    // true = trang đang mở ngay trên máy đặt camera, và máy đó tự đọc ra loa.
    const localSpeakerRef = useRef(false);
    // null = chưa lấy mốc. Lần hỏi đầu tiên không gửi `after` để khỏi đọc lại
    // toàn bộ câu chào đã phát trước khi mở trang.
    const lastGreetingIdRef = useRef<number | null>(null);

    useEffect(() => {
        const saved = window.localStorage.getItem(SOUND_PREF_KEY);
        const on = saved === null ? true : saved === 'true';
        setSoundOn(on);
        soundOnRef.current = on;
    }, []);

    // Ngôn ngữ chào theo đúng ngôn ngữ đang đặt của trang. Trang có 48 ngôn ngữ
    // nhưng câu chào chỉ có tiếng Việt và tiếng Anh, nên mọi thứ tiếng khác đi
    // theo bản tiếng Anh — khớp với fallbackLng: 'en' của i18n.
    const greetingLang = i18n.language?.toLowerCase().startsWith('vi') ? 'vi' : 'en';

    /** Bản câu chào khớp ngôn ngữ trang. Người bị ép ngôn ngữ riêng chỉ có một
     *  bản duy nhất, khi đó rơi về text/audio gốc. */
    const pickVariant = (event: GreetingEvent): GreetingVariant => event.variants?.[greetingLang] ?? { text: event.text, audio: event.audio };

    // Dùng ref thay vì useCallback: hàm này được gọi lại từ chính onended của thẻ
    // audio, để trong state sẽ dính bản cũ của hàng đợi.
    const playNextGreeting = useRef<() => void>(() => {});
    playNextGreeting.current = () => {
        if (isSpeakingRef.current) return;
        const next = greetQueueRef.current.shift();
        if (!next) return;

        let settled = false;
        const done = () => {
            if (settled) return;
            settled = true;
            isSpeakingRef.current = false;
            playNextGreeting.current();
        };

        // Tắt tiếng, hoặc loa của chính máy này đang đọc rồi -> chỉ hiện chữ.
        if (!soundOnRef.current || localSpeakerRef.current) {
            done();
            return;
        }
        isSpeakingRef.current = true;
        const variant = pickVariant(next);

        // Máy chạy AI Server không phải macOS (không có lệnh `say`) thì không có
        // file WAV — để trình duyệt tự đọc. Cũng là phương án dự phòng khi tải
        // file thất bại.
        let fellBack = false;
        const speakInBrowser = () => {
            if (fellBack || settled) return;
            fellBack = true;
            const synth = window.speechSynthesis;
            if (!synth) {
                done();
                return;
            }
            const utterance = new SpeechSynthesisUtterance(variant.text);
            utterance.lang = greetingLang === 'vi' ? 'vi-VN' : 'en-US';
            // Bằng tốc độ đã đặt cho `say` ở máy chủ. Chỗ này từng để 1.5 khớp
            // với thiết lập cũ; máy chủ đã trả về tốc độ thường (175 từ/phút)
            // nhưng ở đây thì quên, nên câu chào đọc trên trình duyệt vẫn gấp
            // gáp. Hai nơi phải đi cùng nhau.
            utterance.rate = 1.0;
            utterance.onend = done;
            utterance.onerror = done;
            synth.speak(utterance);
        };

        if (!variant.audio) {
            speakInBrowser();
            return;
        }

        const el = audioRef.current ?? new Audio();
        audioRef.current = el;
        // Gỡ tay cầm CŨ trước khi đổi nguồn. Nếu không, việc gán `src` mới sẽ
        // kích hoạt onerror của lượt trước và lượt đó nhảy sang đọc bằng giọng
        // trình duyệt trong khi file mới đang phát — hai giọng chồng nhau.
        el.onended = null;
        el.onerror = null;
        el.pause();
        el.onended = done;
        el.onerror = speakInBrowser;
        el.src = `${API_BASE_URL}/cameras/greetings/audio/${variant.audio}`;
        el.play().catch(speakInBrowser);
    };

    const enqueueGreetings = (items: GreetingEvent[]) => {
        const fresh = items.filter((e) => !spokenIdsRef.current.has(e.id));
        if (!fresh.length) return;
        fresh.forEach((e) => spokenIdsRef.current.add(e.id));
        // Giữ bảng mã ở mức vừa phải; máy chủ cũng chỉ lưu 50 câu gần nhất.
        if (spokenIdsRef.current.size > 200) {
            spokenIdsRef.current = new Set([...spokenIdsRef.current].slice(-100));
        }

        // Đông người thì đọc vài câu đầu rồi thôi. Máy chủ đã chặn ở 3 câu chờ,
        // nhưng trình duyệt có hàng đợi riêng và trang mở lâu có thể tích lại.
        greetQueueRef.current.push(...fresh);
        greetQueueRef.current = greetQueueRef.current.slice(-3);

        setLatestGreeting(fresh[fresh.length - 1]);
        playNextGreeting.current();
    };

    /** Trình duyệt chỉ cho tự phát âm thanh sau khi người dùng đã tương tác.
     *  Phát một file rỗng ngay trong sự kiện click để mở khoá cho các câu sau.
     *
     *  Hai chỗ từng làm câu chào đứt giữa chừng, cùng nằm ở đây:
     *
     *  · Dùng CHUNG thẻ audio với phần phát câu chào. Gán `src = SILENT_WAV` lên
     *    thẻ đang phát là cắt ngang câu đang đọc — mà hàm này được gọi mỗi lần
     *    đổi camera và mỗi lần bấm nút thử chào.
     *  · Việc đổi src còn kích hoạt `onerror` của câu đang phát, khiến nó rơi
     *    sang đọc bằng giọng trình duyệt: hai giọng chồng lên nhau.
     *
     *  Giờ mở khoá bằng một thẻ riêng, và nếu đang có câu chào thì thôi không mở
     *  khoá nữa — quyền phát đã có sẵn rồi. */
    const unlockAudio = () => {
        if (isSpeakingRef.current) return;
        try {
            const el = unlockRef.current ?? new Audio();
            unlockRef.current = el;
            el.src = SILENT_WAV;
            el.play().catch(() => {});
        } catch {
            /* trình duyệt không cho tạo Audio — bỏ qua, còn Web Speech API */
        }
    };

    const toggleSound = () => {
        const next = !soundOn;
        setSoundOn(next);
        soundOnRef.current = next;
        window.localStorage.setItem(SOUND_PREF_KEY, String(next));
        if (next) {
            unlockAudio();
        } else {
            // Tắt là im ngay, không chờ hết câu đang đọc.
            audioRef.current?.pause();
            window.speechSynthesis?.cancel();
            greetQueueRef.current = [];
            isSpeakingRef.current = false;
        }
    };

    useEffect(() => {
        if (!isRecording || !features.greet) return;

        let cancelled = false;

        const poll = async () => {
            try {
                const after = lastGreetingIdRef.current;
                const res = await axios.get(`${API_BASE_URL}/cameras/greetings`, {
                    params: after === null ? {} : { after }
                });
                if (cancelled) return;
                const payload = res.data?.data ?? {};
                lastGreetingIdRef.current = payload.last_id ?? after ?? 0;

                // Máy đặt camera đang tự đọc ra loa, mà trang này lại mở NGAY
                // trên máy đó -> nghe hai lần, lệch nhau tới 2,5 giây (chu kỳ
                // hỏi), đúng kiểu hai người cùng nói. Bỏ phần đọc ở trình duyệt,
                // chỉ hiện chữ. Người xem từ xa không rơi vào nhánh này.
                const onCameraMachine = payload.local_speaker === true && ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
                localSpeakerRef.current = onCameraMachine;

                enqueueGreetings((payload.greetings ?? []) as GreetingEvent[]);
            } catch {
                /* AI Server chưa chạy — lần hỏi sau thử lại, không làm phiền giao diện */
            }
        };

        poll();
        const timer = setInterval(poll, 2500);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [isRecording, features.greet]);

    // Thời gian chờ trước khi chào lại cùng một người (giây).
    //
    // Đọc từ máy chủ chứ không giữ một con số mặc định ở đây: giá trị thật nằm ở
    // AI Server và được lưu xuống đĩa, nên hai nơi cùng khai là chắc chắn có lúc
    // lệch nhau mà không ai biết bên nào đúng.
    const { data: greetSettings } = useQuery<any>({
        queryKey: ['greeting-settings'],
        queryFn: async () => (await axios.get(`${API_BASE_URL}/cameras/greetings/settings`)).data.data,
        staleTime: 60_000
    });

    // Ô nhập giữ giá trị riêng trong lúc gõ, chỉ đồng bộ khi máy chủ trả số mới —
    // nếu bind thẳng vào dữ liệu truy vấn thì mỗi lần làm mới nền là con số đang
    // gõ dở bị nhảy về cũ.
    const [cooldownInput, setCooldownInput] = useState<number | null>(null);
    useEffect(() => {
        if (greetSettings?.cooldown != null) setCooldownInput(Math.round(greetSettings.cooldown));
    }, [greetSettings?.cooldown]);

    const cooldownMutation = useMutation({
        mutationFn: async (giay: number) => (await axios.post(`${API_BASE_URL}/cameras/greetings/settings`, { cooldown: giay })).data.data,
        onSuccess: (data) => {
            // Máy chủ kẹp giá trị về khoảng cho phép rồi trả lại con số THẬT —
            // hiện đúng con số đó để người dùng thấy ngay là mình gõ quá tay.
            if (data?.cooldown != null) setCooldownInput(Math.round(data.cooldown));
            queryClient.invalidateQueries({ queryKey: ['greeting-settings'] });
        },
        onError: (err: any) => setError(err?.response?.data?.message || err?.message || t('Could not save the greeting interval.'))
    });

    /** 180 giây thì khó hình dung hơn "3 phút" — hiện cả hai khi chia hết phút. */
    const formatCooldown = (giay?: number | null) => {
        if (giay == null) return '—';
        const s = Math.round(giay);
        if (s >= 60 && s % 60 === 0) return `${s} ${t('seconds')} (${s / 60} ${t('minutes')})`;
        return `${s} ${t('seconds')}`;
    };

    const testGreetingMutation = useMutation({
        // Gửi kèm ngôn ngữ đang xem để loa máy đọc đúng thứ tiếng người thử đang
        // nghe trên trình duyệt, thay vì mặc định tiếng Việt.
        mutationFn: async () => axios.post(`${API_BASE_URL}/cameras/greetings/test`, { lang: greetingLang }),
        onSuccess: (res) => {
            const event: GreetingEvent | undefined = res.data?.data?.greeting;
            if (!event) return;
            // Đánh dấu đã xử lý để vòng hỏi định kỳ không phát lại câu này lần nữa.
            lastGreetingIdRef.current = Math.max(lastGreetingIdRef.current ?? 0, event.id);
            enqueueGreetings([event]);
        },
        onError: (err: any) => {
            setError(err?.response?.data?.message || err?.message || t('Could not play the test greeting.'));
        }
    });

    // Không có công tắc "Action Recognition": phân tích hành vi đã dừng theo phạm vi
    // được duyệt (KPI 2) và bị khoá ở máy AI lẫn backend — xem
    // modules/multi_task/config.py, PHAN_TICH_HANH_VI_DA_DUNG.
    const featureToggles: { key: keyof AiFeatures; label: string }[] = [
        { key: 'face', label: t('Face Recognition') },
        { key: 'greet', label: t('Voice Greeting') },
        { key: 'person', label: t('Person Detection') }
    ];

    // Lưới an toàn: nếu 20 giây mà chưa có khung hình nào (onLoad chưa chạy), bỏ
    // lớp phủ spinner đi. Ảnh vẫn được gắn nên khi frame về là hiện ngay.
    useEffect(() => {
        if (!isLoading) return;
        const timer = setTimeout(() => setIsLoading(false), 20000);
        return () => clearTimeout(timer);
    }, [isLoading]);

    // Xử lý lỗi tải hình ảnh
    const handleImageError = () => {
        console.error('Failed to load video feed');
        setError('Không thể tải video stream. Hãy kiểm tra console để biết thêm chi tiết.');
        setIsLoading(false);
    };

    // Tải lại khung hình. Chỉ có nghĩa khi camera ĐANG chạy — nếu chưa bấm Start
    // thì endpoint stream không trả frame nào và trang sẽ treo ở "Connecting...".
    // Giờ mọi camera cùng quay một lúc, nên luồng hình phải nói RÕ xem camera nào.
    // Thiếu tham số này thì máy chủ trả khoá mặc định — tức là camera chính — và
    // chọn camera khác trong ô bên cạnh vẫn cứ hiện hình camera chính.
    const streamUrlFor = (cameraId?: string) => `${API_BASE_URL}/cameras/stream?t=${Date.now()}` + (cameraId ? `&camera_id=${cameraId}` : '');

    const retryLoadingImage = () => {
        if (!isRecording) {
            setError(t('Press Start to begin the stream'));
            return;
        }
        setError(null);
        setIsLoading(true);
        setVideoUrl(streamUrlFor(selectedCamera?._id));
    };

    // Lưu ý: dự án dùng PrimeFlex, KHÔNG có Tailwind. Các lớp kiểu `justify-between`,
    // `items-center`, `aspect-video`, `object-cover` không tồn tại nên trước đây
    // khung video bị sập chiều cao. Dùng lớp PrimeFlex + style thật thay thế.
    const headerTemplate = (
        <div className="flex justify-content-between align-items-center gap-2 p-3">
            <div className="flex align-items-center gap-2">
                <i className="pi pi-video text-2xl text-primary" />
                <h2 className="text-xl m-0 display-title">{t('Watch Stream')}</h2>
            </div>
            <div className="flex align-items-center gap-3 flex-wrap justify-content-end">
                <SelectButton
                    value={cheDo}
                    onChange={(e) => e.value && doiCheDo(e.value)}
                    options={[
                        { label: t('Single camera'), value: 'mot', icon: 'pi pi-stop' },
                        { label: t('Grid'), value: 'luoi', icon: 'pi pi-th-large' }
                    ]}
                    itemTemplate={(o) => (
                        <span className="flex align-items-center gap-2 text-sm">
                            <i className={o.icon} />
                            {o.label}
                        </span>
                    )}
                    allowEmpty={false}
                />
                {cheDo === 'luoi' ? null : isRecording && !error && !isLoading ? (
                    <Message severity="success" text={t('Streaming')} className="p-0" />
                ) : error ? (
                    <Message severity="error" text={t('Disconnected')} className="p-0" />
                ) : isLoading || isCamerasLoading ? (
                    <Message severity="info" text={t('Connecting...')} className="p-0" />
                ) : (
                    <Message severity="info" text={t('Idle')} className="p-0" />
                )}
            </div>
        </div>
    );

    // const handleStart = async () => {
    //     try {
    //         const res = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/cameras/start`, { method: 'POST' });
    //         const data = await res.json();
    //         if (data.status === 'started') {
    //             setIsRecording(true);
    //             setConnectionStatus('connected');
    //         } else {
    //             setConnectionStatus('disconnected');
    //         }
    //     } catch (err) {
    //         console.error('Error starting recording:', err);
    //         setConnectionStatus('disconnected');
    //     }
    // };

    // const handleStop = async () => {
    //     try {
    //         const res = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/cameras/stop`, { method: 'POST' });
    //         const data = await res.json();
    //         if (data.status === 'stopped') {
    //             setIsRecording(false);
    //             setConnectionStatus('disconnected');
    //         }
    //     } catch (err) {
    //         console.error('Error stopping recording:', err);
    //     }
    // };

    // Fetch camera dropdown data

    // Mutations for start/stop camera
    // AI Server tu bat camera mac dinh luc khoi dong va giu no chay lien tuc, nen
    // trang nay khong con nut Start/Stop. Chi viec bam vao camera dang phat va hien
    // luong hinh ngay. `status_reason === 'streaming'` la dau hieu duy nhat cho biet
    // camera nao that su dang quay.
    // Camera chính lần trước, để nhận ra lúc nó vừa đổi.
    const lastMainId = useRef<string | undefined>(undefined);

    useEffect(() => {
        if (!cameras?.length) return;
        // Ưu tiên CAMERA CHÍNH. Trước đây chỗ này lấy "camera đang phát đầu tiên",
        // đúng khi cả hệ thống chỉ chạy được một camera. Giờ camera nào cũng đang
        // phát nên "đầu tiên" hoá ra là camera có mã nhỏ nhất — đổi camera chính
        // sang cái khác thì trang vẫn cứ mở CAM001.
        const streaming = cameras.filter((c) => c.status_reason === 'streaming');

        // Camera đang xem vừa rớt (rút dây, mất mạng) -> DỪNG hiển thị ngay.
        //
        // Không làm việc này thì luồng hình chỉ ngừng cập nhật chứ không báo lỗi,
        // và trình duyệt cứ giữ nguyên khung cuối cùng — nhìn hệt như camera vẫn
        // đang chạy. Đó chính là "hình chết cứng mà vẫn báo Online".
        const cur = selectedCamera && cameras.find((c) => c._id === selectedCamera._id);
        if (cur && cur.status_reason !== 'streaming') {
            setVideoUrl('');
            setIsRecording(false);
            setIsLoading(false);
            setConnectionStatus('disconnected');
            setError(cur.status_message || t('Camera unavailable'));
        }

        const live = streaming.find((c) => c.is_main) ?? streaming[0];
        if (!live) return;

        // Camera chính vừa đổi -> ĐỔI LUÔN cả nguồn hình.
        //
        // Trước đây chỗ này chỉ đặt địa chỉ khi nó còn trống (`prev || ...`), nên
        // ô chọn nhảy sang camera mới mà khung hình vẫn là camera cũ, phải bấm
        // Reload mới thấy. Thẻ <img> chỉ tải lại khi src ĐỔI, nên phải kèm mốc
        // thời gian mới, không thì trình duyệt dùng lại luồng đang mở.
        const mainChanged = lastMainId.current !== undefined && lastMainId.current !== live._id;
        lastMainId.current = live._id;

        // Chỉ TỰ CHỌN camera chính khi chưa chọn gì, hoặc khi camera chính vừa đổi.
        // Trước 2/10/2026 cứ mỗi lần làm mới danh sách (15 giây) là kéo lựa chọn về
        // camera chính, nên người đang xem CAM005 thấy ô chọn nhảy về CAM001 trong
        // khi hình vẫn là CAM005.
        if (cur) {
            if (cur.status_reason === 'streaming') {
                setError(null);
                setConnectionStatus('connected');
                setIsRecording(true);
                // Camera này vừa rớt rồi chạy lại: gắn lại luồng hình của CHÍNH nó.
                if (!videoUrlRef.current) {
                    setIsLoading(true);
                    setVideoUrl(streamUrlFor(cur._id));
                }
            }
            if (!mainChanged) return;
        }
        setSelectedCamera(live);
        if (mainChanged) {
            setIsLoading(true);
            setVideoUrl(streamUrlFor(live._id));
        } else if (!videoUrlRef.current) {
            // Lần đầu gắn luồng hình: chờ khung đầu tiên rồi mới báo ONLINE.
            setIsLoading(true);
            setVideoUrl(streamUrlFor(live._id));
        }
        setIsRecording(true);
        setConnectionStatus('connected');
    }, [cameras]);

    // Camera vừa bấm Start. onSuccess không nhận được tham số đầu vào nên phải giữ
    // lại ở đây, nếu không luồng hình lại quay về camera mặc định.
    const startedCameraId = useRef<string | undefined>(undefined);

    const startCameraMutation = useMutation({
        mutationFn: async ({ camera_id, connection_string }: { camera_id: string; connection_string: string }) => {
            startedCameraId.current = camera_id;
            return axios.post(`${API_BASE_URL}/cameras/start`, { camera_id, connection_string });
        },
        onSuccess: () => {
            setIsRecording(true);
            setConnectionStatus('connected');
            setError(null);
            setVideoUrl(streamUrlFor(startedCameraId.current));
            setIsLoading(true);
        },
        onError: (err: any) => {
            setConnectionStatus('disconnected');
            setVideoUrl('');
            setIsLoading(false);
            // Hiện đúng lý do backend trả về (vd. macOS chưa cấp quyền Camera)
            // thay vì một câu báo lỗi chung chung.
            const detail = err?.response?.data?.message || err?.response?.data?.error || err?.message;
            setError(detail || t('cameraStartError'));
        }
    });

    const stopCameraMutation = useMutation({
        mutationFn: async () => {
            return axios.post(`${API_BASE_URL}/cameras/stop`);
        },
        onSuccess: () => {
            setIsRecording(false);
            setConnectionStatus('disconnected');
            // Ngắt <img> khỏi endpoint stream, nếu không trình duyệt vẫn giữ
            // kết nối MJPEG đã chết và hiện khung hình đóng băng.
            setVideoUrl('');
            setIsLoading(false);
        },
        onError: (err: any) => {
            const detail = err?.response?.data?.message || err?.message;
            setError(detail || t('cameraStopError'));
        }
    });

    // Chỉ chọn camera thôi thì CHƯA tải stream.
    // Backend chỉ đẩy frame sau khi /cameras/start chạy xong; nếu gắn <img> vào
    // /cameras/stream lúc này thì request treo vô hạn (không có header nào trả về)
    // và giao diện kẹt ở "Connecting...".
    // Chon camera nao la chuyen sang camera do luon. AI Server tu dung camera cu
    // truoc khi mo cai moi — thiet bi khong the mo hai lan cung luc.
    const handleCameraChange = (camera: CameraDropdownItem | null) => {
        if (!camera || camera._id === selectedCamera?._id) return;
        setSelectedCamera(camera);
        setVideoUrl('');
        setError(null);
        setIsLoading(true);
        unlockAudio();
        // Người xem không bật/tắt được camera (API /cameras/start chỉ dành cho quản
        // trị): chỉ xem những camera đang chạy sẵn.
        if (chiXem) {
            if (camera.status_reason === 'not_running' || camera.online === false) {
                setIsLoading(false);
                setError(t('This camera is not running. Ask an administrator to start it.'));
                return;
            }
            setIsRecording(true);
            setConnectionStatus('connected');
            setVideoUrl(streamUrlFor(camera._id));
            return;
        }
        // connection_string không còn gửi xuống trình duyệt; backend tự tra theo id.
        startCameraMutation.mutate({ camera_id: camera._id, connection_string: camera.connection_string });
    };

    // Nới bề rộng trang: cột phải ăn mất 1/3 bề ngang, giữ nguyên 80rem như cũ thì
    // khung video lại NHỎ đi (980x551 so với 1067x600 của bố cục một cột). 110rem đủ
    // để cột trái rộng hơn cả bề rộng trang cũ.
    return (
        <div className="p-2 md:p-3 mx-auto" style={{ maxWidth: '110rem' }}>
            <Panel headerTemplate={headerTemplate} className="shadow-2">
                {cheDo === 'luoi' ? (
                    <LuoiCamera
                        cameras={cameras ?? []}
                        loading={isCamerasLoading}
                        banner={latestGreeting ? pickVariant(latestGreeting).text : null}
                        onMo={(cam) => {
                            // Bấm một ô -> xem riêng camera đó, to và đủ nút điều khiển.
                            doiCheDo('mot');
                            if (cam._id !== selectedCamera?._id) {
                                setSelectedCamera(cam);
                                setError(null);
                                setIsLoading(true);
                                setVideoUrl(streamUrlFor(cam._id));
                            }
                        }}
                    />
                ) : (
                    <div className="grid">
                        {/* ---- Cột trái: hình ảnh camera ---- */}
                        <div className="col-12 lg:col-8">
                            {/* Khung video — tỉ lệ 16:9 đặt bằng CSS thật, và dùng flex để căn giữa
                    nội dung thay vì absolute (parent trước đây cao 0px nên rỗng hoàn toàn).
                    Hai giới hạn cùng áp, cái nào nhỏ hơn thì thắng: bề rộng cột, và chiều
                    cao còn trống của màn hình (suy ngược ra bề rộng qua tỉ lệ 16:9). Chỉ
                    chặn theo bề rộng thì trên màn 16:9 khung video cao tới 720px và trang
                    phải cuộn; chỉ chặn theo chiều cao thì nó tràn khỏi cột. Vì các điều
                    khiển đã dời sang cột phải, phần chiều cao dành cho video tăng từ
                    (100vh - 30rem) lên (100vh - 15rem) nên khung hình to hơn hẳn. */}
                            <div
                                className="relative w-full border-round overflow-hidden border-1 surface-border flex align-items-center justify-content-center"
                                style={{
                                    aspectRatio: '16 / 9',
                                    maxWidth: 'calc((100vh - 15rem) * 16 / 9)',
                                    minWidth: '18rem',
                                    backgroundColor: 'var(--surface-100)'
                                }}
                            >
                                {/* Ảnh phải được GẮN NGAY khi có videoUrl, kể cả trong lúc còn chờ
                        khung hình đầu tiên. Trước đây spinner render THAY CHO <img>, mà
                        isLoading chỉ tắt trong onLoad của chính <img> đó — ảnh không tồn
                        tại nên onLoad không bao giờ chạy và spinner quay vĩnh viễn. */}
                                {videoUrl && !error && <img src={videoUrl} alt={t('videoFeed')} style={{ width: '100%', height: '100%', objectFit: 'contain', backgroundColor: '#000' }} onError={handleImageError} onLoad={() => setIsLoading(false)} />}

                                {/* Chữ trên hình kiểu màn hình giám sát: tên camera, chấm "trực tiếp"
                                    và đồng hồ chạy — nhìn là biết hình đang sống hay đã đứng. */}
                                {videoUrl && !error && !isLoading && selectedCamera && (
                                    <div className="cam-osd" aria-hidden="true">
                                        <span className="cam-osd-o">
                                            <span className="cam-osd-cham" />
                                            {t('Live')}
                                        </span>
                                        <span className="cam-osd-o cam-osd-ten">{selectedCamera.camera_display}</span>
                                        <DongHo className="cam-osd-o cam-osd-gio" />
                                    </div>
                                )}

                                {isLoading && !error && (
                                    <div className="absolute flex flex-column align-items-center justify-content-center gap-3" style={{ inset: 0, backgroundColor: 'rgba(0,0,0,0.45)' }}>
                                        <ProgressSpinner strokeWidth="4" style={{ width: '50px', height: '50px' }} />
                                        <div className="font-medium text-white">{t('Connecting...')}</div>
                                    </div>
                                )}

                                {error && (
                                    <div className="flex flex-column align-items-center gap-3 px-4 text-center" style={{ maxWidth: '46rem' }}>
                                        <i className="pi pi-exclamation-circle text-4xl text-red-500" />
                                        <Message severity="error" text={error} style={{ width: '100%' }} />
                                        <Button label={t('Retry')} icon="pi pi-refresh" onClick={retryLoadingImage} className="p-button-raised p-button-sm" />
                                    </div>
                                )}

                                {!videoUrl && !error && (
                                    <div className="flex flex-column align-items-center gap-2 text-center px-4">
                                        <i className="pi pi-video text-5xl text-400" />
                                        <div className="text-600 font-medium">{selectedCamera ? t('Press Start to begin the stream') : t('Select a camera to begin')}</div>
                                        {selectedCamera && (
                                            <div className="text-500 text-sm">
                                                <CameraName name={selectedCamera.camera_display} isMain={selectedCamera.is_main} />
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Câu chào vừa phát — để biết tính năng đã chạy kể cả khi đang tắt tiếng */}
                            {latestGreeting && (
                                <div className="mt-2 flex align-items-center gap-2 border-round px-3 py-1 border-1 surface-border" style={{ backgroundColor: 'var(--surface-50)' }}>
                                    <i className={`pi ${soundOn ? 'pi-volume-up' : 'pi-volume-off'} text-primary`} />
                                    <span className="text-900 font-medium flex-1">{pickVariant(latestGreeting).text}</span>
                                    <span className="text-500 text-sm">{latestGreeting.at.slice(11, 19)}</span>
                                </div>
                            )}
                        </div>

                        {/* ---- Cột phải: mọi điều khiển, xếp dọc ---- */}
                        <div className="col-12 lg:col-4 flex flex-column gap-3">
                            {/* Danh sách camera (11/12/2026) thay cho ô chọn thả xuống: với vài
                                camera thì thấy hết một lượt kèm tình trạng từng cái, bấm một lần là
                                chuyển. Nhãn ONLINE/OFFLINE viết hoa cũ bỏ đi — tình trạng luồng đã có
                                ở đầu trang và ngay trên hình. */}
                            <section aria-labelledby="ds-camera">
                                <div className="flex align-items-center justify-content-between mb-2">
                                    <h2 id="ds-camera" className="cam-ds-tieu-de">
                                        {t('Cameras')}
                                    </h2>
                                    <Button
                                        icon="pi pi-sync"
                                        text
                                        rounded
                                        size="small"
                                        aria-label={t('Reload')}
                                        tooltip={t('Reload')}
                                        tooltipOptions={{ position: 'left' }}
                                        loading={isHealthFetching}
                                        onClick={() => {
                                            refetchHealth();
                                            retryLoadingImage();
                                        }}
                                    />
                                </div>
                                {isCamerasLoading ? (
                                    <div className="text-500 text-sm py-2">{t('Loading data...')}</div>
                                ) : (
                                    <ul className="cam-ds">
                                        {(cameras ?? []).map((cam) => {
                                            const chon = cam._id === selectedCamera?._id;
                                            const nhan = cam.status_reason === 'not_running' ? t('Not running') : cam.online === true ? t('Camera available') : cam.online === false ? t('Camera unavailable') : t('Unknown status');
                                            return (
                                                <li key={cam._id}>
                                                    <button type="button" className={`cam-ds-muc${chon ? ' is-chon' : ''}`} aria-current={chon ? 'true' : undefined} onClick={() => handleCameraChange(cam)} title={cam.status_message || nhan}>
                                                        <StatusDot online={cam.online} />
                                                        <span className="cam-ds-ten">
                                                            <CameraName name={cam.camera_display} isMain={cam.is_main} />
                                                        </span>
                                                        <span className="cam-ds-tt">{nhan}</span>
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </section>

                            {/* Công tắc mô hình AI — đổi được ngay khi camera đang chạy */}
                            <div className="surface-50 border-round p-2">
                                <div className="flex align-items-center gap-2 mb-2">
                                    <i className="pi pi-sliders-h text-primary" />
                                    <span className="font-medium text-900">{t('AI Features')}</span>
                                    {!chiXem && (
                                        <Button
                                            icon="pi pi-megaphone"
                                            className="p-button-text p-button-rounded p-button-sm ml-auto"
                                            tooltip={t('Test greeting')}
                                            tooltipOptions={{ position: 'left' }}
                                            loading={testGreetingMutation.isPending}
                                            onClick={() => {
                                                unlockAudio();
                                                testGreetingMutation.mutate();
                                            }}
                                        />
                                    )}
                                </div>
                                {/* Cột hẹp nên mỗi công tắc một dòng, không chia lưới ngang nữa. */}
                                <div className="flex flex-column gap-2">
                                    {featureToggles.map(({ key, label }) => (
                                        <div className="flex align-items-center gap-3 surface-0 border-round px-3 py-2" key={key}>
                                            <InputSwitch
                                                checked={features[key]}
                                                // Không còn nhận diện khuôn mặt thì không có tên để chào.
                                                // Người xem thấy trạng thái các công tắc nhưng không đổi được.
                                                disabled={chiXem || featuresMutation.isPending || (key === 'greet' && !features.face)}
                                                onChange={(e) => featuresMutation.mutate({ [key]: e.value } as Partial<AiFeatures>)}
                                            />
                                            <span className="text-900 font-medium text-sm">{label}</span>
                                            {key === 'greet' && (
                                                <Button
                                                    icon={soundOn ? 'pi pi-volume-up' : 'pi pi-volume-off'}
                                                    className="p-button-text p-button-rounded p-button-sm ml-auto"
                                                    // Chỉ tắt tiếng ở trình duyệt này; loa của máy đặt camera
                                                    // vẫn chào bình thường cho người đứng trước ống kính.
                                                    tooltip={soundOn ? t('Sound on in this browser') : t('Sound off in this browser')}
                                                    onClick={toggleSound}
                                                />
                                            )}
                                        </div>
                                    ))}
                                </div>
                                {/* Ô chỉnh thời gian chào lại — chỉ hiện khi công tắc chào đang bật,
                            vì tắt chào rồi thì con số này không có tác dụng gì. */}
                                {features.greet && !chiXem && (
                                    <div className="surface-0 border-round px-3 py-2 mt-2">
                                        <div className="flex align-items-center gap-2 mb-2">
                                            <i className="pi pi-clock text-primary text-sm" />
                                            <span className="text-900 font-medium text-sm">{t('Greet the same person again after')}</span>
                                        </div>
                                        <div className="flex align-items-center gap-2">
                                            <InputNumber
                                                value={cooldownInput}
                                                onValueChange={(e) => setCooldownInput(e.value ?? null)}
                                                // Bước 5 giây: dưới mức đó không ai phân biệt được, mà lại
                                                // khiến bấm mũi tên phải bấm hàng chục lần.
                                                step={5}
                                                min={greetSettings?.min ?? 5}
                                                max={greetSettings?.max ?? 7200}
                                                showButtons
                                                buttonLayout="horizontal"
                                                incrementButtonIcon="pi pi-plus"
                                                decrementButtonIcon="pi pi-minus"
                                                suffix={` ${t('seconds')}`}
                                                inputStyle={{ width: '5.5rem', textAlign: 'center' }}
                                                disabled={cooldownMutation.isPending}
                                            />
                                            <Button
                                                label={t('Save')}
                                                icon="pi pi-check"
                                                className="p-button-sm"
                                                loading={cooldownMutation.isPending}
                                                disabled={cooldownInput == null || cooldownInput === Math.round(greetSettings?.cooldown ?? -1)}
                                                onClick={() => cooldownInput != null && cooldownMutation.mutate(cooldownInput)}
                                            />
                                        </div>
                                        <div className="text-500 text-xs mt-2">
                                            {t('Currently')}: {formatCooldown(greetSettings?.cooldown)} · {t('default')} 180 {t('seconds')}
                                        </div>
                                    </div>
                                )}
                                <div className="text-500 text-xs mt-2">{t('Turn off what you do not need to speed up detection')}</div>
                            </div>
                        </div>
                    </div>
                )}
            </Panel>
        </div>
    );
}

/** LƯỚI xem nhiều camera cùng lúc — mỗi camera ĐANG PHÁT một ô, tối đa GRID_MAX.
 *
 *  Mỗi ô là một luồng MJPEG riêng, nên băng thông nhân theo số ô. Ô trong lưới
 *  xin ít khung hơn (?fps=) — nhỏ thế thì 4–5 khung/giây là đủ theo dõi — và máy
 *  chủ chỉ gửi khung MỚI, không gửi lại khung trùng. Đo 2/10/2026: một camera
 *  ~4 Mbps ở đủ tốc độ, ~3 Mbps ở 5 khung/giây. */
function LuoiCamera({ cameras, loading, banner, onMo }: { cameras: CameraDropdownItem[]; loading: boolean; banner: string | null; onMo: (cam: CameraDropdownItem) => void }) {
    const { t } = useTranslation();
    // Camera chính lên đầu, còn lại theo tên.
    const dangPhat = cameras.filter((c) => c.status_reason === 'streaming').sort((a, b) => Number(!!b.is_main) - Number(!!a.is_main) || a.camera_display.localeCompare(b.camera_display));
    const hien = dangPhat.slice(0, GRID_MAX);
    const tat = cameras.filter((c) => c.status_reason !== 'streaming');
    const fps = hien.length >= 3 ? 4 : 5;
    // Một nguồn thời gian cho mọi ô, để src không đổi qua mỗi lần vẽ lại.
    const [moc] = useState(() => Date.now());

    if (loading) {
        return (
            <div className="flex align-items-center justify-content-center gap-3 p-6 text-600">
                <ProgressSpinner strokeWidth="4" style={{ width: '36px', height: '36px' }} />
                {t('Connecting...')}
            </div>
        );
    }

    return (
        <div className="flex flex-column gap-3">
            {banner && (
                <div className="flex align-items-center gap-2 border-round px-3 py-1 border-1 surface-border" style={{ backgroundColor: 'var(--surface-50)' }}>
                    <i className="pi pi-volume-up text-primary" />
                    <span className="text-900 font-medium flex-1">{banner}</span>
                </div>
            )}

            {hien.length === 0 ? (
                <div className="flex flex-column align-items-center gap-2 p-6 text-center">
                    <i className="pi pi-video text-5xl text-400" />
                    <div className="text-600 font-medium">{t('No camera is streaming')}</div>
                </div>
            ) : (
                <div className="grid">
                    {hien.map((cam) => (
                        <div key={cam._id} className={hien.length === 1 ? 'col-12' : 'col-12 md:col-6'}>
                            <OCamera cam={cam} src={`${API_BASE_URL}/cameras/stream?t=${moc}&camera_id=${cam._id}&fps=${fps}`} onMo={() => onMo(cam)} />
                        </div>
                    ))}
                </div>
            )}

            {(dangPhat.length > GRID_MAX || tat.length > 0) && (
                <div className="text-500 text-sm flex flex-wrap gap-3">
                    {dangPhat.length > GRID_MAX && (
                        <span>
                            <i className="pi pi-info-circle mr-1" />
                            {t('Showing')} {GRID_MAX}/{dangPhat.length} {t('streaming cameras')}
                        </span>
                    )}
                    {tat.length > 0 && (
                        <span>
                            <i className="pi pi-power-off mr-1" />
                            {t('Not running')}: {tat.map((c) => c.camera_display.split(' - ')[0]).join(', ')}
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}

/** Một ô trong lưới: tên camera ở trên, hình ở dưới, bấm để xem riêng. */
function OCamera({ cam, src, onMo }: { cam: CameraDropdownItem; src: string; onMo: () => void }) {
    const { t } = useTranslation();
    const [cho, setCho] = useState(true);
    const [loi, setLoi] = useState(false);
    const [lan, setLan] = useState(0);
    return (
        <div className="border-1 surface-border border-round overflow-hidden" style={{ backgroundColor: 'var(--surface-0)' }}>
            <div className="flex align-items-center gap-2 px-3 py-2 border-bottom-1 surface-border">
                <StatusDot online={!loi} />
                <CameraName name={cam.camera_display} isMain={cam.is_main} className="flex-1 font-medium" />
                <Button icon="pi pi-window-maximize" rounded text size="small" tooltip={t('View this camera')} tooltipOptions={{ position: 'left' }} onClick={onMo} />
            </div>
            <div className="relative flex align-items-center justify-content-center cursor-pointer" style={{ aspectRatio: '16 / 9', backgroundColor: '#000' }} onClick={onMo} title={t('View this camera') as string}>
                {!loi && (
                    <img
                        key={lan}
                        src={lan ? `${src}&r=${lan}` : src}
                        alt={cam.camera_display}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        onLoad={() => setCho(false)}
                        onError={() => {
                            setCho(false);
                            setLoi(true);
                        }}
                    />
                )}
                {cho && !loi && (
                    <div className="absolute flex flex-column align-items-center gap-2 text-white" style={{ inset: 0, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)' }}>
                        <ProgressSpinner strokeWidth="4" style={{ width: '32px', height: '32px' }} />
                        <span className="text-sm">{t('Connecting...')}</span>
                    </div>
                )}
                {loi && (
                    <div className="flex flex-column align-items-center gap-2 text-white">
                        <i className="pi pi-exclamation-circle text-3xl text-red-400" />
                        <span className="text-sm">{t('Disconnected')}</span>
                        <Button
                            label={t('Retry')}
                            icon="pi pi-refresh"
                            size="small"
                            onClick={(e) => {
                                e.stopPropagation();
                                setLoi(false);
                                setCho(true);
                                setLan((n) => n + 1);
                            }}
                        />
                    </div>
                )}
            </div>
        </div>
    );
}
