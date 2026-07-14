import { useState, useEffect, useCallback } from 'react';
import AdminLayout from '../../../Layout/AdminLayout';
import api from '../../../../Services/api';

const C = {
    blue: '#0ea5e9', blueSoft: 'rgba(14,165,233,0.10)',
    green: '#16a34a', greenSoft: 'rgba(22,163,74,0.10)',
    amber: '#f59e0b', amberSoft: 'rgba(245,158,11,0.12)',
    red: '#ef4444', redSoft: 'rgba(239,68,68,0.10)',
    ink: '#0f172a', muted: '#64748b', line: '#e2e8f0',
};

function Panel({ children }) {
    return (
        <section className="bg-white rounded-lg overflow-hidden" style={{ border: `1px solid ${C.line}`, boxShadow: '0 12px 30px rgba(15,23,42,0.06)' }}>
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

function formatFecha(fecha) {
    if (!fecha) return 'Nunca';
    return fecha.replace('T', ' ').slice(0, 19);
}

export default function ActividadUsuarios() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const { data: res } = await api.get('/admin/seguridad/actividad', { params: { search } });
            setData(res);
        } finally {
            setLoading(false);
        }
    }, [search]);

    useEffect(() => { load(); }, [load]);

    const usuarios = data?.usuarios ?? [];
    const resumen = data?.resumen ?? {};

    return (
        <AdminLayout title="Actividad de Usuarios" icon="bi bi-person-check">
            <div className="flex flex-wrap items-center gap-3 mb-5">
                <div className="flex items-center gap-2 bg-white border rounded-xl px-3 py-2 flex-1 max-w-xs" style={{ borderColor: C.line }}>
                    <i className="bi bi-search text-slate-400" />
                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar usuario…" className="border-none outline-none text-sm bg-transparent w-full" />
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
                <MetricCard icon="bi-people" label="Usuarios" value={resumen.total ?? 0} color={C.blue} bg={C.blueSoft} />
                <MetricCard icon="bi-broadcast" label="Con sesión activa" value={resumen.enLinea ?? 0} color={C.green} bg={C.greenSoft} />
                <MetricCard icon="bi-lock" label="Bloqueados" value={resumen.bloqueados ?? 0} color={C.red} bg={C.redSoft} />
                <MetricCard icon="bi-person-dash" label="Nunca ingresaron" value={resumen.nuncaIngresado ?? 0} color={C.amber} bg={C.amberSoft} />
            </div>

            {loading ? (
                <Panel><div className="h-64 flex items-center justify-center text-slate-400"><i className="bi bi-arrow-repeat animate-spin text-2xl" /></div></Panel>
            ) : (
                <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-x-auto">
                    <table className="w-full text-sm min-w-[900px]">
                        <thead>
                            <tr className="text-left border-b border-slate-100" style={{ background: 'linear-gradient(135deg,#f0f9ff,#fff)' }}>
                                {['Usuario', 'Roles', 'Estado', 'Último inicio de sesión', 'Sesión', 'Intentos fallidos'].map((h) => (
                                    <th key={h} className="px-4 py-3.5 font-semibold text-slate-600 text-xs uppercase tracking-wide">{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {usuarios.length === 0 ? (
                                <tr><td colSpan={6} className="text-center py-14 text-slate-400">No se encontraron usuarios</td></tr>
                            ) : usuarios.map((u) => {
                                const bloqueado = u.bloqueo_until && new Date(u.bloqueo_until).getTime() > Date.now();
                                return (
                                    <tr key={u.Id} className="border-b border-slate-50 hover:bg-blue-50/20">
                                        <td className="px-4 py-3">
                                            <div className="font-semibold text-slate-800">{u.NombreCompleto?.trim() || u.NombreUsuario}</div>
                                            <div className="text-xs text-slate-400">@{u.NombreUsuario}</div>
                                        </td>
                                        <td className="px-4 py-3 text-slate-500">{u.Roles || '—'}</td>
                                        <td className="px-4 py-3">
                                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${u.Estado === 'Activo' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                                                <span className={`w-1.5 h-1.5 rounded-full ${u.Estado === 'Activo' ? 'bg-emerald-500' : 'bg-slate-400'}`} />{u.Estado}
                                            </span>
                                            {bloqueado && (
                                                <span className="ml-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border bg-red-50 text-red-600 border-red-200">
                                                    <i className="bi bi-lock-fill text-[10px]" /> Bloqueado
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{formatFecha(u.ultimo_login)}</td>
                                        <td className="px-4 py-3">
                                            {u.EnLinea ? (
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border bg-emerald-50 text-emerald-700 border-emerald-200">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> En línea
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border bg-slate-100 text-slate-500 border-slate-200">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400" /> Sin sesión
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-slate-500">{u.intentos_fallidos ?? 0}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </AdminLayout>
    );
}
