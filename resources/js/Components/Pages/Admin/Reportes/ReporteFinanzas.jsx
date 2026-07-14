import { useState, useEffect, useCallback, useMemo } from 'react';
import AdminLayout from '../../../Layout/AdminLayout';
import api from '../../../../Services/api';

const C = {
    blue: '#0ea5e9', blueSoft: 'rgba(14,165,233,0.10)',
    green: '#16a34a', greenSoft: 'rgba(22,163,74,0.10)',
    amber: '#f59e0b', amberSoft: 'rgba(245,158,11,0.12)',
    red: '#ef4444', redSoft: 'rgba(239,68,68,0.10)',
    violet: '#7c3aed', violetSoft: 'rgba(124,58,237,0.10)',
    ink: '#0f172a', muted: '#64748b', line: '#e2e8f0',
};

const fmt = (n) => `S/ ${Number(n ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const moneyCompact = (n) => `S/ ${Number(n ?? 0).toLocaleString('es-PE', { notation: 'compact', maximumFractionDigits: 1 })}`;
const today = () => new Date().toISOString().slice(0, 10);
const startOfMonth = () => { const d = new Date(); d.setDate(1); return d.toISOString().slice(0, 10); };

function Panel({ title, subtitle, action, children }) {
    return (
        <section className="bg-white rounded-lg overflow-hidden" style={{ border: `1px solid ${C.line}`, boxShadow: '0 12px 30px rgba(15,23,42,0.06)' }}>
            {(title || subtitle || action) && (
                <div className="px-5 py-4 flex items-start justify-between gap-4" style={{ borderBottom: `1px solid ${C.line}` }}>
                    <div className="min-w-0">
                        {title && <h3 className="text-base font-black m-0" style={{ color: C.ink }}>{title}</h3>}
                        {subtitle && <p className="text-xs font-semibold m-0 mt-1" style={{ color: C.muted }}>{subtitle}</p>}
                    </div>
                    {action}
                </div>
            )}
            {children}
        </section>
    );
}

function MetricCard({ icon, label, value, color, bg, trend }) {
    return (
        <article className="bg-white rounded-lg p-4 flex items-center gap-3 min-w-0" style={{ border: `1px solid ${C.line}`, boxShadow: '0 10px 24px rgba(15,23,42,0.05)' }}>
            <div className="w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: bg }}>
                <i className={`bi ${icon} text-xl`} style={{ color }} />
            </div>
            <div className="min-w-0">
                <p className="text-xs font-black uppercase m-0 mb-1" style={{ color: C.muted, letterSpacing: '0.06em' }}>{label}</p>
                <p className="text-lg lg:text-xl font-black m-0 truncate" style={{ color: C.ink }}>{value}</p>
                {trend && <p className="text-xs font-bold m-0 mt-1" style={{ color: trend.color }}>{trend.text}</p>}
            </div>
        </article>
    );
}

function TrendChart({ tendencia }) {
    const width = 760, height = 260, pad = { top: 20, right: 20, bottom: 36, left: 60 };
    const chartW = width - pad.left - pad.right, chartH = height - pad.top - pad.bottom;
    const values = tendencia.flatMap((m) => [Number(m.ventas), Number(m.compras)]);
    const max = Math.max(1, ...values);
    const x = (i) => pad.left + (tendencia.length <= 1 ? chartW / 2 : (i / (tendencia.length - 1)) * chartW);
    const y = (v) => pad.top + ((max - v) / max) * chartH;
    const pathFor = (key) => tendencia.map((m, i) => `${i === 0 ? 'M' : 'L'} ${x(i)} ${y(Number(m[key]))}`).join(' ');
    const hasData = tendencia.some((m) => m.ventas || m.compras);

    if (!hasData) {
        return (
            <div className="h-64 flex flex-col items-center justify-center text-center px-4">
                <i className="bi bi-graph-up text-3xl mb-2" style={{ color: C.muted }} />
                <p className="text-sm font-bold m-0" style={{ color: C.ink }}>Sin movimiento en los últimos meses</p>
            </div>
        );
    }

    return (
        <div className="px-3 pb-4 overflow-x-auto">
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[620px]">
                {[0, 1, 2, 3, 4].map((step) => {
                    const yy = pad.top + (step / 4) * chartH;
                    const value = max - (step / 4) * max;
                    return (
                        <g key={step}>
                            <line x1={pad.left} x2={width - pad.right} y1={yy} y2={yy} stroke={C.line} strokeDasharray="4 6" />
                            <text x={pad.left - 10} y={yy + 4} textAnchor="end" fontSize="11" fill={C.muted}>{moneyCompact(value)}</text>
                        </g>
                    );
                })}
                <path d={pathFor('ventas')} fill="none" stroke={C.blue} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                <path d={pathFor('compras')} fill="none" stroke={C.amber} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                {tendencia.map((m, i) => (
                    <g key={i}>
                        <circle cx={x(i)} cy={y(Number(m.ventas))} r="4.5" fill="#fff" stroke={C.blue} strokeWidth="3"><title>{`${m.mes}: ${fmt(m.ventas)}`}</title></circle>
                        <circle cx={x(i)} cy={y(Number(m.compras))} r="4.5" fill="#fff" stroke={C.amber} strokeWidth="3"><title>{`${m.mes}: ${fmt(m.compras)}`}</title></circle>
                        <text x={x(i)} y={height - 14} textAnchor="middle" fontSize="11" fontWeight="700" fill={C.muted}>{m.mes?.slice(0, 3)}</text>
                    </g>
                ))}
            </svg>
        </div>
    );
}

export default function ReporteFinanzas() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [fechaInicio, setFechaInicio] = useState(startOfMonth());
    const [fechaFin, setFechaFin] = useState(today());

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const { data: res } = await api.get('/admin/reportes/finanzas', { params: { fecha_inicio: fechaInicio, fecha_fin: fechaFin } });
            setData(res);
        } finally {
            setLoading(false);
        }
    }, [fechaInicio, fechaFin]);

    useEffect(() => { load(); }, [load]);

    const r = data?.resumen ?? {};
    const utilidadPositiva = Number(r.utilidadNeta ?? 0) >= 0;

    const rows = useMemo(() => ([
        { label: 'Ventas', value: r.totalVentas, color: C.blue, icon: 'bi-graph-up-arrow' },
        { label: 'IGV de ventas', value: r.totalIgv, color: C.blue, icon: 'bi-receipt' },
        { label: 'Compras', value: r.totalCompras, color: C.amber, icon: 'bi-bag-check' },
        { label: 'Pagos a trabajadores', value: r.pagosTrabajadores, color: C.violet, icon: 'bi-people-fill' },
        { label: 'Egresos totales', value: r.egresos, color: C.red, icon: 'bi-arrow-down-circle' },
        { label: 'Utilidad bruta', value: r.utilidadBruta, color: C.green, icon: 'bi-bank' },
        { label: 'Utilidad neta', value: r.utilidadNeta, color: utilidadPositiva ? C.green : C.red, icon: 'bi-cash-coin' },
    ]), [r, utilidadPositiva]);

    return (
        <AdminLayout title="Reporte Financiero" icon="bi bi-wallet2">
            <div className="flex flex-wrap items-center gap-3 mb-5">
                <div className="flex items-center gap-2 bg-white border rounded-xl px-3 py-2" style={{ borderColor: C.line }}>
                    <i className="bi bi-calendar3 text-sm" style={{ color: C.muted }} />
                    <input type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} className="border-none outline-none text-sm bg-transparent" />
                    <span className="text-slate-400 text-sm">→</span>
                    <input type="date" value={fechaFin} onChange={(e) => setFechaFin(e.target.value)} className="border-none outline-none text-sm bg-transparent" />
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
                <MetricCard icon="bi-graph-up-arrow" label="Ventas" value={fmt(r.totalVentas)} color={C.blue} bg={C.blueSoft} />
                <MetricCard icon="bi-bag-check" label="Compras" value={fmt(r.totalCompras)} color={C.amber} bg={C.amberSoft} />
                <MetricCard icon="bi-people-fill" label="Planilla" value={fmt(r.pagosTrabajadores)} color={C.violet} bg={C.violetSoft} />
                <MetricCard
                    icon={utilidadPositiva ? 'bi-arrow-up-right-circle-fill' : 'bi-arrow-down-right-circle-fill'}
                    label="Utilidad neta" value={fmt(r.utilidadNeta)}
                    color={utilidadPositiva ? C.green : C.red} bg={utilidadPositiva ? C.greenSoft : C.redSoft}
                    trend={{ text: `${Number(r.margenNeto ?? 0).toFixed(1)}% margen`, color: utilidadPositiva ? C.green : C.red }}
                />
            </div>

            {loading ? (
                <Panel><div className="h-64 flex items-center justify-center text-slate-400"><i className="bi bi-arrow-repeat animate-spin text-2xl" /></div></Panel>
            ) : (
                <div className="grid grid-cols-1 xl:grid-cols-[1.5fr_1fr] gap-5">
                    <Panel title="Tendencia (últimos 6 meses)" subtitle="Ventas vs. compras" action={
                        <div className="flex items-center gap-4 text-xs font-bold" style={{ color: C.muted }}>
                            <span className="inline-flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ background: C.blue }} />Ventas</span>
                            <span className="inline-flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ background: C.amber }} />Compras</span>
                        </div>
                    }>
                        <TrendChart tendencia={data?.tendencia ?? []} />
                    </Panel>

                    <Panel title="Resumen del periodo" subtitle={`${fechaInicio} — ${fechaFin}`}>
                        <div className="p-5 space-y-3">
                            {rows.map((row) => (
                                <div key={row.label} className="flex items-center justify-between gap-3 py-2" style={{ borderBottom: `1px solid ${C.line}` }}>
                                    <div className="flex items-center gap-2 min-w-0">
                                        <i className={`bi ${row.icon}`} style={{ color: row.color }} />
                                        <span className="text-sm font-bold truncate" style={{ color: C.ink }}>{row.label}</span>
                                    </div>
                                    <span className="text-sm font-black whitespace-nowrap" style={{ color: row.color }}>{fmt(row.value)}</span>
                                </div>
                            ))}
                            <div className="flex items-center justify-between gap-3 pt-1 text-xs" style={{ color: C.muted }}>
                                <span>{r.numeroVentas ?? 0} ventas</span>
                                <span>{r.numeroCompras ?? 0} compras</span>
                            </div>
                        </div>
                    </Panel>
                </div>
            )}
        </AdminLayout>
    );
}
