<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReporteVentaController extends Controller
{
    /* ── GET /api/admin/reportes/ventas ─────────────────────────────── */
    public function index(Request $request)
    {
        [$inicio, $fin] = $this->rango($request);
        $estado = $request->get('estado', '');
        $search = trim($request->get('search', ''));

        $base = DB::table('ventas as v')
            ->whereNull('v.DeletedAt')
            ->whereBetween(DB::raw('DATE(v.Fecha)'), [$inicio, $fin]);

        if ($estado !== '') {
            $base->where('v.EstadoSunat', $estado);
        }
        if ($search !== '') {
            $base->where(function ($q) use ($search) {
                $q->where('v.Serie', 'like', "%{$search}%")
                  ->orWhere('v.Numero', 'like', "%{$search}%")
                  ->orWhereExists(function ($sub) use ($search) {
                      $sub->select(DB::raw(1))
                          ->from('clientes as c')
                          ->join('personas as p', 'p.Id', '=', 'c.PersonaId')
                          ->whereColumn('c.ClienteId', 'v.ClienteId')
                          ->where(function ($w) use ($search) {
                              $w->where('p.Nombre', 'like', "%{$search}%")
                                ->orWhere('p.Apellido', 'like', "%{$search}%");
                          });
                  });
            });
        }

        $resumen = (clone $base)->selectRaw('
                COUNT(*) as numeroVentas,
                COALESCE(SUM(v.MontoTotal),0) as montoTotal,
                COALESCE(SUM(v.Subtotal),0) as subtotal,
                COALESCE(SUM(v.Igv),0) as igv
            ')->first();

        $numeroVentas = (int) $resumen->numeroVentas;
        $montoTotal   = (float) $resumen->montoTotal;

        $porDia = (clone $base)
            ->selectRaw('DATE(v.Fecha) as fecha, COUNT(*) as cantidad, SUM(v.MontoTotal) as total')
            ->groupBy(DB::raw('DATE(v.Fecha)'))
            ->orderBy('fecha')
            ->get();

        $porMetodoPago = (clone $base)
            ->leftJoin('metodopago as m', 'm.MetodoPagoId', '=', 'v.MetodoPagoId')
            ->selectRaw("COALESCE(m.Nombre,'Sin especificar') as metodo, COUNT(*) as cantidad, SUM(v.MontoTotal) as total")
            ->groupBy('m.Nombre')
            ->orderByDesc('total')
            ->get();

        $topProductos = (clone $base)
            ->join('detalleventas as d', 'd.VentaId', '=', 'v.VentaId')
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
            ->leftJoin('clientes as c', 'c.ClienteId', '=', 'v.ClienteId')
            ->leftJoin('personas as p', 'p.Id', '=', 'c.PersonaId')
            ->leftJoin('metodopago as m', 'm.MetodoPagoId', '=', 'v.MetodoPagoId')
            ->select(
                'v.VentaId', 'v.Fecha', 'v.Serie', 'v.Numero', 'v.MontoTotal',
                'v.Subtotal', 'v.Igv', 'v.EstadoSunat', 'm.Nombre as MetodoPago',
                DB::raw("TRIM(CONCAT(COALESCE(p.Nombre,''),' ',COALESCE(p.Apellido,''))) as Cliente")
            )
            ->orderByDesc('v.Fecha')
            ->offset(($page - 1) * $perPage)
            ->limit($perPage)
            ->get();

        return response()->json([
            'periodo' => ['inicio' => $inicio, 'fin' => $fin],
            'resumen' => [
                'numeroVentas'   => $numeroVentas,
                'montoTotal'     => $montoTotal,
                'subtotal'       => (float) $resumen->subtotal,
                'igv'            => (float) $resumen->igv,
                'ticketPromedio' => $numeroVentas > 0 ? $montoTotal / $numeroVentas : 0,
            ],
            'porDia'        => $porDia,
            'porMetodoPago' => $porMetodoPago,
            'topProductos'  => $topProductos,
            'ventas'        => $listado,
            'total'         => $total,
            'current_page'  => $page,
            'last_page'     => max(1, (int) ceil($total / $perPage)),
        ]);
    }

    /* ── GET /api/admin/reportes/ventas/export ──────────────────────── */
    public function exportCsv(Request $request)
    {
        [$inicio, $fin] = $this->rango($request);
        $estado = $request->get('estado', '');

        $query = DB::table('ventas as v')
            ->whereNull('v.DeletedAt')
            ->whereBetween(DB::raw('DATE(v.Fecha)'), [$inicio, $fin])
            ->leftJoin('clientes as c', 'c.ClienteId', '=', 'v.ClienteId')
            ->leftJoin('personas as p', 'p.Id', '=', 'c.PersonaId')
            ->select(
                'v.VentaId', 'v.Fecha', 'v.Serie', 'v.Numero', 'v.Subtotal', 'v.Igv',
                'v.MontoTotal', 'v.EstadoSunat',
                DB::raw("TRIM(CONCAT(COALESCE(p.Nombre,''),' ',COALESCE(p.Apellido,''))) as Cliente")
            )
            ->orderBy('v.Fecha');

        if ($estado !== '') {
            $query->where('v.EstadoSunat', $estado);
        }

        $filename = "reporte-ventas-{$inicio}_a_{$fin}.csv";

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['ID', 'Fecha', 'Cliente', 'Serie', 'Numero', 'Subtotal', 'IGV', 'Total', 'Estado SUNAT']);
            $query->chunk(500, function ($rows) use ($out) {
                foreach ($rows as $r) {
                    fputcsv($out, [
                        $r->VentaId, $r->Fecha, $r->Cliente, $r->Serie, $r->Numero,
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
