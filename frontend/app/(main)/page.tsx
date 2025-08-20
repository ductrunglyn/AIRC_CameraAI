'use client';

import { useContext, useEffect, useMemo, useState } from 'react';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Dropdown } from 'primereact/dropdown';
import { Chart } from 'primereact/chart';
import type { ChartOptions, ChartData } from 'chart.js';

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

function buildStackedBarFromSeries(series: PersonSeries[]): ChartData<'bar'> {
  const labelsSet = new Set<string>();
  series.forEach(s => s.data.forEach(p => labelsSet.add(p.bucket)));
  const labels = Array.from(labelsSet).sort();
  const datasets = series.map((s) => ({
    label: s.name,
    data: labels.map((b) => s.data.find((p) => p.bucket === b)?.count ?? 0),
    borderWidth: 1,
    stack: 'counts'
  }));
  return { labels, datasets };
}

/* === Severity === */
function buildStackedBarFromSeverity(series: SeveritySeries[]): ChartData<'bar'> {
  const labelsSet = new Set<string>();
  series.forEach(s => s.data.forEach(p => labelsSet.add(p.bucket)));
  const labels = Array.from(labelsSet).sort();
  const sorted = [...series].sort((a, b) => a.level - b.level);
  const datasets = sorted.map((s) => ({
    label: `Level ${s.level}`,
    data: labels.map((b) => s.data.find((p) => p.bucket === b)?.count ?? 0),
    borderWidth: 1,
    stack: 'sev_counts'
  }));
  return { labels, datasets };
}

const stackedBarOptions: ChartOptions<'bar'> = {
  maintainAspectRatio: false,
  aspectRatio: 0.8,
  responsive: true,
  plugins: {
    legend: { position: 'bottom', labels: { usePointStyle: true } },
    tooltip: {
      callbacks: {
        // @ts-ignore
        label: (ctx) => `${ctx.dataset.label}: ${ctx.raw}`
      }
    }
  },
  scales: {
    x: { stacked: true, grid: { display: false } },
    y: { stacked: true, beginAtZero: true }
  }
};

/* ===================== Component ===================== */
type StatusKey = 'Active' | 'Offline' | 'Maintenance' | 'Error';

const Dashboard = () => {
  const { layoutConfig } = useContext(LayoutContext);

  /* -------- Camera cards state -------- */
  const [camLoading, setCamLoading] = useState(false);
  const [camErr, setCamErr] = useState<string | null>(null);
  const [cameras, setCameras] = useState<{active:number; offline:number; maintenance:number; error:number}>({
    active: 0, offline: 0, maintenance: 0, error: 0
  });
  const [camNames, setCamNames] =
    useState<Record<StatusKey, string[]>>({ Active: [], Offline: [], Maintenance: [], Error: [] });

  // NEW: trạng thái ẩn/hiện riêng cho từng box
  const [showStatusList, setShowStatusList] =
    useState<Record<StatusKey, boolean>>({ Active: false, Offline: false, Maintenance: false, Error: false });

  const toggleStatusList = (key: StatusKey) =>
    setShowStatusList(prev => ({ ...prev, [key]: !prev[key] }));

  /* -------- Person chart controls -------- */
  const presetOptions: PeriodOption[] = [
    { label: 'Today (Hourly)', value: 'today_hourly' },
    { label: 'This Month (Daily)', value: 'month_daily' },
    { label: 'This Year (Monthly)', value: 'year_monthly' },
    { label: 'Custom (Hourly)', value: 'custom_hourly' },
    { label: 'Custom (Daily)', value: 'custom_daily' },
  ];
  const [preset, setPreset] = useState<Preset>('today_hourly');
  const [from, setFrom] = useState<Date | null>(null);
  const [to, setTo] = useState<Date | null>(null);

  /* -------- Person chart data -------- */
  const [personLoading, setPersonLoading] = useState(false);
  const [personErr, setPersonErr] = useState<string | null>(null);
  const [personSeries, setPersonSeries] = useState<PersonSeries[]>([]);

  /* -------- Severity chart data -------- */
  const [sevLoading, setSevLoading] = useState(false);
  const [sevErr, setSevErr] = useState<string | null>(null);
  const [sevSeries, setSevSeries] = useState<SeveritySeries[]>([]);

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

  /* -- helper: format local datetime to ISO-like with 'Z' but preserving local time -- */
  const formatLocalDateTime = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}Z`;
  };

  /* -------- Fetch Person Series -------- */
  useEffect(() => {
    const abort = new AbortController();
    (async () => {
      try {
        setPersonLoading(true);
        setPersonErr(null);

        const params = new URLSearchParams();
        params.set('preset', preset);
        if (preset === 'custom_hourly' || preset === 'custom_daily') {
          if (!from || !to) {
            setPersonSeries([]);
            setPersonLoading(false);
            return;
          }
          params.set('from', formatLocalDateTime(from));
          params.set('to', formatLocalDateTime(to));
        }

        const url = `${API_BASE}/reports/persons?${params.toString()}`;
        const res = await fetch(url, { signal: abort.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json: PersonReportEnvelope = await res.json();
        const series = json?.data?.series ?? [];
        setPersonSeries(Array.isArray(series) ? series : []);
      } catch (e: any) {
        if (e?.name !== 'AbortError') setPersonErr(e?.message ?? 'Fetch error');
      } finally {
        setPersonLoading(false);
      }
    })();

    return () => abort.abort();
  }, [preset, from, to]);

  /* -------- Fetch Severity Series -------- */
  useEffect(() => {
    const abort = new AbortController();
    (async () => {
      try {
        setSevLoading(true);
        setSevErr(null);

        const params = new URLSearchParams();
        params.set('preset', preset);
        if (preset === 'custom_hourly' || preset === 'custom_daily') {
          if (!from || !to) {
            setSevSeries([]);
            setSevLoading(false);
            return;
          }
          params.set('from', formatLocalDateTime(from));
          params.set('to', formatLocalDateTime(to));
        }

        const url = `${API_BASE}/reports/severities?${params.toString()}`;
        const res = await fetch(url, { signal: abort.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json: SeverityReportEnvelope = await res.json();
        const series = json?.data?.series ?? [];
        setSevSeries(Array.isArray(series) ? series : []);
      } catch (e: any) {
        if (e?.name !== 'AbortError') setSevErr(e?.message ?? 'Fetch error');
      } finally {
        setSevLoading(false);
      }
    })();
    return () => abort.abort();
  }, [preset, from, to]);

  /* -------- Derived chart data -------- */
  const personChartData = useMemo<ChartData<'bar'>>(
    () => buildStackedBarFromSeries(personSeries),
    [personSeries]
  );

  const severityChartData = useMemo<ChartData<'bar'>>(
    () => buildStackedBarFromSeverity(sevSeries),
    [sevSeries]
  );

  /* -------- UI controls for Person/Severity -------- */
  const periodToolbar = (
    <div className="flex flex-wrap gap-2 align-items-center">
      <Dropdown
        value={preset}
        onChange={(e) => setPreset(e.value)}
        options={presetOptions}
        optionLabel="label"
        optionValue="value"
        placeholder="Select preset"
        className="w-16rem"
      />
      {(preset === 'custom_hourly' || preset === 'custom_daily') && (
        <>
          <Calendar
            value={from}
            onChange={(e) => setFrom(e.value as Date)}
            showTime={preset === 'custom_hourly'}
            hourFormat="24"
            placeholder="From"
            showIcon
            dateFormat='dd/mm/yy'
          />
          <Calendar
            value={to}
            onChange={(e) => setTo(e.value as Date)}
            showTime={preset === 'custom_hourly'}
            hourFormat="24"
            placeholder="To"
            showIcon
            dateFormat='dd/mm/yy'
          />
        </>
      )}
    </div>
  );

  /* ===================== Render ===================== */
  const cameraCards: Array<{
    key: StatusKey;
    title: string;
    colorBox: string;
    icon: string;
    value: number;
    valueGetter: () => number;
  }> = [
    { key: 'Active', title: 'Active Cameras', colorBox: 'bg-green-100', icon: 'pi pi-camera text-green-500', value: cameras.active, valueGetter: () => cameras.active },
    { key: 'Offline', title: 'Offline Cameras', colorBox: 'bg-orange-100', icon: 'pi pi-camera text-red-500', value: cameras.offline, valueGetter: () => cameras.offline },
    { key: 'Maintenance', title: 'Maintenance', colorBox: 'bg-cyan-100', icon: 'pi pi-wrench text-cyan-500', value: cameras.maintenance, valueGetter: () => cameras.maintenance },
    { key: 'Error', title: 'Error', colorBox: 'bg-purple-100', icon: 'pi pi-exclamation-triangle text-purple-500', value: cameras.error, valueGetter: () => cameras.error },
  ];

  return (
    <div className="grid">
      {/* ====== Camera summary cards (mỗi card có ẩn/hiện danh sách) ====== */}
      {cameraCards.map((c) => {
        const names = camNames[c.key] ?? [];
        const opened = showStatusList[c.key];
        return (
          <div className="col-12 lg:col-6 xl:col-3" key={c.key}>
            <div className="card mb-0">
              <div className="flex justify-content-between mb-3">
                <div className="flex flex-column">
                  <span className="block font-bold mb-3">{c.title}</span>
                  <div className="text-900 font-medium text-xl">{camLoading ? '...' : c.value}</div>
                </div>
                <div className={`flex align-items-center justify-content-center ${c.colorBox} border-round`} style={{ width: '2.5rem', height: '2.5rem' }}>
                  <i className={`${c.icon} text-xl`} />
                </div>
              </div>

              <div className="flex align-items-center justify-content-between">
                {camErr ? (
                  <span className="text-red-500 text-sm">{camErr}</span>
                ) : (
                  <span className="text-500">Real-time status</span>
                )}

                <Button
                  type="button"
                  icon={opened ? 'pi pi-chevron-up' : 'pi pi-chevron-down'}
                  label={opened ? 'Hide list' : `Show list (${names.length})`}
                  onClick={() => toggleStatusList(c.key)}
                  outlined
                  size="small"
                  className="ml-auto"
                  disabled={camLoading || names.length === 0}
                />
              </div>

              {opened && (
                <div className="mt-3" style={{ maxHeight: 220, overflow: 'auto' }}>
                  {names.length === 0 ? (
                    <span className="text-500">No items</span>
                  ) : (
                    <ul className="m-0 pl-3">
                      {names.map((nm, idx) => (
                        <li key={idx} className="mb-2 text-700">{nm}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* ====== Person chart (bigger) ====== */}
      <div className="col-12">
        <div className="card flex flex-column gap-3">
          <div className="flex gap-2 align-items-center justify-content-between">
            <h5>Person Detection Statistics</h5>
            {periodToolbar}
          </div>
          {personErr && <span className="text-red-500 text-sm">{personErr}</span>}
          <div style={{ minHeight: 520 }}>
            {personLoading ? (
              <div className="text-500">Loading data...</div>
            ) : (
              <Chart type="bar" data={personChartData} options={stackedBarOptions} />
            )}
          </div>
        </div>
      </div>

      {/* === Severity chart (stacked by level) === */}
      <div className="col-12">
        <div className="card flex flex-column gap-3">
          <div className="flex gap-2 align-items-center justify-content-between">
            <h5>Behavior Severity Statistics</h5>
            {periodToolbar}
          </div>
        {sevErr && <span className="text-red-500 text-sm">{sevErr}</span>}
          <div style={{ minHeight: 520 }}>
            {sevLoading ? (
              <div className="text-500">Loading data...</div>
            ) : (
              <Chart type="bar" data={severityChartData} options={stackedBarOptions} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
