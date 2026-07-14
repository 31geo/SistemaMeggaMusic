import { useState, useEffect, useCallback } from 'react';
import AdminLayout from '../../../Layout/AdminLayout';
import api from '../../../../Services/api';

const C = {
    blue: '#0ea5e9', blueSoft: 'rgba(14,165,233,0.10)',
    ink: '#0f172a', muted: '#64748b', line: '#e2e8f0',
};

const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };

function Panel({ title, subtitle, children }) {
    return (
        <section className="bg-white rounded-lg overflow-hidden" style={{ border: `1px solid ${C.line}`, boxShadow: '0 12px 30px rgba(15,23,42,0.06)' }}>
            {(title || subtitle) && (
                <div className="px-5 py-4" style={{ borderBottom: `1px solid ${C.line}` }}>
                    {title && <h3 className="text-base font-black m-0" style={{ color: C.ink }}>{title}</h3>}
                    {subtitle && <p className="text-xs font-semibold m-0 mt-1" style={{ color: C.muted }}>{subtitle}</p>}
                </div>
            )}
            {children}
        </section>
    );
}

const accionColor = (accion = '') => {
    const a = accion.toLowerCase();
    if (a.includes('eliminar') || a.includes('anular')) return { bg: 'bg-red-50 text-red-600 border-red-200', dot: 'bg-red-500' };
    if (a.includes('crear') || a.includes('login')) return { bg: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' };
    if (a.includes('logout')) return { bg: 'bg-slate-100 text-slate-600 border-slate-200', dot: 'bg-slate-400' };
    return { bg: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-400' };
};

function AccionBadge({ accion }) {
    const s = accionColor(accion);
    return (
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${s.bg}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />{accion}
        </span>
    );
}

export default function Auditoria() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [fechaInicio, setFechaInicio] = useState(daysAgo(30));
    const [fechaFin, setFechaFin] = useState(today());
    const [usuarioId, setUsuarioId] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const { data: res } = await api.get('/admin/seguridad/auditoria', {
                params: { fecha_inicio: fechaInicio, fecha_fin: fechaFin, usuario_id: usuarioId, search, page },
            });
            setData(res);
        } finally {
            setLoading(false);
        }
    }, [fechaInicio, fechaFin, usuarioId, search, page]);

    useEffect(() => { load(); }, [load]);
    useEffect(() => { setPage(1); }, [fechaInicio, fechaFin, usuarioId, search]);

    const registros = data?.registros ?? [];

    return (
        <AdminLayout title="Auditoría de Acciones" icon="bi bi-activity">
            <div className="flex flex-wrap items-center gap-3 mb-5">
                <div className="flex items-center gap-2 bg-white border rounded-xl px-3 py-2" style={{ borderColor: C.line }}>
                    <i className="bi bi-calendar3 text-sm" style={{ color: C.muted }} />
                    <input type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} className="border-none outline-none text-sm bg-transparent" />
                    <span className="text-slate-400 text-sm">→</span>
                    <input type="date" value={fechaFin} onChange={(e) => setFechaFin(e.target.value)} className="border-none outline-none text-sm bg-transparent" />
                </div>
                <select value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)} className="px-3 py-2.5 border rounded-xl text-sm outline-none bg-white cursor-pointer max-w-[220px]" style={{ borderColor: C.line, color: C.ink }}>
                    <option value="">Todos los usuarios</option>
                    {(data?.usuarios ?? []).map((u) => (
                        <option key={u.Id} value={u.Id}>{u.NombreCompleto?.trim() || u.NombreUsuario}</option>
                    ))}
                </select>
                <div className="flex items-center gap-2 bg-white border rounded-xl px-3 py-2 flex-1 max-w-xs" style={{ borderColor: C.line }}>
                    <i className="bi bi-search text-slate-400" />
                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Acción, detalle, usuario…" className="border-none outline-none text-sm bg-transparent w-full" />
                </div>
            </div>

            {loading ? (
                <Panel><div className="h-64 flex items-center justify-center text-slate-400"><i className="bi bi-arrow-repeat animate-spin text-2xl" /></div></Panel>
            ) : (
                <>
                    <Panel title="Acciones más frecuentes" subtitle={`Periodo ${fechaInicio} — ${fechaFin}`}>
                        <div className="p-4 flex flex-wrap gap-3">
                            {(data?.porAccion ?? []).length === 0 ? (
                                <p className="text-sm text-slate-400 py-2">Sin datos</p>
                            ) : data.porAccion.map((a, i) => (
                                <div key={i} className="px-4 py-2.5 rounded-lg" style={{ background: C.blueSoft }}>
                                    <span className="text-xs font-bold" style={{ color: C.muted }}>{a.Accion}</span>
                                    <p className="text-sm font-black m-0" style={{ color: C.blue }}>{a.cantidad}</p>
                                </div>
                            ))}
                        </div>
                    </Panel>

                    <div className="h-5" />

                    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-x-auto">
                        <table className="w-full text-sm min-w-[900px]">
                            <thead>
                                <tr className="text-left border-b border-slate-100" style={{ background: 'linear-gradient(135deg,#f0f9ff,#fff)' }}>
                                    {['Fecha', 'Usuario', 'Acción', 'Detalle', 'IP'].map((h) => (
                                        <th key={h} className="px-4 py-3.5 font-semibold text-slate-600 text-xs uppercase tracking-wide">{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {registros.length === 0 ? (
                                    <tr><td colSpan={5} className="text-center py-14 text-slate-400">No hay registros de auditoría en este periodo</td></tr>
                                ) : registros.map((r) => (
                                    <tr key={r.AuditoriaId} className="border-b border-slate-50 hover:bg-blue-50/20 align-top">
                                        <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{r.Fecha?.replace('T', ' ').slice(0, 19)}</td>
                                        <td className="px-4 py-3 font-medium text-slate-800 max-w-[160px] truncate">{r.NombreCompleto || r.NombreUsuario || `Usuario #${r.UsuarioId}`}</td>
                                        <td className="px-4 py-3"><AccionBadge accion={r.Accion} /></td>
                                        <td className="px-4 py-3 text-slate-500 max-w-[320px] truncate" title={r.Detalle}>{r.Detalle || '—'}</td>
                                        <td className="px-4 py-3 text-slate-400 font-mono text-xs">{r.IpAddress || '—'}</td>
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
