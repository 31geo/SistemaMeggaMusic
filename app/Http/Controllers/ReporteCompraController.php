<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReporteCompraController extends Controller
{
    /* ── GET /api/admin/reportes/compras ────────────────────────────── */
    public function index(Request $request)
    {
        [$inicio, $fin] = $this->rango($request);
        $estado = $request->get('estado', '');
        $search = trim($request->get('search', ''));

        $base = DB::table('compras as co')
            ->whereNull('co.DeletedAt')
            ->whereBetween(DB::raw('DATE(co.Fecha)'), [$inicio, $fin]);

        if ($estado !== '') {
            $base->where('co.EstadoSunat', $estado);
        }
        if ($search !== '') {
            $base->where(function ($q) use ($search) {
                $q->where('co.Serie', 'like', "%{$search}%")
                  ->orWhere('co.Numero', 'like', "%{$search}%")
                  ->orWhereExists(function ($sub) use ($search) {
                      $sub->select(DB::raw(1))
                          ->from('proveedores as pv')
                          ->whereColumn('pv.ProveedorId', 'co.ProveedorId')
                          ->where('pv.RazonSocial', 'like', "%{$search}%");
                  });
            });
        }

        $resumen = (clone $base)->selectRaw('
                COUNT(*) as numeroCompras,
                COALESCE(SUM(co.MontoTotal),0) as montoTotal,
                COALESCE(SUM(co.Subtotal),0) as subtotal,
                COALESCE(SUM(co.Igv),0) as igv
            ')->first();

        $porDia = (clone $base)
            ->selectRaw('DATE(co.Fecha) as fecha, COUNT(*) as cantidad, SUM(co.MontoTotal) as total')
            ->groupBy(DB::raw('DATE(co.Fecha)'))
            ->orderBy('fecha')
            ->get();

        $porProveedor = (clone $base)
            ->leftJoin('proveedores as pv', 'pv.ProveedorId', '=', 'co.ProveedorId')
            ->selectRaw("COALESCE(pv.RazonSocial,'Sin especificar') as proveedor, COUNT(*) as cantidad, SUM(co.MontoTotal) as total")
            ->groupBy('pv.ProveedorId', 'pv.RazonSocial')
            ->orderByDesc('total')
            ->limit(10)
            ->get();

        $topProductos = (clone $base)
            ->join('detallecompras as d', 'd.CompraId', '=', 'co.CompraId')
            ->join('productos as pr', 'pr.ProductoId', '=', 'd.ProductoId')
            ->selectRaw('pr.Nombre as producto, SUM(d.Cantidad) as cantidad, SUM(d.Subtotal) as total')
            ->groupBy('pr.ProductoId', 'pr.Nombre')
            ->orderByDesc('cantidad')
            ->limit(10)
            ->get();

        $page    = max(1, (int) $request->get('page', 1));
        $perPage = 15;
        $total   = (clone $base)->count();
        $listado = (clone $base)
            ->leftJoin('proveedores as pv', 'pv.ProveedorId', '=', 'co.ProveedorId')
            ->select(
                'co.CompraId', 'co.Fecha', 'co.Serie', 'co.Numero', 'co.MontoTotal',
                'co.Subtotal', 'co.Igv', 'co.EstadoSunat',
                DB::raw("COALESCE(pv.RazonSocial,'—') as Proveedor")
            )
            ->orderByDesc('co.Fecha')
            ->offset(($page - 1) * $perPage)
            ->limit($perPage)
            ->get();

        return response()->json([
            'periodo' => ['inicio' => $inicio, 'fin' => $fin],
            'resumen' => [
                'numeroCompras' => (int) $resumen->numeroCompras,
                'montoTotal'    => (float) $resumen->montoTotal,
                'subtotal'      => (float) $resumen->subtotal,
                'igv'           => (float) $resumen->igv,
            ],
            'porDia'        => $porDia,
            'porProveedor'  => $porProveedor,
            'topProductos'  => $topProductos,
            'compras'       => $listado,
            'total'         => $total,
            'current_page'  => $page,
            'last_page'     => max(1, (int) ceil($total / $perPage)),
        ]);
    }

    /* ── GET /api/admin/reportes/compras/export ─────────────────────── */
    public function exportCsv(Request $request)
    {
        [$inicio, $fin] = $this->rango($request);
        $estado = $request->get('estado', '');

        $query = DB::table('compras as co')
            ->whereNull('co.DeletedAt')
            ->whereBetween(DB::raw('DATE(co.Fecha)'), [$inicio, $fin])
            ->leftJoin('proveedores as pv', 'pv.ProveedorId', '=', 'co.ProveedorId')
            ->select(
                'co.CompraId', 'co.Fecha', 'co.Serie', 'co.Numero', 'co.Subtotal', 'co.Igv',
                'co.MontoTotal', 'co.EstadoSunat',
                DB::raw("COALESCE(pv.RazonSocial,'—') as Proveedor")
            )
            ->orderBy('co.Fecha');

        if ($estado !== '') {
            $query->where('co.EstadoSunat', $estado);
        }

        $filename = "reporte-compras-{$inicio}_a_{$fin}.csv";

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['ID', 'Fecha', 'Proveedor', 'Serie', 'Numero', 'Subtotal', 'IGV', 'Total', 'Estado SUNAT']);
            $query->chunk(500, function ($rows) use ($out) {
                foreach ($rows as $r) {
                    fputcsv($out, [
                        $r->CompraId, $r->Fecha, $r->Proveedor, $r->Serie, $r->Numero,
                        $r->Subtotal, $r->Igv, $r->MontoTotal, $r->EstadoSunat,
                    ]);
                }
            });
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv']);
    }

    private function rango(Request $request): array
    {
        $inicio = $request->get('fecha_inicio') ?: now()->startOfMonth()->toDateString();
        $fin    = $request->get('fecha_fin') ?: now()->toDateString();
        return [$inicio, $fin];
    }
}
