import { useState, useEffect, useCallback } from 'react';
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

function MetricCard({ icon, label, value, color, bg }) {
    return (
        <article className="bg-white rounded-lg p-4 flex items-center gap-3 min-w-0" style={{ border: `1px solid ${C.line}`, boxShadow: '0 10px 24px rgba(15,23,42,0.05)' }}>
            <div className="w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: bg }}>
                <i className={`bi ${icon} text-xl`} style={{ color }} />
            </div>
            <div className="min-w-0">
                <p className="text-xs font-black uppercase m-0 mb-1" style={{ color: C.muted, letterSpacing: '0.06em' }}>{label}</p>
                <p className="text-lg lg:text-xl font-black m-0 truncate" style={{ color: C.ink }}>{value}</p>
            </div>
        </article>
    );
}

function SunatBadge({ estado }) {
    const map = {
        Aceptado: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' },
        ANULADO: { cls: 'bg-red-50 text-red-600 border-red-200', dot: 'bg-red-500' },
        Rechazado: { cls: 'bg-red-50 text-red-600 border-red-200', dot: 'bg-red-500' },
        Pendiente: { cls: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-400' },
    };
    const s = map[estado] ?? map.Pendiente;
    return (
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${s.cls}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />{estado || 'Pendiente'}
        </span>
    );
}

function DailyBars({ porDia }) {
    const width = 760, height = 220, pad = { top: 16, right: 16, bottom: 30, left: 56 };
    const chartW = width - pad.left - pad.right, chartH = height - pad.top - pad.bottom;
    const max = Math.max(1, ...porDia.map((d) => Number(d.total)));
    const band = chartW / Math.max(porDia.length, 1);
    const barW = Math.min(26, Math.max(6, band * 0.55));

    if (!porDia.length) {
        return (
            <div className="h-56 flex flex-col items-center justify-center text-center px-4">
                <i className="bi bi-bar-chart text-3xl mb-2" style={{ color: C.muted }} />
                <p className="text-sm font-bold m-0" style={{ color: C.ink }}>Sin ventas en el periodo</p>
            </div>
        );
    }

    return (
        <div className="px-3 pb-4 overflow-x-auto">
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[620px]">
                {[0, 1, 2, 3].map((step) => {
                    const yy = pad.top + (step / 3) * chartH;
                    const value = max - (step / 3) * max;
                    return (
                        <g key={step}>
                            <line x1={pad.left} x2={width - pad.right} y1={yy} y2={yy} stroke={C.line} strokeDasharray="4 6" />
                            <text x={pad.left - 10} y={yy + 4} textAnchor="end" fontSize="10" fill={C.muted}>S/ {Number(value).toFixed(0)}</text>
                        </g>
                    );
                })}
                {porDia.map((d, i) => {
                    const center = pad.left + band * i + band / 2;
                    const h = (Number(d.total) / max) * chartH;
                    return (
                        <g key={d.fecha}>
                            <rect x={center - barW / 2} y={pad.top + chartH - h} width={barW} height={h} rx="3" fill={C.blue}>
                                <title>{`${d.fecha}: ${fmt(d.total)} (${d.cantidad} ventas)`}</title>
                            </rect>
                            {(porDia.length <= 15 || i % Math.ceil(porDia.length / 15) === 0) && (
                                <text x={center} y={height - 12} textAnchor="middle" fontSize="9" fontWeight="700" fill={C.muted}>
                                    {d.fecha?.slice(8, 10)}
                                </text>
                            )}
                        </g>
                    );
                })}
            </svg>
        </div>
    );
}

export default function ReporteVentas() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [fechaInicio, setFechaInicio] = useState(startOfMonth());
    const [fechaFin, setFechaFin] = useState(today());
    const [estado, setEstado] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const { data: res } = await api.get('/admin/reportes/ventas', {
                params: { fecha_inicio: fechaInicio, fecha_fin: fechaFin, estado, search, page },
            });
            setData(res);
        } finally {
            setLoading(false);
        }
    }, [fechaInicio, fechaFin, estado, search, page]);

    useEffect(() => { load(); }, [load]);
    useEffect(() => { setPage(1); }, [fechaInicio, fechaFin, estado, search]);

    const resumen = data?.resumen ?? {};
    const ventas = data?.ventas ?? [];

    const exportar = () => {
        const params = new URLSearchParams({ fecha_inicio: fechaInicio, fecha_fin: fechaFin, estado });
        window.open(`/api/admin/reportes/ventas/export?${params.toString()}`, '_blank');
    };

    return (
        <AdminLayout title="Reporte de Ventas" icon="bi bi-graph-up">
            <div className="flex flex-wrap items-center gap-3 mb-5">
                <div className="flex items-center gap-2 bg-white border rounded-xl px-3 py-2" style={{ borderColor: C.line }}>
                    <i className="bi bi-calendar3 text-sm" style={{ color: C.muted }} />
                    <input type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} className="border-none outline-none text-sm bg-transparent" />
                    <span className="text-slate-400 text-sm">→</span>
                    <input type="date" value={fechaFin} onChange={(e) => setFechaFin(e.target.value)} className="border-none outline-none text-sm bg-transparent" />
                </div>
                <select value={estado} onChange={(e) => setEstado(e.target.value)} className="px-3 py-2.5 border rounded-xl text-sm outline-none bg-white cursor-pointer" style={{ borderColor: C.line, color: C.ink }}>
                    <option value="">Todos los estados</option>
                    <option value="Aceptado">Aceptado</option>
                    <option value="Pendiente">Pendiente</option>
                    <option value="Rechazado">Rechazado</option>
                    <option value="ANULADO">Anulado</option>
                </select>
                <div className="flex items-center gap-2 bg-white border rounded-xl px-3 py-2 flex-1 max-w-xs" style={{ borderColor: C.line }}>
                    <i className="bi bi-search text-slate-400" />
                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cliente, serie, número…" className="border-none outline-none text-sm bg-transparent w-full" />
                </div>
                <button onClick={exportar} className="ml-auto flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-semibold shadow-md hover:brightness-110 border-none cursor-pointer" style={{ background: 'linear-gradient(135deg,#38bdf8,#0284c7)' }}>
                    <i className="bi bi-download" /> Exportar CSV
                </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
                <MetricCard icon="bi-receipt" label="N° de ventas" value={resumen.numeroVentas ?? 0} color={C.blue} bg={C.blueSoft} />
                <MetricCard icon="bi-cash-stack" label="Monto total" value={fmt(resumen.montoTotal)} color={C.green} bg={C.greenSoft} />
                <MetricCard icon="bi-receipt-cutoff" label="IGV recaudado" value={fmt(resumen.igv)} color={C.amber} bg={C.amberSoft} />
                <MetricCard icon="bi-graph-up-arrow" label="Ticket promedio" value={fmt(resumen.ticketPromedio)} color={C.violet} bg={C.violetSoft} />
            </div>

            {loading ? (
                <Panel><div className="h-64 flex items-center justify-center text-slate-400"><i className="bi bi-arrow-repeat animate-spin text-2xl" /></div></Panel>
            ) : (
                <>
                    <div className="grid grid-cols-1 xl:grid-cols-[1.5fr_1fr] gap-5 mb-5">
                        <Panel title="Ventas por día" subtitle={`Periodo ${fechaInicio} — ${fechaFin}`}>
                            <DailyBars porDia={data?.porDia ?? []} />
                        </Panel>
                        <Panel title="Top 10 productos vendidos">
                            <div className="p-4 space-y-2 max-h-72 overflow-y-auto">
                                {(data?.topProductos ?? []).length === 0 ? (
                                    <p className="text-sm text-slate-400 text-center py-6">Sin datos</p>
                                ) : data.topProductos.map((p, i) => (
                                    <div key={i} className="flex items-center justify-between gap-3 py-1.5" style={{ borderBottom: `1px solid ${C.line}` }}>
                                        <span className="text-sm font-semibold truncate" style={{ color: C.ink }}>{p.producto}</span>
                                        <span className="text-xs font-black whitespace-nowrap" style={{ color: C.blue }}>{p.cantidad} und · {fmt(p.total)}</span>
                                    </div>
                                ))}
                            </div>
                        </Panel>
                    </div>

                    <Panel title="Métodos de pago" >
                        <div className="p-4 flex flex-wrap gap-3">
                            {(data?.porMetodoPago ?? []).map((m, i) => (
                                <div key={i} className="px-4 py-2.5 rounded-lg" style={{ background: C.blueSoft }}>
                                    <span className="text-xs font-bold" style={{ color: C.muted }}>{m.metodo}</span>
                                    <p className="text-sm font-black m-0" style={{ color: C.blue }}>{fmt(m.total)} ({m.cantidad})</p>
                                </div>
                            ))}
                        </div>
                    </Panel>

                    <div className="h-5" />

                    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-x-auto">
                        <table className="w-full text-sm min-w-[800px]">
                            <thead>
                                <tr className="text-left border-b border-slate-100" style={{ background: 'linear-gradient(135deg,#f0f9ff,#fff)' }}>
                                    {['#', 'Cliente', 'Fecha', 'Comprobante', 'Método Pago', 'Total', 'SUNAT'].map((h) => (
                                        <th key={h} className="px-4 py-3.5 font-semibold text-slate-600 text-xs uppercase tracking-wide">{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {ventas.length === 0 ? (
                                    <tr><td colSpan={7} className="text-center py-14 text-slate-400">No hay ventas en este periodo</td></tr>
                                ) : ventas.map((v) => (
                                    <tr key={v.VentaId} className="border-b border-slate-50 hover:bg-blue-50/20">
                                        <td className="px-4 py-3 text-slate-400 text-xs font-mono">{v.VentaId}</td>
                                        <td className="px-4 py-3 font-medium text-slate-800 max-w-[160px] truncate">{v.Cliente || '(sin nombre)'}</td>
                                        <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{v.Fecha?.slice(0, 10)}</td>
                                        <td className="px-4 py-3 font-mono text-slate-700 text-xs">{v.Serie}-{v.Numero}</td>
                                        <td className="px-4 py-3 text-slate-500">{v.MetodoPago || '—'}</td>
                                        <td className="px-4 py-3 font-semibold text-slate-800">{fmt(v.MontoTotal)}</td>
                                        <td className="px-4 py-3"><SunatBadge estado={v.EstadoSunat} /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {data?.last_page > 1 && (
                        <div className="flex items-center justify-between mt-4 text-sm text-slate-500">
                            <span>Página {data.current_page} de {data.last_page} · {data.total} registros</span>
                            <div className="flex gap-2">
                                <button onClick={() => setPage((p) => p - 1)} disabled={data.current_page === 1} className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer text-xs">Anterior</button>
                                <button onClick={() => setPage((p) => p + 1)} disabled={data.current_page === data.last_page} className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer text-xs">Siguiente</button>
                            </div>
                        </div>
                    )}
                </>
            )}
        </AdminLayout>
    );
}
