'use client';

import 'chart.js/auto'; // Đăng ký controller/scale cho Chart.js
import { useContext, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Dropdown } from 'primereact/dropdown';
import { Chart } from 'primereact/chart';
import { Dialog } from 'primereact/dialog';
import { TabView, TabPanel } from 'primereact/tabview';
import { InputText } from 'primereact/inputtext';
import { Badge } from 'primereact/badge';
import type { ChartOptions, ChartData, Chart as ChartJS } from 'chart.js';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? '';

/* ===================== Types ===================== */
type CameraSummaryItem = { status: 'Active'|'Offline'|'Maintenance'|'Error'|string; count: number; camera_names?: string[] };
type CameraSummaryResponse = CameraSummaryItem[] | { data?: CameraSummaryItem[] } | any;

type Preset =
  | 'today_hourly'
  | 'month_daily'
  | 'year_monthly'
  | 'custom_hourly'
  | 'custom_daily';

type PersonPoint = { bucket: string; count: number };
type PersonSeries = { name: string; data: PersonPoint[] };

interface PersonReportEnvelope {
  success?: boolean;
  data?: {
    granularity: 'hour'|'day'|'month';
    range: { from: string; to: string };
    series: PersonSeries[];
  };
}

type PeriodOption = { label: string; value: Preset };

/* === Severity === */
type SeverityPoint = { bucket: string; count: number };
type SeveritySeries = { level: number; data: SeverityPoint[] };
interface SeverityReportEnvelope {
  success?: boolean;
  data?: {
    granularity: 'hour'|'day'|'month';
    range: { from: string; to: string };
    series: SeveritySeries[];
  };
}

/* ===================== Layout ===================== */
/* Ưu tiên diện tích cho bar (pie nhỏ hơn) */
const PIE_COL_CLASS = 'col-12 md:col-4 xl:col-4';
const BAR_COL_CLASS = 'col-12 md:col-8 xl:col-8';
const CHART_MIN_HEIGHT = 480;

/* ===================== Palette & Plugins ===================== */
const PERSON_PALETTE = ['#4F46E5','#10B981','#F59E0B','#EF4444','#06B6D4','#8B5CF6','#84CC16'];
const SEVERITY_PALETTE = ['#22C55E','#F59E0B','#EF4444','#3B82F6','#A855F7'];

function hexToRgba(hex: string, alpha = 1) {
  const m = hex.replace('#', '');
  const bigint = parseInt(m, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/* Hiển thị tổng ở giữa biểu đồ tròn */
const pieCenterText = {
  id: 'pieCenterText',
  beforeDraw(chart: ChartJS) {
    const dataset = chart.data.datasets?.[0];
    if (!dataset) return;
    const total = (dataset.data as number[]).reduce((a, b) => a + b, 0);
    const { width, height, ctx } = chart;
    ctx.save();
    ctx.font = '600 18px ui-sans-serif, system-ui, -apple-system';
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(total), width / 2, height / 2);
    ctx.restore();
  }
};

/* ===================== Helpers ===================== */
function normalizeCameraSummary(res: CameraSummaryResponse) {
  const raw: CameraSummaryItem[] = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
  const byStatus = new Map<string, number>();
  for (const it of raw) byStatus.set(it.status, (byStatus.get(it.status) ?? 0) + Number(it.count ?? 0));
  return {
    active: byStatus.get('Active') ?? 0,
    offline: byStatus.get('Offline') ?? 0,
    maintenance: byStatus.get('Maintenance') ?? 0,
    error: byStatus.get('Error') ?? 0,
  };
}

type Granularity = 'hour'|'day'|'month';

function getSortedLabelsFromSeries<T extends { data: { bucket: string }[] }>(series: T[]): string[] {
  const s = new Set<string>();
  series.forEach(x => x.data.forEach(d => s.add(d.bucket)));
  return Array.from(s).sort();
}

/** Nhãn cho dataset/tooltip (đủ thông tin) */
function formatBucketLabel(bucket: string, granularity: Granularity, preset: Preset): string {
  const clean = bucket.replace(' ', 'T');

  if (granularity === 'hour') {
    if (preset === 'today_hourly') {
      const m = clean.match(/T(\d{1,2})(?::\d{2})?$/);
      const hh = m ? m[1].padStart(2, '0') : '00';
      return `${hh}:00`;
    }
    const m =
      clean.match(/^(\d{4})-(\d{2})-(\d{2})T?(\d{2})(?::\d{2})?$/) ||
      clean.match(/^(\d{4})-(\d{2})-(\d{2})T?(\d{2})/);
    if (m) {
      const [, , mo, d, h] = m;
      return `${d}/${mo} ${String(h).padStart(2, '0')}:00`;
    }
  }

  if (granularity === 'day') {
    const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      const [, y, mo, d] = m;
      return `${d}/${mo}/${y}`;
    }
  }

  if (granularity === 'month') {
    const m = clean.match(/^(\d{4})-(\d{2})/);
    if (m) {
      const [, y, mo] = m;
      return `${mo}/${y}`;
    }
  }

  return bucket;
}

/** BAR: build datasets + màu sắc rõ ràng */
function buildStackedBarFromSeriesDisplay(
  series: PersonSeries[],
  rawKeys: string[],
  displayLabels: string[]
): ChartData<'bar'> {
  const datasets = series.map((s, i) => ({
    label: s.name,
    data: rawKeys.map((k) => s.data.find((p) => p.bucket === k)?.count ?? 0),
    borderWidth: 1,
    borderColor: PERSON_PALETTE[i % PERSON_PALETTE.length],
    backgroundColor: hexToRgba(PERSON_PALETTE[i % PERSON_PALETTE.length], 0.75),
    stack: 'counts',
    categoryPercentage: 0.7,
    barPercentage: 0.85,
    borderRadius: 6
  }));
  return { labels: displayLabels, datasets };
}

function buildStackedBarFromSeverityDisplay(
  series: SeveritySeries[],
  rawKeys: string[],
  displayLabels: string[]
): ChartData<'bar'> {
  const sorted = [...series].sort((a, b) => a.level - b.level);
  const datasets = sorted.map((s) => {
    const meta = SEVERITY_META[s.level] ?? { label: `Level ${s.level}`, color: '#9CA3AF' };
    return {
      label: meta.label,
      data: rawKeys.map((k) => s.data.find((p) => p.bucket === k)?.count ?? 0),
      borderWidth: 1,
      borderColor: meta.color,
      backgroundColor: hexToRgba(meta.color, 0.75),
      stack: 'sev_counts',
      categoryPercentage: 0.7,
      barPercentage: 0.85,
      borderRadius: 6
    };
  });
  // ⬇️ Quan trọng: vẫn giữ `labels: displayLabels`
  return { labels: displayLabels, datasets };
}


/* ====== Pie helpers: giờ hiện tại, độc lập preset ====== */
function sumAtBucket(series: { data: { bucket: string; count: number }[] }[], key: string): number {
  return series.reduce((acc, s) => acc + (s.data.find(d => d.bucket === key)?.count ?? 0), 0);
}
function hourBucketCandidates(date: Date): string[] {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  return [`${y}-${m}-${d}T${h}`, `${y}-${m}-${d} ${h}`, `${y}-${m}-${d}T${h}:00`, `${y}-${m}-${d} ${h}:00`];
}
function pickCurrentHourBucket(rawKeysSorted: string[]): string | null {
  const now = new Date();
  const cands = hourBucketCandidates(now);
  return cands.find(c => rawKeysSorted.includes(c)) ?? null;
}
function buildPersonPieData(series: { name?: string; data: { bucket: string; count: number }[] }[], bucketKey: string): ChartData<'pie'> {
  const values = series.map(s => s.data.find(d => d.bucket === bucketKey)?.count ?? 0);
  const labels = series.map(s => s.name ?? 'Series');
  const colors = labels.map((_, i) => PERSON_PALETTE[i % PERSON_PALETTE.length]);
  return { labels, datasets: [{ data: values, backgroundColor: colors, borderColor: colors, borderWidth: 1 }] };
}
function buildSeverityPieData(series: SeveritySeries[], bucketKey: string): ChartData<'pie'> {
  const sorted = [...series].sort((a, b) => a.level - b.level);
  const labels = sorted.map(s => SEVERITY_META[s.level]?.label ?? `Level ${s.level}`);
  const values = sorted.map(s => s.data.find(d => d.bucket === bucketKey)?.count ?? 0);
  const colors = sorted.map(s => (SEVERITY_META[s.level]?.color ?? '#9CA3AF'));
  return {
    labels,
    datasets: [{ data: values, backgroundColor: colors, borderColor: colors, borderWidth: 1 }]
  };
}

/* ====== Fallback để bar luôn render ====== */
function ensureBarData(data: ChartData<'bar'>): ChartData<'bar'> {
  const hasData =
    Array.isArray(data?.labels) && data.labels.length > 0 &&
    Array.isArray(data?.datasets) && data.datasets.some(ds => Array.isArray((ds as any).data) && (ds as any).data.some((n: any) => Number(n) > 0));
  if (hasData) return data;
  return {
    labels: [''],
    datasets: [
      {
        label: 'No data',
        data: [0],
        backgroundColor: 'rgba(156,163,175,0.35)',
        borderColor: 'rgba(156,163,175,1)',
        borderWidth: 1
      }
    ]
  };
}

/* ====== Tick rút gọn theo granularity/preset ====== */
function shrinkTickLabel(fullLabel: string, granularity: Granularity, preset: Preset) {
  if (!fullLabel) return '';

  const toIntStr = (s: string) => {
    const n = parseInt(s, 10);
    return Number.isFinite(n) ? String(n) : s;
  };

  if (granularity === 'day') {
    // dd/mm/yyyy -> dd (dạng số)
    const m = fullLabel.match(/^(\d{2})\/(\d{2})\/\d{4}$/);
    if (m) return toIntStr(m[1]);       // '01' -> '1'
  } else if (granularity === 'month') {
    // mm/yyyy -> mm (dạng số)
    const m = fullLabel.match(/^(\d{2})\/\d{4}$/);
    if (m) return toIntStr(m[1]);       // '07' -> '7'
  } else if (granularity === 'hour') {
    if (preset === 'today_hourly') {
      // HH:00 -> HH (giữ 0..23 chuẩn giờ)
      const m = fullLabel.match(/^(\d{2}):00$/);
      if (m) return toIntStr(m[1]);     // '00' -> '0', '09' -> '9'
    } else {
      // dd/mm HH:00 -> HH
      const m = fullLabel.match(/^\d{2}\/\d{2}\s+(\d{2}):00$/);
      if (m) return toIntStr(m[1]);
    }
  }
  return fullLabel; // fallback
}

/* ===================== Options builders ===================== */
const buildStackedBarOptions = (
  granularity: Granularity | null,
  preset: Preset,
  totalLabel = 'Total'
): ChartOptions<'bar'> => ({
  maintainAspectRatio: false,
  aspectRatio: 0.8,
  responsive: true,
  layout: { padding: { top: 8, right: 8, bottom: 8, left: 8 } },
  plugins: {
    legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 10, padding: 12 } },
    tooltip: {
      mode: 'index',
      intersect: false,
      callbacks: {
        // dòng từng series
        // @ts-ignore
        label: (ctx) => `${ctx.dataset.label}: ${ctx.raw}`,
        // dòng tổng cho cột (cuối tooltip)
        footer: (items) => {
          const sum = items.reduce((acc, it) => {
            const ds = it.dataset as any;
            const v = Number(ds?.data?.[it.dataIndex] ?? 0);
            return acc + (isNaN(v) ? 0 : v);
          }, 0);
          return `${totalLabel}: ${sum.toLocaleString()}`;
        }
      }
    }
  },
  hover: { mode: 'nearest', intersect: true },
  scales: {
    x: {
      type: 'category',
      stacked: true,
      grid: { display: false },
      title: { display: false },
      ticks: {
        autoSkip: false,
        maxRotation: 0,
        minRotation: 0,
        callback: function (this, value: any, index: number) {
          // Lấy đúng nhãn đã truyền trong data.labels
          const labels: string[] = (this as any)?.chart?.data?.labels ?? [];
          const full = labels[index] ?? String(value);
      
          // KHÔNG tự skip nữa — luôn trả về nhãn đã rút gọn
          const g = (granularity ?? 'day');
          return shrinkTickLabel(String(full ?? ''), g, preset);
        }
      }      
    },
    y: {
      stacked: true,
      beginAtZero: true,
      title: { display: false },
      grid: { color: 'rgba(156,163,175,0.2)' },
      ticks: { precision: 0 }
    }
  }
});

const buildPieOptions = (): ChartOptions<'pie'> => ({
  maintainAspectRatio: false,
  responsive: true,
  layout: { padding: { top: 8, right: 8, bottom: 8, left: 8 } },
  plugins: {
    legend: { position: 'right', labels: { usePointStyle: true, boxWidth: 10, padding: 12 } },
    tooltip: {
      callbacks: {
        // @ts-ignore
        label: (ctx) => {
          const dataset = ctx.dataset;
          const total = (dataset.data as number[]).reduce((a, b) => a + b, 0);
          const val = Number(ctx.raw ?? 0);
          const pct = total ? ((val / total) * 100).toFixed(1) : '0.0';
          return `${ctx.label}: ${val} (${pct}%)`;
        }
      }
    }
  }
});

/* ===================== Status meta for UI ===================== */
type StatusKey = 'Active' | 'Offline' | 'Maintenance' | 'Error';
const STATUS_META: Record<StatusKey, { box: string; icon: string; tone: 'success'|'warning'|'info'|'danger' }> = {
  Active:      { box: 'bg-green-100',  icon: 'pi pi-camera text-green-500',         tone: 'success' },
  Offline:     { box: 'bg-orange-100', icon: 'pi pi-camera text-red-500',           tone: 'warning' },
  Maintenance: { box: 'bg-cyan-100',   icon: 'pi pi-wrench text-cyan-500',          tone: 'info'    },
  Error:       { box: 'bg-purple-100', icon: 'pi pi-exclamation-triangle text-purple-500', tone: 'danger' }
};

/* ==== Severity fixed colors + labels ==== */
const SEVERITY_META: Record<number, { label: string; color: string }> = {
  0: { label: 'Very Low',  color: '#22C55E' }, // xanh lá
  1: { label: 'Low',       color: '#3B82F6' }, // xanh lam
  2: { label: 'Moderate',  color: '#F59E0B' }, // cam
  3: { label: 'High',      color: '#EF4444' }, // đỏ
  4: { label: 'Critical',  color: '#A855F7' }, // tím (có thể chọn #8B0000 để đậm hơn)
};


/* ===================== Component ===================== */
const Dashboard = () => {
  const { t } = useTranslation();
  const { layoutConfig } = useContext(LayoutContext);

  /* -------- Camera cards & details dialog -------- */
  const [camLoading, setCamLoading] = useState(false);
  const [camErr, setCamErr] = useState<string | null>(null);
  const [cameras, setCameras] = useState<{active:number; offline:number; maintenance:number; error:number}>({
    active: 0, offline: 0, maintenance: 0, error: 0
  });
  const [camNames, setCamNames] =
    useState<Record<StatusKey, string[]>>({ Active: [], Offline: [], Maintenance: [], Error: [] });

  // ONE dialog for all statuses
  const statusOrder: StatusKey[] = ['Active', 'Offline', 'Maintenance', 'Error'];
  const [showCamDialog, setShowCamDialog] = useState(false);
  const [activeCamIndex, setActiveCamIndex] = useState(0);
  const [camFilter, setCamFilter] = useState('');

  const totalCameras =
    cameras.active + cameras.offline + cameras.maintenance + cameras.error;

  const filteredNames = (key: StatusKey) => {
    const list = camNames[key] ?? [];
    if (!camFilter.trim()) return list;
    const q = camFilter.toLowerCase();
    return list.filter(n => n.toLowerCase().includes(q));
  };

  /* -------- Controls (Bar) -------- */
  const personPresetOptions: PeriodOption[] = [
    { label: t('Today (Hourly)'), value: 'today_hourly' },
    { label: t('This Month (Daily)'), value: 'month_daily' },
    { label: t('This Year (Monthly)'), value: 'year_monthly' },
    { label: t('Custom (Hourly)'), value: 'custom_hourly' },
    { label: t('Custom (Daily)'), value: 'custom_daily' },
  ];
  const [personPreset, setPersonPreset] = useState<Preset>('today_hourly');
  const [personFrom, setPersonFrom] = useState<Date | null>(null);
  const [personTo, setPersonTo] = useState<Date | null>(null);

  const severityPresetOptions: PeriodOption[] = [
    { label: t('Today (Hourly)'), value: 'today_hourly' },
    { label: t('This Month (Daily)'), value: 'month_daily' },
    { label: t('This Year (Monthly)'), value: 'year_monthly' },
    { label: t('Custom (Hourly)'), value: 'custom_hourly' },
    { label: t('Custom (Daily)'), value: 'custom_daily' },
  ];
  const [severityPreset, setSeverityPreset] = useState<Preset>('today_hourly');
  const [severityFrom, setSeverityFrom] = useState<Date | null>(null);
  const [severityTo, setSeverityTo] = useState<Date | null>(null);

  /* -------- Datasets (Bar) -------- */
  const [personLoading, setPersonLoading] = useState(false);
  const [personErr, setPersonErr] = useState<string | null>(null);
  const [personSeries, setPersonSeries] = useState<PersonSeries[]>([]);
  const [personGranularity, setPersonGranularity] = useState<Granularity | null>(null);

  const [sevLoading, setSevLoading] = useState(false);
  const [sevErr, setSevErr] = useState<string | null>(null);
  const [sevSeries, setSevSeries] = useState<SeveritySeries[]>([]);
  const [sevGranularity, setSevGranularity] = useState<Granularity | null>(null);

  /* -------- Datasets (Pie - current hour) -------- */
  const [personPieData, setPersonPieData] = useState<ChartData<'pie'> | null>(null);
  const [personPieTotal, setPersonPieTotal] = useState<number | null>(null);
  const [personPieCaption, setPersonPieCaption] = useState<string>('');

  const [severityPieData, setSeverityPieData] = useState<ChartData<'pie'> | null>(null);
  const [severityPieTotal, setSeverityPieTotal] = useState<number | null>(null);
  const [severityPieCaption, setSeverityPieCaption] = useState<string>('');

  /* -------- Fetch Camera Summary -------- */
  useEffect(() => {
    const abort = new AbortController();
    (async () => {
      try {
        setCamLoading(true);
        setCamErr(null);
        const url = `${API_BASE}/reports/cameras`;
        const res = await fetch(url, { signal: abort.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const norm = normalizeCameraSummary(json);
        setCameras(norm);

        const raw: CameraSummaryItem[] = Array.isArray(json) ? json : Array.isArray(json?.data) ? json.data : [];
        const namesBy: Record<StatusKey, string[]> = { Active: [], Offline: [], Maintenance: [], Error: [] };
        for (const r of raw) {
          const key = (r.status ?? '') as StatusKey;
          if (key in namesBy) namesBy[key] = Array.isArray(r.camera_names) ? r.camera_names : [];
        }
        setCamNames(namesBy);
      } catch (e: any) {
        if (e?.name !== 'AbortError') setCamErr(e?.message ?? 'Fetch error');
      } finally {
        setCamLoading(false);
      }
    })();
    return () => abort.abort();
  }, []);

  /* -- datetime local to ISO-like with 'Z' -- */
  const formatLocalDateTime = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}Z`;
  };

  /* -------- Fetch Person BAR -------- */
  useEffect(() => {
    const abort = new AbortController();
    (async () => {
      try {
        setPersonLoading(true);
        setPersonErr(null);

        const params = new URLSearchParams();
        params.set('preset', personPreset);
        if (personPreset === 'custom_hourly' || personPreset === 'custom_daily') {
          if (!personFrom || !personTo) {
            setPersonSeries([]);
            setPersonLoading(false);
            return;
          }
          params.set('from', formatLocalDateTime(personFrom));
          params.set('to', formatLocalDateTime(personTo));
        }

        const url = `${API_BASE}/reports/persons?${params.toString()}`;
        const res = await fetch(url, { signal: abort.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json: PersonReportEnvelope = await res.json();
        const series = json?.data?.series ?? [];
        setPersonSeries(Array.isArray(series) ? series : []);
        setPersonGranularity((json?.data?.granularity ?? null) as Granularity | null);
      } catch (e: any) {
        if (e?.name !== 'AbortError') setPersonErr(e?.message ?? 'Fetch error');
      } finally {
        setPersonLoading(false);
      }
    })();

    return () => abort.abort();
  }, [personPreset, personFrom, personTo]);

  /* -------- Fetch Severity BAR -------- */
  useEffect(() => {
    const abort = new AbortController();
    (async () => {
      try {
        setSevLoading(true);
        setSevErr(null);

        const params = new URLSearchParams();
        params.set('preset', severityPreset);
        if (severityPreset === 'custom_hourly' || severityPreset === 'custom_daily') {
          if (!severityFrom || !severityTo) {
            setSevSeries([]);
            setSevLoading(false);
            return;
          }
          params.set('from', formatLocalDateTime(severityFrom));
          params.set('to', formatLocalDateTime(severityTo));
        }

        const url = `${API_BASE}/reports/severities?${params.toString()}`;
        const res = await fetch(url, { signal: abort.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json: SeverityReportEnvelope = await res.json();
        const series = json?.data?.series ?? [];
        setSevSeries(Array.isArray(series) ? series : []);
        setSevGranularity((json?.data?.granularity ?? null) as Granularity | null);
      } catch (e: any) {
        if (e?.name !== 'AbortError') setSevErr(e?.message ?? 'Fetch error');
      } finally {
        setSevLoading(false);
      }
    })();
    return () => abort.abort();
  }, [severityPreset, severityFrom, severityTo]);

  /* -------- Fetch PIE (current hour ONLY) -------- */
  useEffect(() => {
    const abort = new AbortController();
    (async () => {
      try {
        // Person current hour
        const personUrl = `${API_BASE}/reports/persons?preset=today_hourly`;
        const pres = await fetch(personUrl, { signal: abort.signal });
        if (pres.ok) {
          const pjson: PersonReportEnvelope = await pres.json();
          const pseries = pjson?.data?.series ?? [];
          const rawKeys = getSortedLabelsFromSeries(pseries);
          const pick = pickCurrentHourBucket(rawKeys);
          if (pick && sumAtBucket(pseries as any, pick) > 0) {
            const pie = buildPersonPieData(pseries as any, pick);
            setPersonPieData(pie);
            const total = (pie.datasets?.[0]?.data as number[] | undefined)?.reduce((a, b) => a + b, 0) ?? 0;
            setPersonPieTotal(total);
            setPersonPieCaption('');
          } else {
            setPersonPieData(null);
            setPersonPieTotal(null);
            setPersonPieCaption(t('No data for the current hour.'));
          }
        } else {
          setPersonPieData(null);
          setPersonPieTotal(null);
          setPersonPieCaption(t('Failed to load current hour data.'));
        }

        // Severity current hour
        const sevUrl = `${API_BASE}/reports/severities?preset=today_hourly`;
        const sres = await fetch(sevUrl, { signal: abort.signal });
        if (sres.ok) {
          const sjson: SeverityReportEnvelope = await sres.json();
          const sseries = sjson?.data?.series ?? [];
          const rawKeys = getSortedLabelsFromSeries(sseries);
          const pick = pickCurrentHourBucket(rawKeys);
          if (pick && sumAtBucket(sseries as any, pick) > 0) {
            const pie = buildSeverityPieData(sseries as SeveritySeries[], pick);
            setSeverityPieData(pie);
            const total = (pie.datasets?.[0]?.data as number[] | undefined)?.reduce((a, b) => a + b, 0) ?? 0;
            setSeverityPieTotal(total);
            setSeverityPieCaption('');
          } else {
            setSeverityPieData(null);
            setSeverityPieTotal(null);
            setSeverityPieCaption(t('No data for the current hour.'));
          }
        } else {
          setSeverityPieData(null);
          setSeverityPieTotal(null);
          setSeverityPieCaption(t('Failed to load current hour data.'));
        }
      } catch (e: any) {
        if (e?.name !== 'AbortError') {
          setPersonPieData(null);
          setSeverityPieData(null);
          setPersonPieTotal(null);
          setSeverityPieTotal(null);
          setPersonPieCaption(t('Error loading current hour data.'));
          setSeverityPieCaption(t('Error loading current hour data.'));
        }
      }
    })();

    return () => abort.abort();
  }, []); // load 1 lần

  /* -------- Derived BAR data -------- */
  const personBarData = useMemo(() => {
    const labelsRaw = getSortedLabelsFromSeries(personSeries);
    const g = personGranularity ?? 'day';
    const labelsFmt = labelsRaw.map(b => formatBucketLabel(b, g, personPreset));
    return buildStackedBarFromSeriesDisplay(personSeries, labelsRaw, labelsFmt);
  }, [personSeries, personGranularity, personPreset]);

  const severityBarData = useMemo(() => {
    const labelsRaw = getSortedLabelsFromSeries(sevSeries);
    const g = sevGranularity ?? 'day';
    const labelsFmt = labelsRaw.map(b => formatBucketLabel(b, g, severityPreset));
    return buildStackedBarFromSeverityDisplay(sevSeries, labelsRaw, labelsFmt);
  }, [sevSeries, sevGranularity, severityPreset]);

  /* -------- Toolbars -------- */
  const personToolbar = (
    <div className="flex flex-wrap gap-2 align-items-center">
      <Dropdown
        value={personPreset}
        onChange={(e) => setPersonPreset(e.value)}
        options={personPresetOptions}
        optionLabel="label"
        optionValue="value"
        placeholder={t('Select preset')}
        className="w-16rem"
      />
      {(personPreset === 'custom_hourly' || personPreset === 'custom_daily') && (
        <>
          <Calendar
            value={personFrom}
            onChange={(e) => setPersonFrom(e.value as Date)}
            showTime={personPreset === 'custom_hourly'}
            hourFormat="24"
            placeholder={t('From')}
            showIcon
            dateFormat="dd/mm/yy"
          />
          <Calendar
            value={personTo}
            onChange={(e) => setPersonTo(e.value as Date)}
            showTime={personPreset === 'custom_hourly'}
            hourFormat="24"
            placeholder={t('To')}
            showIcon
            dateFormat="dd/mm/yy"
          />
        </>
      )}
    </div>
  );

  const severityToolbar = (
    <div className="flex flex-wrap gap-2 align-items-center">
      <Dropdown
        value={severityPreset}
        onChange={(e) => setSeverityPreset(e.value)}
        options={severityPresetOptions}
        optionLabel="label"
        optionValue="value"
        placeholder={t('Select preset')}
        className="w-16rem"
      />
      {(severityPreset === 'custom_hourly' || severityPreset === 'custom_daily') && (
        <>
          <Calendar
            value={severityFrom}
            onChange={(e) => setSeverityFrom(e.value as Date)}
            showTime={severityPreset === 'custom_hourly'}
            hourFormat="24"
            placeholder={t('From')}
            showIcon
            dateFormat="dd/mm/yy"
          />
          <Calendar
            value={severityTo}
            onChange={(e) => setSeverityTo(e.value as Date)}
            showTime={severityPreset === 'custom_hourly'}
            hourFormat="24"
            placeholder={t('To')}
            showIcon
            dateFormat="dd/mm/yy"
          />
        </>
      )}
    </div>
  );

  /* -------- Options (memo theo chart) -------- */
  const personBarOptions = useMemo(
    () => buildStackedBarOptions(personGranularity, personPreset),
    [personGranularity, personPreset]
  );
  const severityBarOptions = useMemo(
    () => buildStackedBarOptions(sevGranularity, severityPreset),
    [sevGranularity, severityPreset]
  );
  const pieOptions = useMemo(() => buildPieOptions(), []);

  /* ===================== Render ===================== */
  const cameraCards: Array<{
    key: StatusKey;
    title: string;
    colorBox: string;
    icon: string;
    value: number;
  }> = [
    { key: 'Active',      title: t('Active Cameras'),      colorBox: STATUS_META.Active.box,      icon: STATUS_META.Active.icon,      value: cameras.active },
    { key: 'Offline',     title: t('Offline Cameras'),     colorBox: STATUS_META.Offline.box,     icon: STATUS_META.Offline.icon,     value: cameras.offline },
    { key: 'Maintenance', title: t('Maintenance'),         colorBox: STATUS_META.Maintenance.box, icon: STATUS_META.Maintenance.icon, value: cameras.maintenance },
    { key: 'Error',       title: t('Error'),               colorBox: STATUS_META.Error.box,       icon: STATUS_META.Error.icon,       value: cameras.error },
  ];

  return (
    <div className="grid">
      {/* ====== CAMERA SUMMARY ====== */}
      <div className="col-12">
        <div className="card">
          {/* Header */}
          <div className="flex justify-content-between align-items-center mb-3">
            <h5 className="m-0">{t('Camera Status')}</h5>
            <div className="flex align-items-center gap-2">
              <Button
                icon="pi pi-list"
                label={t('View Details')}
                onClick={() => { setActiveCamIndex(0); setShowCamDialog(true); }}
                outlined
                size="small"
              />
            </div>
          </div>

          {/* Tiles */}
          <div className="grid">
          {cameraCards.map((c) => (
            <div className="col-12 lg:col-6 xl:col-3" key={c.key}>
              <div className="card p-4 flex align-items-center" style={{ minHeight: 120 }}>
                {/* Logo lớn bên trái */}
                <div
                  className={`flex align-items-center justify-content-center ${c.colorBox} border-round mr-4`}
                  style={{ width: '4.5rem', height: '4.5rem' }}
                >
                  <i className={`${c.icon} text-3xl`} />
                </div>

                {/* Thông tin bên phải */}
                <div className="flex flex-column justify-content-center">
                  <span className="text-700 font-semibold text-base mb-1">{c.title}</span>
                  <span className="text-900 font-bold text-2xl">
                    {camLoading ? '…' : c.value}
                  </span>
                </div>
              </div>
            </div>
          ))}

          </div>
        </div>
      </div>

      {/* ===== Dialog chi tiết camera (1 nơi thò-thụt) ===== */}
      <Dialog
        header={t('Camera List')}
        visible={showCamDialog}
        style={{ width: '60rem', maxWidth: '95vw' }}
        modal
        onHide={() => setShowCamDialog(false)}
      >
        <div className="flex justify-content-between align-items-center mb-3 gap-2">
          <span className="text-700">{t('Total')}: {totalCameras}</span>
          <span className="p-input-icon-left">
            <i className="pi pi-search" />
            <InputText
              value={camFilter}
              onChange={(e) => setCamFilter(e.target.value)}
              placeholder={t('Search by camera name')}
              className="w-18rem"
            />
          </span>
        </div>

        <TabView activeIndex={activeCamIndex} onTabChange={(e) => setActiveCamIndex(e.index)}>
          {statusOrder.map((key) => {
            const meta = STATUS_META[key];
            const list = filteredNames(key);
            const count = camNames[key]?.length ?? 0;
            return (
              <TabPanel
                key={key}
                header={
                  <span className="flex align-items-center gap-2">
                    {t(key)}
                    <Badge value={String(count)} severity={meta.tone} />
                  </span>
                }
              >
                {list.length === 0 ? (
                  <div className="text-500 py-4">{t('No items')}</div>
                ) : (
                  <div className="grid grid-nogutter gap-2">
                    {list.map((nm, idx) => (
                      <div className="col-12 md:col-6 lg:col-4" key={idx}>
                        <div
                          className="flex align-items-center gap-2 surface-50 border-1 border-200 border-round px-2 py-2"
                          style={{ minHeight: 38 }}
                          title={nm}
                        >
                          <i className={meta.icon} style={{ fontSize: 12, opacity: 0.85 }} />
                          <span
                            className="text-700"
                            style={{
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              display: 'inline-block',
                              width: '100%'
                            }}
                          >
                            {nm}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </TabPanel>
            );
          })}
        </TabView>
      </Dialog>


      {/* ====== PERSON ====== */}
      <div className="col-12">
        <div className="card flex flex-column gap-3">
          <div className="flex gap-2 align-items-center justify-content-between">
            <h5 className="m-0">{t('Person Detection Statistics')}</h5>
            {personToolbar}
          </div>

          <div className="grid">
            {/* Pie (giờ hiện tại) */}
            <div className={PIE_COL_CLASS}>
              <div className="surface-card border-round p-3">
                {typeof personPieTotal === 'number' && (
                  <div className="mb-3 font-medium">
{t('People detected in current hour')}: {personPieTotal}
                  </div>
                )}
                <div style={{ minHeight: CHART_MIN_HEIGHT }}>
                  {personPieData ? (
                    <Chart type="pie" data={personPieData} options={pieOptions} plugins={[pieCenterText]} />
                  ) : (
                    <div className="text-500">{t('No data for the current hour')}</div>
                  )}
                </div>
                {personPieCaption && <small className="text-500 block mt-2">{personPieCaption}</small>}
              </div>
            </div>

            {/* Bar (time-series) */}
            <div className={BAR_COL_CLASS}>
              <div className="surface-card border-round p-3">
                <div className="text-900 font-medium mb-3">{t('Time Series')}</div>
                <div style={{ minHeight: CHART_MIN_HEIGHT }}>
                  {personLoading ? (
                    <div className="text-500">{t('Loading data...')}</div>
                  ) : (
                    <Chart type="bar" data={ensureBarData(personBarData)} options={personBarOptions} />
                  )}
                </div>
                {personErr && <span className="text-red-500 text-sm mt-2 inline-block">{personErr}</span>}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ====== SEVERITY ====== */}
      <div className="col-12">
        <div className="card flex flex-column gap-3">
          <div className="flex gap-2 align-items-center justify-content-between">
            <h5 className="m-0">{t('Behavior Severity Statistics')}</h5>
            {severityToolbar}
          </div>

          <div className="grid">
            {/* Pie (giờ hiện tại) */}
            <div className={PIE_COL_CLASS}>
              <div className="surface-card border-round p-3">
                {typeof severityPieTotal === 'number' && (
                  <div className="mb-3 font-medium">
{t('Behaviors recorded in current hour')}: {severityPieTotal}
                  </div>
                )}
                <div style={{ minHeight: CHART_MIN_HEIGHT }}>
                  {severityPieData ? (
                    <Chart type="pie" data={severityPieData} options={pieOptions} plugins={[pieCenterText]} />
                  ) : (
                    <div className="text-500">{t('No data for the current hour')}</div>
                  )}
                </div>
                {severityPieCaption && <small className="text-500 block mt-2">{severityPieCaption}</small>}
              </div>
            </div>

            {/* Bar (time-series) */}
            <div className={BAR_COL_CLASS}>
              <div className="surface-card border-round p-3">
                <div className="text-900 font-medium mb-3">{t('Time Series')}</div>
                <div style={{ minHeight: CHART_MIN_HEIGHT }}>
                  {sevLoading ? (
                    <div className="text-500">{t('Loading data...')}</div>
                  ) : (
                    <Chart type="bar" data={ensureBarData(severityBarData)} options={severityBarOptions} />
                  )}
                </div>
                {sevErr && <span className="text-red-500 text-sm mt-2 inline-block">{sevErr}</span>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
