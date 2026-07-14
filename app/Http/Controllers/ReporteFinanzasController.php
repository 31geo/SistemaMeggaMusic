<?php

namespace App\Http\Controllers;

use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReporteFinanzasController extends Controller
{
    /* ── GET /api/admin/reportes/finanzas ───────────────────────────── */
    public function index(Request $request)
    {
        $inicio = $request->get('fecha_inicio') ?: now()->startOfMonth()->toDateString();
        $fin    = $request->get('fecha_fin') ?: now()->toDateString();

        $ventas = DB::table('ventas')
            ->whereNull('DeletedAt')
            ->where('EstadoSunat', '!=', 'ANULADO')
            ->whereBetween(DB::raw('DATE(Fecha)'), [$inicio, $fin])
            ->selectRaw('
                COUNT(*) as numeroVentas,
                COALESCE(SUM(MontoTotal),0) as totalVentas,
                COALESCE(SUM(Igv),0) as totalIgv,
                COALESCE(SUM(Subtotal),0) as totalSinIgv
            ')->first();

        $compras = DB::table('compras')
            ->whereNull('DeletedAt')
            ->where('EstadoSunat', '!=', 'ANULADO')
            ->whereBetween(DB::raw('DATE(Fecha)'), [$inicio, $fin])
            ->selectRaw('
                COUNT(*) as numeroCompras,
                COALESCE(SUM(MontoTotal),0) as totalCompras,
                COALESCE(SUM(Igv),0) as totalIgvCompras
            ')->first();

        // Cálculo de pagos a trabajadores por rango de mes/año (la tabla guarda Mes en texto + Anio numérico).
        $mesesEnRango = [];
        $cursor = Carbon::parse($inicio)->startOfMonth();
        $finMes = Carbon::parse($fin)->startOfMonth();
        $nombresMes = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
        while ($cursor->lte($finMes)) {
            $mesesEnRango[] = ['mes' => $nombresMes[$cursor->month - 1], 'anio' => $cursor->year];
            $cursor->addMonth();
        }
        $totalPagosTrabajadores = 0.0;
        if (!empty($mesesEnRango)) {
            $totalPagosTrabajadores = (float) DB::table('pago_trabajadores')
                ->where('Estado', 'Pagado')
                ->where(function ($q) use ($mesesEnRango) {
                    foreach ($mesesEnRango as $m) {
                        $q->orWhere(function ($w) use ($m) {
                            $w->where('Mes', $m['mes'])->where('Anio', $m['anio']);
                        });
                    }
                })
                ->sum('TotalPagado');
        }

        $totalVentas  = (float) $ventas->totalVentas;
        $totalCompras = (float) $compras->totalCompras;
        $egresos      = $totalCompras + $totalPagosTrabajadores;
        $utilidadBruta = $totalVentas - $totalCompras;
        $utilidadNeta  = $totalVentas - $egresos;

        // Tendencia de los últimos 6 meses (incluyendo el actual) para graficar.
        $tendencia = [];
        for ($i = 5; $i >= 0; $i--) {
            $mes = now()->subMonths($i);
            $v = (float) DB::table('ventas')
                ->whereNull('DeletedAt')
                ->where('EstadoSunat', '!=', 'ANULADO')
                ->whereYear('Fecha', $mes->year)->whereMonth('Fecha', $mes->month)
                ->sum('MontoTotal');
            $c = (float) DB::table('compras')
                ->whereNull('DeletedAt')
                ->where('EstadoSunat', '!=', 'ANULADO')
                ->whereYear('Fecha', $mes->year)->whereMonth('Fecha', $mes->month)
                ->sum('MontoTotal');
            $tendencia[] = [
                'mes'      => $nombresMes[$mes->month - 1],
                'anio'     => $mes->year,
                'ventas'   => $v,
                'compras'  => $c,
                'utilidad' => $v - $c,
            ];
        }

        return response()->json([
            'periodo' => ['inicio' => $inicio, 'fin' => $fin],
            'resumen' => [
                'totalVentas'          => $totalVentas,
                'totalIgv'             => (float) $ventas->totalIgv,
                'totalSinIgv'          => (float) $ventas->totalSinIgv,
                'numeroVentas'         => (int) $ventas->numeroVentas,
                'totalCompras'         => $totalCompras,
                'totalIgvCompras'      => (float) $compras->totalIgvCompras,
                'numeroCompras'        => (int) $compras->numeroCompras,
                'pagosTrabajadores'    => $totalPagosTrabajadores,
                'egresos'              => $egresos,
                'utilidadBruta'        => $utilidadBruta,
                'utilidadNeta'         => $utilidadNeta,
                'margenNeto'           => $totalVentas > 0 ? ($utilidadNeta / $totalVentas) * 100 : 0,
            ],
            'tendencia' => $tendencia,
        ]);
    }
}
