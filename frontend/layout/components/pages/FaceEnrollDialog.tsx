'use client';

/**
 * Lấy dữ liệu khuôn mặt để huấn luyện — hai đường vào, một giao diện.
 *
 * Tab "Quay trực tiếp" dùng khi người đó đang đứng trước camera. Quay một đoạn
 * video liên tục; trong lúc quay, face-api.js đo hướng mặt mỗi 200 ms và đánh dấu
 * dần 5 góc: chính diện, trái, phải, trên, dưới. Đủ cả 5 góc thì tự dừng và gửi
 * lên ngay. Đủ 4 góc (80%) thì chờ tới giây thứ 20 rồi cũng gửi — góc thứ năm là
 * góc người chưa quen làm mãi không xong, bắt đủ cả năm chỉ khiến họ bị huỷ sạch
 * và phải quay lại từ đầu. Quá 60 giây mà chưa nổi 4 góc thì mới HUỶ và bắt làm
 * lại — quay lâu chỉ sinh thêm hàng trăm khung gần giống hệt nhau.
 *
 * Tab "Tải lên" dùng khi admin thêm người TỪ XA, người đó không có mặt. Nhận sẵn
 * một đoạn video (đi cùng đường xử lý với đoạn vừa quay: máy chủ tách mặt bằng
 * YOLO) hoặc một bộ ảnh (vào thẳng bộ ảnh của người đó, không cần tách).
 *
 * Ảnh 5 góc ở tab quay KHÔNG phải dữ liệu huấn luyện, chỉ để chứng minh đoạn video
 * đủ đa dạng. Khuôn mặt thật đưa vào mô hình do máy chủ tách từ video.
 *
 * Khác nhau duy nhất giữa hai nguồn camera nằm ở chỗ AI QUAY:
 *
 *   Webcam trình duyệt  MediaRecorder quay ngay trong trình duyệt, xong thì
 *                       upload cả file lên.
 *   Camera hệ thống     Trình duyệt không mở được RTSP, nên AI Server quay hộ và
 *                       đẩy khung xem trước qua Redis; trình duyệt hiện luồng
 *                       MJPEG đó và chạy đúng thuật toán đo góc lên nó.
 *                       Chọn camera nào thì luồng phát trực tiếp của camera đó bị
 *                       dừng để nhả thiết bị.
 */

import axios from 'axios';
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { ProgressBar } from 'primereact/progressbar';
import { Message } from 'primereact/message';
import { Dropdown } from 'primereact/dropdown';
import { Tag } from 'primereact/tag';
import { TabView, TabPanel } from 'primereact/tabview';
import { FileUpload } from 'primereact/fileupload';
import { useTranslation } from 'react-i18next';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

type FaceApi = typeof import('face-api.js');
type Direction = 'Front' | 'Left' | 'Right' | 'Up' | 'Down';

const DIRECTIONS: Direction[] = ['Front', 'Left', 'Right', 'Up', 'Down'];
// Giữ KHOÁ dịch ở đây chứ không giữ chữ đã dịch: hằng số này nằm ngoài component
// nên chạy đúng một lần lúc nạp mô-đun, đổi ngôn ngữ sau đó sẽ không cập nhật.
// Dịch lúc hiển thị bằng t(DIRECTION_KEY[d]).
const DIRECTION_KEY: Record<Direction, string> = {
    Front: 'Front',
    Left: 'Turn left',
    Right: 'Turn right',
    Up: 'Look up',
    Down: 'Look down'
};

/** Ngưỡng phân loại hướng mặt, giữ nguyên như bộ chụp ảnh cũ trong ImageDialog. */
const THRESHOLDS = {
    noseXOffset: 0.2,
    noseXOffsetStraight: 0.05,
    verticalUp: 0.24,
    verticalDown: 0.62,
    verticalStraightMin: 0.44,
    verticalStraightMax: 0.58
};

/** Quá mốc này mà vẫn chưa đủ số góc TỐI THIỂU thì coi như quay hỏng. */
const MAX_SECONDS = 60;

/** Bao nhiêu góc thì đủ để lưu. Bốn trên năm là 80%.
 *
 *  Góc thứ năm là góc người chưa quen làm mãi không xong — hay gặp nhất là "cúi
 *  xuống", vì cúi làm mắt khuất dưới mí và face-api không còn phân loại được.
 *  Bắt đủ cả năm nghĩa là họ loay hoay tới giây thứ 60 rồi bị huỷ sạch và phải
 *  quay lại từ đầu; bốn góc đã cho mô hình đủ đa dạng để nhận chắc.
 */
const MIN_DIRECTIONS = 4;

/** Đủ số góc tối thiểu rồi thì chờ thêm tới mốc này cho góc cuối, rồi lưu.
 *
 *  Hai mốc chứ không phải một: người quay nhanh lấy đủ cả năm góc trong khoảng
 *  hai chục giây, dừng ngay khi vừa đủ bốn là vứt đi một góc lẽ ra lấy được không
 *  tốn gì. Người loay hoay thì kẹt ở đúng một góc, và bắt họ chờ tới 60 giây rồi
 *  báo hỏng là cách chắc chắn khiến không ai muốn dùng nữa.
 */
// Rút từ 30 xuống 20 giây ngày 29/9/2026 theo yêu cầu: thêm nhiều người liền
// nhau thì mỗi người chờ thêm 10 giây là đáng kể. Điều kiện 4 góc tối thiểu giữ
// nguyên — đó mới là thứ quyết định mô hình có đủ đa dạng để nhận chắc hay không.
const SOFT_SECONDS = 20;

/** Dưới mức này thì mô hình khó học được mặt; cảnh báo nhưng không chặn, vì người
 *  đó có thể đã có sẵn ảnh từ lần trước. */
const SUGGESTED_IMAGES = 10;

/**
 * Chỉ quay DẢI DỌC 9:16 ở giữa khung hình webcam.
 *
 * Khung ngang 16:9 thì người đứng cạnh, ngang hàng với người được thêm, cũng lọt
 * vào video — hai khuôn mặt to bằng nhau, không có cách nào biết ai là người cần
 * thêm. Cắt lấy dải giữa thì người đứng cạnh nằm ngoài video ngay từ đầu, và người
 * được thêm chỉ cần đứng giữa camera; admin nhìn màn hình thấy lệch là nhắc được.
 * (Oval kiểu app ngân hàng đã thử và bỏ ngày 29/9/2026: người được thêm không nhìn
 * thấy màn hình nên không tự căn được.)
 *
 * Camera hệ thống cắt đúng dải này ở máy chủ (dai_doc_giua trong face_capture.py).
 * Bề ngang làm tròn xuống số CHẴN — bộ mã hoá video không nhận bề ngang lẻ.
 */
function daiDocGiua(w: number, h: number) {
    const rong = Math.floor((h * 9) / 16 / 2) * 2;
    if (rong <= 0 || rong >= w) return { x0: 0, rong: w };
    return { x0: Math.floor((w - rong) / 4) * 2, rong };
}

/** Dải dọc chỉ còn khoảng 1/3 số điểm ảnh của khung ngang, nên 1 Mbps cho chất
 *  lượng mỗi điểm ảnh như khung đầy đủ ở khoảng 3 Mbps. Mặc định của trình duyệt là
 *  khoảng 2,5 Mbps: đo ngày 29/9/2026, một lượt quay 52 giây ra 16,5 MB và mất 74
 *  giây chỉ để TẢI LÊN — lâu hơn cả thời gian quay. */
const VIDEO_BITS_PER_SECOND = 1_000_000;

const DA_NHAN =
    'Lưu thành công. Hệ thống đang tách khuôn mặt ở chế độ nền — bấm Đóng để thêm người tiếp theo. ' +
    'Tách xong hệ thống tự duyệt và train luôn, không cần sang trang Huấn luyện — từ lúc đó camera đã ' +
    'nhận ra người này. Tách hỏng thì lý do hiện ở trang Huấn luyện khuôn mặt.';

const WEBCAM = '__webcam__';
const SOURCE_KEY = 'smartcamera.faceEnroll.source';
const MODEL_URL = '/models/face-api';

/**
 * Nạp face-api một lần duy nhất cho cả ứng dụng.
 *
 * Phải là promise dùng chung ở cấp module, KHÔNG phải cờ trong component. React
 * ở chế độ dev chạy effect hai lần: lần đầu bắt đầu tải rồi bị dọn dẹp (biến
 * `alive` thành false nên bỏ qua kết quả), lần hai gặp cờ "đang tải" nên không
 * làm gì cả. Kết quả là trọng số tải xong mà không ai ghi nhận — đó chính là lý
 * do trước đây phải bấm "Thử lại" thì mô hình mới chạy. Dùng promise chung thì cả
 * hai lần effect đều nhận được cùng một kết quả.
 */
let faceApiPromise: Promise<FaceApi> | null = null;

function loadFaceApi(): Promise<FaceApi> {
    if (!faceApiPromise) {
        faceApiPromise = (async () => {
            // Kiểm tra file trước: phân biệt được "thiếu/chặn file" với "lỗi bên
            // trong face-api", hai nguyên nhân cần hai cách sửa khác hẳn nhau.
            const probe = await fetch(`${MODEL_URL}/tiny_face_detector_model-weights_manifest.json`, { cache: 'no-store' });
            if (!probe.ok) {
                throw new Error(`không tải được file trọng số (HTTP ${probe.status}). Chạy "npm run download-face-models" trong thư mục frontend.`);
            }
            const type = probe.headers.get('content-type') || '';
            if (!type.includes('json')) {
                throw new Error(`máy chủ trả về "${type}" thay vì JSON — nhiều khả năng đường dẫn /models bị middleware chuyển hướng sang trang đăng nhập.`);
            }

            // Cần face-api >= 0.22. Bản 0.20 kéo về hai bản @tensorflow/tfjs-core
            // khác nhau và vỡ với "makeTensor is not a function".
            const faceapi = await import('face-api.js');
            await Promise.all([
                faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
                faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL)
            ]);
            return faceapi;
        })().catch((e) => {
            faceApiPromise = null; // hỏng thì cho phép thử lại
            throw e;
        });
    }
    return faceApiPromise;
}

interface Props {
    visible: boolean;
    onHide: () => void;
    personId: string;
    personName?: string;
    onDone?: () => void;
}

interface CameraOption {
    _id: string;
    camera_display: string;
    connection_string: string;
    /** Từ /cameras/health: true = đang phát (hoặc đang được hộp thoại này giữ). */
    online?: boolean | null;
}

function pickMimeType() {
    const candidates = ['video/mp4', 'video/webm;codecs=vp8', 'video/webm'];
    return candidates.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) ?? '';
}

function decideDirection(noseXOffsetRatio: number, verticalRatio: number): Direction {
    if (Math.abs(noseXOffsetRatio) > THRESHOLDS.noseXOffset) return noseXOffsetRatio < 0 ? 'Right' : 'Left';
    if (verticalRatio < THRESHOLDS.verticalUp) return 'Up';
    if (verticalRatio > THRESHOLDS.verticalDown) return 'Down';
    if (
        Math.abs(noseXOffsetRatio) <= THRESHOLDS.noseXOffsetStraight &&
        verticalRatio >= THRESHOLDS.verticalStraightMin &&
        verticalRatio <= THRESHOLDS.verticalStraightMax
    ) {
        return 'Front';
    }
    if (verticalRatio > THRESHOLDS.verticalStraightMax) return 'Down';
    if (verticalRatio < THRESHOLDS.verticalStraightMin) return 'Up';
    return Math.abs(noseXOffsetRatio) > THRESHOLDS.noseXOffsetStraight ? (noseXOffsetRatio < 0 ? 'Right' : 'Left') : 'Front';
}

export default function FaceEnrollDialog({ visible, onHide, personId, personName, onDone }: Props) {
    const { t } = useTranslation();
    const videoRef = useRef<HTMLVideoElement>(null);
    const imgRef = useRef<HTMLImageElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    // Webcam: khung vẽ chứa dải dọc đã cắt — vừa để xem, vừa để đo góc, vừa để quay.
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const canvasStreamRef = useRef<MediaStream | null>(null);
    const veTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const recorderRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const faceapiRef = useRef<FaceApi | null>(null);
    const startedAtRef = useRef(0);
    // Vòng đo hướng chạy trong setInterval nên đọc state sẽ dính bản cũ.
    const doneRef = useRef<Set<Direction>>(new Set());
    const sourceRef = useRef<string>(WEBCAM);
    const finishingRef = useRef(false);
    // Lượt quay đã bị HUỶ (bấm Huỷ, quá 60 giây, đóng hộp thoại). Không thể chỉ
    // dựa vào việc xoá mảng chunksRef: gọi recorder.stop() thì trình duyệt còn bắn
    // thêm một ondataavailable cuối (khoảng 1 giây video) TRƯỚC onstop, và đoạn đó
    // bị gửi lên như một lượt quay hợp lệ — đo được ngày 29/9/2026: lượt quay đã
    // huỷ vẫn ra 2 khuôn mặt ở máy chủ. Cờ này chặn ở onstop.
    const huyRef = useRef(false);

    const [tab, setTab] = useState(0);
    const [modelReady, setModelReady] = useState(false);
    const [modelError, setModelError] = useState<string | null>(null);
    const [modelAttempt, setModelAttempt] = useState(0);
    // Nhớ nguồn camera đã chọn lần trước: thêm liền chục người thì khỏi chọn lại.
    // localStorage có thể bị chặn (ẩn danh…) — khi đó chỉ mất tiện ích này.
    const [source, setSource] = useState<string>(() => {
        try {
            return localStorage.getItem(SOURCE_KEY) || WEBCAM;
        } catch {
            return WEBCAM;
        }
    });
    const [recording, setRecording] = useState(false);
    const [done, setDone] = useState<Set<Direction>>(new Set());
    const [shots, setShots] = useState<Partial<Record<Direction, string>>>({});
    const [currentDir, setCurrentDir] = useState<string>('—');
    const [elapsed, setElapsed] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [previewUrl, setPreviewUrl] = useState('');
    // Hình xem trước đã chạy chưa, đang mở, hay mở hỏng.
    const [previewReady, setPreviewReady] = useState(false);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [previewAttempt, setPreviewAttempt] = useState(0);
    // Nguồn đang mở xem trước (null = chưa mở). Ref chứ không phải state vì phần
    // dọn dẹp khi đóng hộp thoại cần đọc giá trị MỚI NHẤT.
    const previewSourceRef = useRef<string | null>(null);
    // Mỗi lần mở xem trước tăng số này; lượt mở cũ về muộn thì tự bỏ kết quả.
    const previewGenRef = useRef(0);

    // Chỉ camera ĐANG HOẠT ĐỘNG. /cameras/health hỏi thẳng AI Server: camera đang
    // phát, hoặc đang được chính hộp thoại này giữ, là online. Camera rút cáp, RTSP
    // không tới được, đường dẫn máy khác… không hiện ra để khỏi chọn nhầm.
    const { data: cameras, isLoading: camerasLoading } = useQuery<CameraOption[]>({
        // Khoá riêng: trang Stream dùng ['cameras','health'] với phép dò đầy đủ.
        queryKey: ['cameras', 'health', 'dang-chay'],
        queryFn: async () => (await axios.get(`${API_BASE_URL}/cameras/health`, { params: { probe: false } })).data.data,
        enabled: visible,
        staleTime: 15_000
    });
    const activeCameras = (cameras ?? []).filter((c) => c.online === true || c._id === source);

    const isWebcam = source === WEBCAM;
    const selectedCamera = cameras?.find((c) => c._id === source) ?? null;

    const sourceOptions = [
        { label: t('Browser webcam'), value: WEBCAM },
        ...activeCameras.map((c) => ({ label: c.camera_display, value: c._id }))
    ];

    // face-api kéo theo cả TensorFlow.js -> chỉ nạp khi hộp thoại mở, và tự nạp
    // ngay chứ không đợi bấm nút.
    useEffect(() => {
        if (!visible) return;
        let alive = true;
        setModelError(null);
        loadFaceApi()
            .then((api) => {
                faceapiRef.current = api;
                if (alive) setModelReady(true);
            })
            .catch((e: any) => {
                console.error('[FaceEnroll] nạp mô hình đo góc mặt thất bại:', e);
                if (alive) setModelError(`Không tải được mô hình đo góc mặt: ${e?.message || e}`);
            });
        return () => {
            alive = false;
        };
    }, [visible, modelAttempt]);

    const stopTimers = () => {
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = null;
    };

    /** Dừng máy ghi (nếu đang ghi) nhưng KHÔNG tắt webcam — hình xem trước chạy tiếp. */
    const stopRecorder = () => {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
        recorderRef.current = null;
    };

    const releaseWebcam = () => {
        stopRecorder();
        if (veTimerRef.current) clearInterval(veTimerRef.current);
        veTimerRef.current = null;
        canvasStreamRef.current?.getTracks().forEach((t) => t.stop());
        canvasStreamRef.current = null;
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
    };

    /** Trả camera hệ thống về luồng giám sát (huỷ luôn lượt quay dở nếu có). */
    const closeSystemPreview = () => {
        axios.post(`${API_BASE_URL}/face/${personId}/record/stop`, { save: false, giu_xem: false }).catch(() => {
            /* phiên có thể đã tự đóng do quá giờ ở máy chủ */
        });
    };

    /** Tắt hình xem trước của nguồn đang mở, bất kể là webcam hay camera hệ thống. */
    const teardownPreview = () => {
        previewGenRef.current += 1; // lượt mở nào còn đang chạy thì bỏ kết quả
        const src = previewSourceRef.current;
        previewSourceRef.current = null;
        releaseWebcam();
        if (src && src !== WEBCAM) closeSystemPreview();
        setPreviewUrl('');
        setPreviewReady(false);
        setPreviewLoading(false);
    };

    const openWebcamPreview = async () => {
        // Xin khung 1280x720 để dải dọc còn 404x720 — xin mặc định thì nhiều webcam
        // trả 640x480, cắt xong chỉ còn 270 điểm ảnh bề ngang.
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false
        });
        streamRef.current = stream;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas) throw new Error('Không khởi tạo được khung quay.');
        video.srcObject = stream;
        await video.play();

        // Vẽ dải giữa lên khung vẽ liên tục; MediaRecorder quay TỪ khung vẽ, nên phần
        // hai bên không bao giờ nằm trong video gửi lên.
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const { x0, rong } = daiDocGiua(vw, vh);
        canvas.width = rong;
        canvas.height = vh;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Trình duyệt không hỗ trợ vẽ khung hình.');
        const ve = () => ctx.drawImage(video, x0, 0, rong, vh, 0, 0, rong, vh);
        ve();
        veTimerRef.current = setInterval(ve, 1000 / 30);
        canvasStreamRef.current = canvas.captureStream(30);
    };

    const openSystemPreview = async (cam: CameraOption) => {
        // Mở camera ngay để admin thấy hình; máy chủ cắt sẵn dải dọc ở giữa. Luồng
        // xem trước lấy khung hình GỐC từ Redis, khác luồng Watch Stream (luồng kia
        // đã vẽ khung và nhãn đè lên mặt).
        await axios.post(`${API_BASE_URL}/face/${personId}/record/preview`, { connection_string: cam.connection_string });
        setPreviewUrl(`${API_BASE_URL}/cameras/enroll-stream?t=${Date.now()}`);
    };

    /** Mở hình xem trước cho nguồn đang chọn — chạy ngay khi mở hộp thoại / đổi nguồn. */
    const openPreview = async (src: string, cam: CameraOption | null) => {
        const prev = previewSourceRef.current;
        if (prev === src) return;
        // Đổi nguồn: tắt nguồn cũ. Từ camera hệ thống này sang camera hệ thống khác
        // thì máy chủ tự thay phiên, khỏi gọi đóng.
        releaseWebcam();
        if (prev && prev !== WEBCAM && src === WEBCAM) closeSystemPreview();
        setPreviewUrl('');
        setPreviewReady(false);
        setPreviewError(null);

        const gen = ++previewGenRef.current;
        previewSourceRef.current = src;
        setPreviewLoading(true);
        try {
            if (src === WEBCAM) await openWebcamPreview();
            else if (cam) await openSystemPreview(cam);
            else throw new Error(t('No camera selected.'));
            if (gen !== previewGenRef.current) {
                // Hộp thoại đã đóng hoặc đã đổi nguồn trong lúc chờ mở.
                if (src === WEBCAM && previewSourceRef.current !== WEBCAM) releaseWebcam();
                return;
            }
            setPreviewReady(true);
        } catch (e: any) {
            if (gen !== previewGenRef.current) return;
            previewSourceRef.current = null;
            if (src === WEBCAM) releaseWebcam();
            setPreviewError(e?.response?.data?.message || e?.message || 'Không mở được camera.');
        } finally {
            if (gen === previewGenRef.current) setPreviewLoading(false);
        }
    };

    // Nguồn đã nhớ mà camera đó không còn hoạt động thì quay về webcam.
    useEffect(() => {
        if (!visible || source === WEBCAM || camerasLoading) return;
        if (!cameras?.some((c) => c._id === source && c.online === true)) setSource(WEBCAM);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible, cameras, camerasLoading]);

    // Mở hình xem trước NGAY khi mở hộp thoại, và mỗi khi đổi nguồn — để admin nhắc
    // người đứng vào giữa TRƯỚC khi bấm quay. Trước đây bấm quay mới có hình.
    useEffect(() => {
        if (!visible) return;
        if (source !== WEBCAM && !selectedCamera) return; // chờ danh sách camera
        openPreview(source, selectedCamera);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible, source, selectedCamera?._id, previewAttempt]);

    const cleanup = () => {
        stopTimers();
        // Máy quay còn chạy lúc dọn dẹp nghĩa là đóng hộp thoại giữa chừng = huỷ.
        if (recorderRef.current && recorderRef.current.state !== 'inactive') huyRef.current = true;
        teardownPreview();
        setRecording(false);
    };

    useEffect(() => {
        if (!visible) cleanup();
        return cleanup;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    // Đóng tab / tải lại trang khi camera hệ thống đang mở: trả camera về giám sát.
    // (Máy chủ cũng tự trả sau 5 phút không ai quay, đây chỉ để khỏi phải chờ.)
    useEffect(() => {
        if (!visible) return;
        const onUnload = () => {
            const src = previewSourceRef.current;
            if (src && src !== WEBCAM) {
                navigator.sendBeacon(
                    `${API_BASE_URL}/face/${personId}/record/stop`,
                    new Blob([JSON.stringify({ save: false, giu_xem: false })], { type: 'application/json' })
                );
            }
        };
        window.addEventListener('pagehide', onUnload);
        return () => window.removeEventListener('pagehide', onUnload);
    }, [visible, personId]);

    const chooseSource = (value: string) => {
        setSource(value);
        try {
            localStorage.setItem(SOURCE_KEY, value);
        } catch {
            /* bỏ qua */
        }
    };

    const reset = () => {
        doneRef.current = new Set();
        finishingRef.current = false;
        huyRef.current = false;
        setDone(new Set());
        setShots({});
        setCurrentDir('—');
        setElapsed(0);
        setError(null);
        setInfo(null);
        chunksRef.current = [];
    };

    /** Ảnh làm bằng chứng cho một góc — chụp từ đúng phần tử đang hiển thị. */
    const grabShot = (direction: Direction) => {
        const el: HTMLCanvasElement | HTMLImageElement | null = sourceRef.current === WEBCAM ? canvasRef.current : imgRef.current;
        if (!el) return;
        const width = el instanceof HTMLCanvasElement ? el.width : el.naturalWidth;
        const height = el instanceof HTMLCanvasElement ? el.height : el.naturalHeight;
        if (!width || !height) return;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d')?.drawImage(el as CanvasImageSource, 0, 0);
        try {
            setShots((prev) => ({ ...prev, [direction]: canvas.toDataURL('image/jpeg', 0.8) }));
        } catch {
            /* luồng MJPEG khác gốc có thể làm canvas bị "nhiễm bẩn" — bỏ ảnh minh hoạ,
               việc đánh dấu đủ góc vẫn chạy bình thường */
        }
    };

    /** Gửi kết quả lên: webcam thì upload file, camera hệ thống thì bảo AI Server chốt phiên.
     *
     *  Chỉ chờ tới lúc máy chủ NHẬN được đoạn quay. Việc tách khuôn mặt (chậm) chạy
     *  nền ở máy chủ từ 29/9/2026 — admin bấm Đóng và quay người kế tiếp ngay,
     *  tiến độ xem ở trang Huấn luyện khuôn mặt.
     */
    const submit = async (blob?: Blob) => {
        setBusy(true);
        try {
            if (sourceRef.current === WEBCAM) {
                if (!blob) return;
                const form = new FormData();
                const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
                form.append('video', blob, `face-${Date.now()}.${ext}`);
                await axios.post(`${API_BASE_URL}/face/${personId}/video`, form);
            } else {
                // giu_xem: camera vẫn mở, hình chạy tiếp — quay lại được ngay nếu cần.
                await axios.post(`${API_BASE_URL}/face/${personId}/record/stop`, { save: true, giu_xem: true });
            }
            setInfo(DA_NHAN);
            onDone?.();
        } catch (e: any) {
            setError(e?.response?.data?.message || e?.message || t('Could not submit the data.'));
        } finally {
            setBusy(false);
        }
    };

    /** Huỷ hẳn đoạn vừa quay — dùng khi quá giờ hoặc người dùng bấm Huỷ. */
    const discard = async (reason?: string) => {
        huyRef.current = true;
        stopTimers();
        chunksRef.current = [];
        if (sourceRef.current === WEBCAM) {
            stopRecorder(); // webcam vẫn mở, hình xem trước chạy tiếp
        } else {
            try {
                await axios.post(`${API_BASE_URL}/face/${personId}/record/stop`, { save: false, giu_xem: true });
            } catch {
                /* phiên có thể đã tự dừng do quá giờ ở máy chủ */
            }
        }
        setRecording(false);
        if (reason) setError(reason);
    };

    const finish = () => {
        if (finishingRef.current) return;
        finishingRef.current = true;
        stopTimers();
        if (sourceRef.current === WEBCAM) {
            // Blob hoàn chỉnh chỉ có ở onstop, không gom ở đây.
            const recorder = recorderRef.current;
            if (recorder && recorder.state !== 'inactive') recorder.stop();
        } else {
            setRecording(false);
            submit();
        }
    };

    const tick = async () => {
        const faceapi = faceapiRef.current;
        const el: HTMLCanvasElement | HTMLImageElement | null = sourceRef.current === WEBCAM ? canvasRef.current : imgRef.current;
        if (!faceapi || !el) return;
        if (el instanceof HTMLCanvasElement && !veTimerRef.current) return;
        if (el instanceof HTMLImageElement && !el.naturalWidth) return;

        const seconds = (Date.now() - startedAtRef.current) / 1000;
        setElapsed(Math.floor(seconds));
        // Đủ số góc tối thiểu và đã qua mốc mềm: lưu luôn, không bắt chờ hết 60 giây.
        if (seconds >= SOFT_SECONDS && doneRef.current.size >= MIN_DIRECTIONS) {
            finish();
            return;
        }

        if (seconds >= MAX_SECONDS && doneRef.current.size < MIN_DIRECTIONS) {
            const missing = DIRECTIONS.filter((d) => !doneRef.current.has(d)).map((d) => t(DIRECTION_KEY[d]));
            await discard(
                `Quay quá ${MAX_SECONDS} giây mà mới được ${doneRef.current.size}/${MIN_DIRECTIONS} góc tối thiểu ` +
                    `(còn thiếu: ${missing.join(', ')}). ` +
                    'Đoạn vừa quay đã bị huỷ — hãy quay lại từ đầu và xoay mặt dứt khoát hơn.'
            );
            return;
        }

        // Hết hạn cứng mà đã đủ tối thiểu thì NHẬN, không vứt công của người ta.
        if (seconds >= MAX_SECONDS) {
            finish();
            return;
        }

        const detections = await faceapi.detectAllFaces(el, new faceapi.TinyFaceDetectorOptions()).withFaceLandmarks();
        if (!detections?.length) {
            setCurrentDir(t('No face detected'));
            return;
        }

        // Đo góc trên khuôn mặt TO NHẤT — người đứng gần camera nhất, tức người đang
        // được thêm. Bản cũ lấy detections[0], là mặt nào face-api trả về trước, có
        // thể là người đứng phía sau — nên người đi ngang cũng "xoay góc hộ" được.
        const chinh = detections.reduce((a, b) => (b.detection.box.width > a.detection.box.width ? b : a));
        const landmarks = chinh.landmarks;
        const jaw = landmarks.getJawOutline();
        const nose = landmarks.getNose();
        const leftEye = landmarks.getLeftEye();
        const rightEye = landmarks.getRightEye();

        const jawLeft = jaw[0];
        const jawRight = jaw[16];
        const jawCenter = jaw[8];
        const eyeCenterY = ((leftEye[0].y + leftEye[3].y) / 2 + (rightEye[0].y + rightEye[3].y) / 2) / 2;
        const noseTip = nose[6];
        const noseTop = nose[0];

        const faceWidth = jawRight.x - jawLeft.x;
        const noseXOffsetRatio = ((noseTop.x + noseTip.x) / 2 - (jawLeft.x + jawRight.x) / 2) / faceWidth;
        const verticalRatio = (noseTip.y - eyeCenterY) / (jawCenter.y - eyeCenterY);

        const direction = decideDirection(noseXOffsetRatio, verticalRatio);
        setCurrentDir(t(DIRECTION_KEY[direction]));

        if (!doneRef.current.has(direction)) {
            doneRef.current.add(direction);
            setDone(new Set(doneRef.current));
            grabShot(direction);
        }

        if (doneRef.current.size === DIRECTIONS.length) finish();
    };

    /** Bấm quay: chỉ BẮT ĐẦU GHI — camera đã mở sẵn từ lúc mở hộp thoại. */
    const startWebcamRecorder = () => {
        const canvasStream = canvasStreamRef.current;
        if (!canvasStream) throw new Error('Camera chưa sẵn sàng.');
        const mimeType = pickMimeType();
        const recorder = new MediaRecorder(canvasStream, {
            ...(mimeType ? { mimeType } : {}),
            videoBitsPerSecond: VIDEO_BITS_PER_SECOND
        });
        recorderRef.current = recorder;
        recorder.ondataavailable = (e) => {
            if (e.data.size) chunksRef.current.push(e.data);
        };
        recorder.onstop = () => {
            const parts = chunksRef.current;
            chunksRef.current = [];
            if (recorderRef.current === recorder) recorderRef.current = null;
            setRecording(false);
            if (huyRef.current) return; // lượt quay đã huỷ — xem ghi chú ở huyRef
            if (parts.length) submit(new Blob(parts, { type: mimeType || 'video/webm' }));
        };
        recorder.start(1000);
    };

    const start = async () => {
        if (!previewReady) return;
        reset();
        sourceRef.current = source;
        setBusy(true);
        try {
            if (isWebcam) startWebcamRecorder();
            else await axios.post(`${API_BASE_URL}/face/${personId}/record/begin`, {});
            startedAtRef.current = Date.now();
            setRecording(true);
            timerRef.current = setInterval(tick, 200);
        } catch (e: any) {
            setError(e?.response?.data?.message || e?.message || t('Could not start recording.'));
        } finally {
            setBusy(false);
        }
    };

    /** Tab tải lên — video có sẵn, đi cùng đường xử lý với đoạn quay trực tiếp. */
    const uploadVideoFile = async (files: File[]) => {
        const file = files?.[0];
        if (!file) return;
        setError(null);
        setInfo(null);
        setBusy(true);
        try {
            const form = new FormData();
            form.append('video', file, file.name);
            await axios.post(`${API_BASE_URL}/face/${personId}/video`, form);
            setInfo(`Đã nhận video "${file.name}". ${DA_NHAN}`);
            onDone?.();
        } catch (e: any) {
            setError(e?.response?.data?.message || e?.message || t('Could not upload the video.'));
        } finally {
            setBusy(false);
        }
    };

    /** Tab tải lên — bộ ảnh có sẵn, vào thẳng bộ ảnh của người đó. */
    const uploadImageFiles = async (files: File[]) => {
        if (!files?.length) return;
        setError(null);
        setInfo(null);
        setBusy(true);
        try {
            const form = new FormData();
            files.forEach((f) => form.append('images', f, f.name));
            const data = (await axios.post(`${API_BASE_URL}/face/${personId}/images`, form)).data?.data;
            const warn = files.length < SUGGESTED_IMAGES ? ` Lưu ý: nên có ít nhất ${SUGGESTED_IMAGES} ảnh nhiều góc để mô hình học tốt.` : '';
            setInfo(`Đã nhận ${data?.images ?? files.length} ảnh. Người này đang CHỜ DUYỆT.${warn}`);
            onDone?.();
        } catch (e: any) {
            setError(e?.response?.data?.message || e?.message || t('Could not upload the images.'));
        } finally {
            setBusy(false);
        }
    };

    /* Đếm ngược tới mốc SẼ DỪNG THẬT, không phải tới mốc huỷ.
     *
     * Trước đây đồng hồ luôn đếm từ 60 giây, vì nó lấy MAX_SECONDS. Nhưng 60 giây
     * là mốc HUỶ, chỉ chạm tới khi người quay mãi không đủ 4 góc tối thiểu. Trường
     * hợp thường gặp — đủ 4 góc — thì lượt quay kết thúc ở giây thứ 30. Hiện 60
     * làm người dùng tưởng phải đứng trước camera cả phút, trong khi dòng chữ ngay
     * bên dưới lại ghi "lưu sau 30 giây": hai con số đá nhau trên cùng một màn hình.
     *
     * Nay đồng hồ chạy tới SOFT_SECONDS (20 giây từ 29/9/2026, trước là 30). Chỉ
     * khi quá mốc đó mà vẫn thiếu góc thì mới chuyển
     * sang đếm nốt phần gia hạn tới 60 — và lúc đó đổi hẳn nhãn để nói rõ vì sao
     * còn phải quay tiếp, thay vì lặng lẽ cộng thêm thời gian.
     */
    const dangGiaHan = elapsed >= SOFT_SECONDS && done.size < MIN_DIRECTIONS;
    const remaining = Math.max(0, (dangGiaHan ? MAX_SECONDS : SOFT_SECONDS) - elapsed);
    const progress = Math.round((Math.min(done.size, MIN_DIRECTIONS) / MIN_DIRECTIONS) * 100);

    const close = () => {
        cleanup(); // huỷ lượt quay dở (nếu có) và trả camera về giám sát
        onHide();
    };

    const footer = (
        <div className="flex justify-content-between align-items-center w-full">
            <Button
                label="Thêm sau"
                icon="pi pi-clock"
                severity="secondary"
                text
                disabled={busy}
                tooltip="Đóng lại và lấy dữ liệu khuôn mặt sau, qua nút Actions ở danh sách người"
                tooltipOptions={{ position: 'top' }}
                onClick={close}
            />
            <Button label="Đóng" icon="pi pi-check" disabled={recording || busy} onClick={close} />
        </div>
    );

    return (
        <Dialog
            header={`Lấy dữ liệu khuôn mặt${personName ? ` — ${personName}` : ''}`}
            visible={visible}
            style={{ width: '76rem', maxWidth: '96vw' }}
            contentStyle={{ paddingBottom: 0 }}
            onHide={close}
            dismissableMask={!recording && !busy}
            footer={footer}
            maximizable
        >
            <TabView activeIndex={tab} onTabChange={(e) => setTab(e.index)}>
                {/* ---------------- Quay / chụp trực tiếp ---------------- */}
                <TabPanel header="Quay trực tiếp" leftIcon="pi pi-camera mr-2" disabled={busy}>
                    <div className="grid">
                        <div className="col-12 md:col-8">
                            <div
                                className="relative border-1 surface-border border-round overflow-hidden flex align-items-center justify-content-center"
                                // Nền tối đặt thẳng: lớp bg-black không có trong theme sáng, hai bên
                                // dải dọc sẽ trắng trơn trông như khung hình bị lỗi.
                                style={{ aspectRatio: '4 / 3', background: '#111827' }}
                            >
                                {isWebcam ? (
                                    <>
                                        {/* Nguồn webcam, ẩn đi — thứ hiển thị là dải dọc đã cắt trên khung vẽ.
                                            Không dùng display:none: có trình duyệt ngừng giải mã video bị ẩn
                                            hẳn, khung vẽ sẽ đứng hình. */}
                                        <video
                                            ref={videoRef}
                                            muted
                                            playsInline
                                            style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
                                        />
                                        <canvas ref={canvasRef} className="w-full h-full" style={{ objectFit: 'contain', transform: 'scaleX(-1)' }} />
                                    </>
                                ) : previewUrl ? (
                                    <img ref={imgRef} src={previewUrl} crossOrigin="anonymous" alt="" className="w-full h-full" style={{ objectFit: 'contain' }} />
                                ) : null}

                                {/* Trạng thái mở camera, đè lên khung hình */}
                                {(previewLoading || (!isWebcam && !previewReady && !previewError && camerasLoading)) && (
                                    <div className="absolute flex flex-column align-items-center gap-2" style={{ color: '#cbd5e1' }}>
                                        <i className="pi pi-spin pi-spinner" style={{ fontSize: '1.5rem' }} />
                                        <span className="text-sm">{isWebcam ? 'Đang mở webcam…' : 'Đang mở camera, chờ vài giây…'}</span>
                                    </div>
                                )}
                                {!previewLoading && previewError && (
                                    <div className="absolute flex flex-column align-items-center gap-2 px-4 text-center" style={{ color: '#fca5a5' }}>
                                        <i className="pi pi-exclamation-triangle" style={{ fontSize: '1.5rem' }} />
                                        <span className="text-sm">{previewError}</span>
                                        <Button label="Thử lại" icon="pi pi-refresh" size="small" outlined onClick={() => setPreviewAttempt((n) => n + 1)} />
                                    </div>
                                )}
                            </div>
                            <div className="text-500 text-xs mt-1">
                                <i className="pi pi-info-circle mr-1" style={{ fontSize: '0.75rem' }} />
                                Chỉ quay khung dọc ở giữa camera — người được thêm đứng giữa, người đứng hai bên sẽ không bị quay vào.
                            </div>
                        </div>

                        <div className="col-12 md:col-4 flex flex-column gap-3">
                            <div>
                                <div className="text-sm text-600 mb-1">Nguồn camera</div>
                                <Dropdown
                                    value={source}
                                    options={sourceOptions}
                                    onChange={(e) => chooseSource(e.value)}
                                    disabled={recording || busy}
                                    className="w-full"
                                />
                                <div className="text-500 text-xs mt-1">
                                    {camerasLoading
                                        ? 'Đang kiểm tra camera nào đang hoạt động…'
                                        : isWebcam
                                          ? 'Chỉ liệt kê camera đang hoạt động.'
                                          : 'Camera này tạm dừng giám sát trong lúc mở hộp thoại, đóng hộp thoại là tự chạy lại.'}
                                </div>
                            </div>

                            <div className="flex gap-2">
                                <Button
                                    label={recording ? t('Recording…') : t('Start recording')}
                                    icon="pi pi-camera"
                                    className="flex-1"
                                    disabled={!modelReady || !previewReady || recording || busy}
                                    loading={busy && !recording}
                                    onClick={start}
                                />
                                {recording && (
                                    <Button
                                        label="Huỷ"
                                        icon="pi pi-times"
                                        severity="secondary"
                                        outlined
                                        onClick={() => {
                                            discard();
                                            reset();
                                        }}
                                    />
                                )}
                            </div>

                            <div className="flex align-items-center gap-2 flex-wrap">
                                <Tag
                                    value={
                                        !recording
                                            ? t('Not recording')
                                            : dangGiaHan
                                              ? `Còn thiếu góc · thêm ${remaining}s`
                                              : `Đang quay · còn ${remaining}s`
                                    }
                                    severity={recording ? (dangGiaHan ? 'warning' : 'danger') : undefined}
                                    rounded
                                />
                                <span className="text-600 text-sm">
                                    Hướng: <b className="text-900">{currentDir}</b>
                                </span>
                            </div>

                            <div>
                                <ProgressBar value={progress} showValue />
                                <div className="text-500 text-sm mt-1">
                                    Đã đủ {done.size}/{DIRECTIONS.length} góc mặt · cần tối thiểu {MIN_DIRECTIONS} · lưu sau {SOFT_SECONDS} giây
                                </div>
                            </div>

                            {!modelReady && !modelError && (
                                <div className="flex align-items-center gap-2 text-500 text-sm">
                                    <i className="pi pi-spin pi-spinner" />
                                    Đang tải mô hình đo góc mặt…
                                </div>
                            )}
                        </div>

                        {/* 5 ô góc mặt xếp ngang cho gọn chiều cao, khỏi phải cuộn trang */}
                        <div className="col-12">
                            <div className="grid">
                                {DIRECTIONS.map((d) => (
                                    <div key={d} className="col p-1">
                                        <div
                                            className={`border-round overflow-hidden border-1 ${done.has(d) ? 'border-primary' : 'surface-border'}`}
                                            style={{ aspectRatio: '1 / 1', position: 'relative' }}
                                        >
                                            {shots[d] ? (
                                                <img src={shots[d]} alt={d} className="w-full h-full" style={{ objectFit: 'cover', transform: isWebcam ? 'scaleX(-1)' : undefined }} />
                                            ) : (
                                                <div className="w-full h-full flex align-items-center justify-content-center text-500 text-xs surface-50 text-center px-1">
                                                    {t(DIRECTION_KEY[d])}
                                                </div>
                                            )}
                                            {done.has(d) && <i className="pi pi-check-circle text-primary absolute" style={{ top: 6, right: 6 }} />}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </TabPanel>

                {/* ---------------- Tải lên từ xa ---------------- */}
                <TabPanel header="Tải lên ảnh / video" leftIcon="pi pi-upload mr-2" disabled={recording}>
                    <div className="text-600 text-sm mb-3">
                        Dùng khi người này không có mặt trước camera. Chỉ cần một trong hai — video hoặc bộ ảnh.
                    </div>
                    <div className="grid">
                        <div className="col-12 md:col-6">
                            <div className="border-1 surface-border border-round p-3 h-full flex flex-column">
                                <div className="font-medium mb-1">
                                    <i className="pi pi-video mr-2" />
                                    Tải lên video
                                </div>
                                <div className="text-500 text-sm mb-3 flex-1">
                                    Một đoạn quay khuôn mặt, tốt nhất là có xoay đủ các hướng. Máy chủ tự tách khuôn mặt bằng YOLO, giống hệt đoạn quay trực tiếp.
                                </div>
                                <FileUpload
                                    mode="basic"
                                    name="video"
                                    accept="video/*"
                                    maxFileSize={100 * 1024 * 1024}
                                    chooseLabel="Chọn video"
                                    auto
                                    customUpload
                                    disabled={busy}
                                    uploadHandler={(e) => {
                                        uploadVideoFile(e.files as unknown as File[]);
                                        e.options.clear();
                                    }}
                                />
                                <div className="text-500 text-xs mt-2">Tối đa 100 MB.</div>
                            </div>
                        </div>

                        <div className="col-12 md:col-6">
                            <div className="border-1 surface-border border-round p-3 h-full flex flex-column">
                                <div className="font-medium mb-1">
                                    <i className="pi pi-images mr-2" />
                                    Tải lên ảnh
                                </div>
                                <div className="text-500 text-sm mb-3 flex-1">
                                    Nên chọn từ {SUGGESTED_IMAGES} ảnh trở lên, đủ các góc chính diện / trái / phải / ngẩng / cúi. Ảnh vào thẳng bộ ảnh của người này.
                                </div>
                                <FileUpload
                                    mode="basic"
                                    name="images"
                                    accept="image/*"
                                    multiple
                                    maxFileSize={5 * 1024 * 1024}
                                    chooseLabel="Chọn ảnh"
                                    auto
                                    customUpload
                                    disabled={busy}
                                    uploadHandler={(e) => {
                                        uploadImageFiles(e.files as unknown as File[]);
                                        e.options.clear();
                                    }}
                                />
                                <div className="text-500 text-xs mt-2">Tối đa 60 ảnh mỗi lần, 5 MB mỗi ảnh.</div>
                            </div>
                        </div>
                    </div>
                </TabPanel>
            </TabView>

            {busy && <ProgressBar mode="indeterminate" style={{ height: 4 }} className="mb-2" />}
            {modelError && (
                <Message
                    severity="warn"
                    className="w-full mb-2"
                    content={
                        <div className="flex align-items-center justify-content-between w-full gap-2">
                            <span>{modelError}</span>
                            <Button label="Thử lại" icon="pi pi-refresh" className="p-button-text p-button-sm" onClick={() => setModelAttempt((n) => n + 1)} />
                        </div>
                    }
                />
            )}
            {error && <Message severity="error" className="w-full mb-2" text={error} />}
            {info && <Message severity="success" className="w-full mb-2" text={info} />}
        </Dialog>
    );
}
