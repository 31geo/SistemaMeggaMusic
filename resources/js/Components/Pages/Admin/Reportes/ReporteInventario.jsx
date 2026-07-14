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

const fmt = (n) => `S/ ${Number(n ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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

function StockBadge({ estado }) {
    const map = {
        Agotado: { cls: 'bg-red-50 text-red-600 border-red-200', dot: 'bg-red-500' },
        Bajo: { cls: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-400' },
        Normal: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' },
    };
    const s = map[estado] ?? map.Normal;
    return (
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${s.cls}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />{estado}
        </span>
    );
}

export default function ReporteInventario() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [estadoStock, setEstadoStock] = useState('');
    const [page, setPage] = useState(1);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const { data: res } = await api.get('/admin/reportes/inventario', {
                params: { search, estado_stock: estadoStock, page },
            });
            setData(res);
        } finally {
            setLoading(false);
        }
    }, [search, estadoStock, page]);

    useEffect(() => { load(); }, [load]);
    useEffect(() => { setPage(1); }, [search, estadoStock]);

    const resumen = data?.resumen ?? {};
    const productos = data?.productos ?? [];

    const exportar = () => window.open('/api/admin/reportes/inventario/export', '_blank');

    return (
        <AdminLayout title="Reporte de Inventario" icon="bi bi-box-seam">
            <div className="flex flex-wrap items-center gap-3 mb-5">
                <div className="flex items-center gap-2 bg-white border rounded-xl px-3 py-2 flex-1 max-w-xs" style={{ borderColor: C.line }}>
                    <i className="bi bi-search text-slate-400" />
                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nombre, código, marca…" className="border-none outline-none text-sm bg-transparent w-full" />
                </div>
                <select value={estadoStock} onChange={(e) => setEstadoStock(e.target.value)} className="px-3 py-2.5 border rounded-xl text-sm outline-none bg-white cursor-pointer" style={{ borderColor: C.line, color: C.ink }}>
                    <option value="">Todos los niveles</option>
                    <option value="Agotado">Agotado</option>
                    <option value="Bajo">Stock bajo</option>
                    <option value="Normal">Normal</option>
                </select>
                <button onClick={exportar} className="ml-auto flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-semibold shadow-md hover:brightness-110 border-none cursor-pointer" style={{ background: 'linear-gradient(135deg,#34d399,#059669)' }}>
                    <i className="bi bi-download" /> Exportar CSV
                </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
                <MetricCard icon="bi-box2-heart" label="Productos" value={resumen.totalProductos ?? 0} color={C.blue} bg={C.blueSoft} />
                <MetricCard icon="bi-cash-stack" label="Valor de inventario" value={fmt(resumen.valorTotal)} color={C.green} bg={C.greenSoft} />
                <MetricCard icon="bi-exclamation-triangle" label="Stock bajo" value={resumen.bajoStock ?? 0} color={C.amber} bg={C.amberSoft} />
                <MetricCard icon="bi-x-circle" label="Agotados" value={resumen.agotados ?? 0} color={C.red} bg={C.redSoft} />
            </div>

            {loading ? (
                <Panel><div className="h-64 flex items-center justify-center text-slate-400"><i className="bi bi-arrow-repeat animate-spin text-2xl" /></div></Panel>
            ) : (
                <>
                    <Panel title="Valor de inventario por categoría">
                        <div className="p-4 flex flex-wrap gap-3">
                            {(data?.porCategoria ?? []).length === 0 ? (
                                <p className="text-sm text-slate-400 py-2">Sin datos</p>
                            ) : data.porCategoria.map((c, i) => (
                                <div key={i} className="px-4 py-2.5 rounded-lg" style={{ background: C.blueSoft }}>
                                    <span className="text-xs font-bold" style={{ color: C.muted }}>{c.categoria}</span>
                                    <p className="text-sm font-black m-0" style={{ color: C.blue }}>{fmt(c.valor)} ({c.cantidad} prod.)</p>
                                </div>
                            ))}
                        </div>
                    </Panel>

                    <div className="h-5" />

                    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-x-auto">
                        <table className="w-full text-sm min-w-[900px]">
                            <thead>
                                <tr className="text-left border-b border-slate-100" style={{ background: 'linear-gradient(135deg,#ecfdf5,#fff)' }}>
                                    {['Código', 'Nombre', 'Categoría', 'Precio', 'Stock', 'Mínimo', 'Valor', 'Estado'].map((h) => (
                                        <th key={h} className="px-4 py-3.5 font-semibold text-slate-600 text-xs uppercase tracking-wide">{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {productos.length === 0 ? (
                                    <tr><td colSpan={8} className="text-center py-14 text-slate-400">No hay productos que coincidan con el filtro</td></tr>
                                ) : productos.map((p) => (
                                    <tr key={p.ProductoId} className={`border-b border-slate-50 hover:bg-emerald-50/20 ${p.EstadoStock === 'Agotado' ? 'bg-red-50/30' : ''}`}>
                                        <td className="px-4 py-3 text-slate-400 text-xs font-mono">{p.Codigo}</td>
                                        <td className="px-4 py-3 font-medium text-slate-800 max-w-[200px] truncate">{p.Nombre}</td>
                                        <td className="px-4 py-3 text-slate-500">{p.Categoria || '—'}</td>
                                        <td className="px-4 py-3 text-slate-700">{fmt(p.Precio)}</td>
                                        <td className="px-4 py-3 font-semibold text-slate-800">{p.Stock} {p.Unidad}</td>
                                        <td className="px-4 py-3 text-slate-500">{p.StockMinimo}</td>
                                        <td className="px-4 py-3 font-semibold text-slate-800">{fmt(p.ValorInventario)}</td>
                                        <td className="px-4 py-3"><StockBadge estado={p.EstadoStock} /></td>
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
