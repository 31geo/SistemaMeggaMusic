<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReporteInventarioController extends Controller
{
    /* ── GET /api/admin/reportes/inventario ─────────────────────────── */
    public function index(Request $request)
    {
        $search    = trim($request->get('search', ''));
        $categoria = $request->get('categoria_id', '');
        $estadoStock = $request->get('estado_stock', '');

        $base = DB::table('productos as pr')
            ->whereNull('pr.DeletedAt')
            ->leftJoin('categorias as ca', 'ca.CategoriaId', '=', 'pr.CategoriaId')
            ->select(
                'pr.ProductoId', 'pr.Codigo', 'pr.Nombre', 'pr.Marca', 'pr.Precio',
                'pr.Stock', 'pr.StockMinimo', 'pr.Estado', 'pr.Unidad',
                'ca.Nombre as Categoria',
                DB::raw('(pr.Stock * pr.Precio) as ValorInventario'),
                DB::raw("CASE
                    WHEN pr.Stock <= 0 THEN 'Agotado'
                    WHEN pr.Stock <= pr.StockMinimo THEN 'Bajo'
                    ELSE 'Normal'
                END as EstadoStock")
            );

        if ($search !== '') {
            $base->where(function ($q) use ($search) {
                $q->where('pr.Nombre', 'like', "%{$search}%")
                  ->orWhere('pr.Codigo', 'like', "%{$search}%")
                  ->orWhere('pr.Marca', 'like', "%{$search}%");
            });
        }
        if ($categoria !== '') {
            $base->where('pr.CategoriaId', $categoria);
        }
        if ($estadoStock !== '') {
            $base->havingRaw('EstadoStock = ?', [$estadoStock]);
        }

        $resumen = DB::table('productos as pr')
            ->whereNull('pr.DeletedAt')
            ->selectRaw('
                COUNT(*) as totalProductos,
                COALESCE(SUM(pr.Stock * pr.Precio),0) as valorTotal,
                SUM(CASE WHEN pr.Stock <= 0 THEN 1 ELSE 0 END) as agotados,
                SUM(CASE WHEN pr.Stock > 0 AND pr.Stock <= pr.StockMinimo THEN 1 ELSE 0 END) as bajoStock,
                SUM(CASE WHEN pr.Stock > pr.StockMinimo THEN 1 ELSE 0 END) as normales
            ')->first();

        $porCategoria = DB::table('productos as pr')
            ->whereNull('pr.DeletedAt')
            ->leftJoin('categorias as ca', 'ca.CategoriaId', '=', 'pr.CategoriaId')
            ->selectRaw("COALESCE(ca.Nombre,'Sin categoría') as categoria, COUNT(*) as cantidad, SUM(pr.Stock * pr.Precio) as valor")
            ->groupBy('ca.CategoriaId', 'ca.Nombre')
            ->orderByDesc('valor')
            ->get();

        $page    = max(1, (int) $request->get('page', 1));
        $perPage = 15;
        $listado = (clone $base)
            ->orderBy('pr.Nombre')
            ->get();
        $total    = $listado->count();
        $paginado = $listado->slice(($page - 1) * $perPage, $perPage)->values();

        return response()->json([
            'resumen' => [
                'totalProductos' => (int) $resumen->totalProductos,
                'valorTotal'     => (float) $resumen->valorTotal,
                'agotados'       => (int) $resumen->agotados,
                'bajoStock'      => (int) $resumen->bajoStock,
                'normales'       => (int) $resumen->normales,
            ],
            'porCategoria' => $porCategoria,
            'productos'    => $paginado,
            'total'        => $total,
            'current_page' => $page,
            'last_page'    => max(1, (int) ceil($total / $perPage)),
        ]);
    }

    /* ── GET /api/admin/reportes/inventario/export ──────────────────── */
    public function exportCsv(Request $request)
    {
        $query = DB::table('productos as pr')
            ->whereNull('pr.DeletedAt')
            ->leftJoin('categorias as ca', 'ca.CategoriaId', '=', 'pr.CategoriaId')
            ->select(
                'pr.Codigo', 'pr.Nombre', 'pr.Marca', 'ca.Nombre as Categoria',
                'pr.Precio', 'pr.Stock', 'pr.StockMinimo', 'pr.Estado',
                DB::raw('(pr.Stock * pr.Precio) as ValorInventario')
            )
            ->orderBy('pr.Nombre');

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Código', 'Nombre', 'Marca', 'Categoría', 'Precio', 'Stock', 'Stock Mínimo', 'Estado', 'Valor Inventario']);
            $query->chunk(500, function ($rows) use ($out) {
                foreach ($rows as $r) {
                    fputcsv($out, [
                        $r->Codigo, $r->Nombre, $r->Marca, $r->Categoria,
                        $r->Precio, $r->Stock, $r->StockMinimo, $r->Estado, $r->ValorInventario,
                    ]);
                }
            });
            fclose($out);
        }, 'reporte-inventario.csv', ['Content-Type' => 'text/csv']);
    }
}
