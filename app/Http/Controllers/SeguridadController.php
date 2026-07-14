<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SeguridadController extends Controller
{
    /* ── GET /api/admin/seguridad/auditoria ─────────────────────────── */
    public function auditoria(Request $request)
    {
        $usuarioId = $request->get('usuario_id', '');
        $accion    = trim($request->get('accion', ''));
        $search    = trim($request->get('search', ''));
        $inicio    = $request->get('fecha_inicio') ?: now()->subDays(30)->toDateString();
        $fin       = $request->get('fecha_fin') ?: now()->toDateString();

        $base = DB::table('auditoria as a')
            ->leftJoin('usuarios as u', 'u.Id', '=', 'a.UsuarioId')
            ->leftJoin('personas as p', 'p.Id', '=', 'u.PersonaId')
            ->whereBetween(DB::raw('DATE(a.Fecha)'), [$inicio, $fin]);

        if ($usuarioId !== '') {
            $base->where('a.UsuarioId', $usuarioId);
        }
        if ($accion !== '') {
            $base->where('a.Accion', 'like', "%{$accion}%");
        }
        if ($search !== '') {
            $base->where(function ($q) use ($search) {
                $q->where('a.Accion', 'like', "%{$search}%")
                  ->orWhere('a.Detalle', 'like', "%{$search}%")
                  ->orWhere('u.NombreUsuario', 'like', "%{$search}%")
                  ->orWhere('p.Nombre', 'like', "%{$search}%")
                  ->orWhere('p.Apellido', 'like', "%{$search}%");
            });
        }

        $total = (clone $base)->count();

        $porAccion = (clone $base)
            ->select('a.Accion', DB::raw('COUNT(*) as cantidad'))
            ->groupBy('a.Accion')
            ->orderByDesc('cantidad')
            ->limit(8)
            ->get();

        $page    = max(1, (int) $request->get('page', 1));
        $perPage = 25;
        $listado = (clone $base)
            ->select(
                'a.AuditoriaId', 'a.UsuarioId', 'a.Accion', 'a.Detalle', 'a.Fecha', 'a.IpAddress', 'a.UserAgent',
                'u.NombreUsuario',
                DB::raw("NULLIF(TRIM(CONCAT(COALESCE(p.Nombre,''),' ',COALESCE(p.Apellido,''))),'') as NombreCompleto")
            )
            ->orderByDesc('a.Fecha')
            ->offset(($page - 1) * $perPage)
            ->limit($perPage)
            ->get();

        $usuarios = DB::table('usuarios as u')
            ->leftJoin('personas as p', 'p.Id', '=', 'u.PersonaId')
            ->whereNull('u.DeletedAt')
            ->select('u.Id', 'u.NombreUsuario', DB::raw("TRIM(CONCAT(COALESCE(p.Nombre,''),' ',COALESCE(p.Apellido,''))) as NombreCompleto"))
            ->orderBy('u.NombreUsuario')
            ->get();

        return response()->json([
            'periodo'      => ['inicio' => $inicio, 'fin' => $fin],
            'porAccion'    => $porAccion,
            'usuarios'     => $usuarios,
            'registros'    => $listado,
            'total'        => $total,
            'current_page' => $page,
            'last_page'    => max(1, (int) ceil($total / $perPage)),
        ]);
    }

    /* ── GET /api/admin/seguridad/actividad ─────────────────────────── */
    public function actividadUsuarios(Request $request)
    {
        $search = trim($request->get('search', ''));

        $base = DB::table('usuarios as u')
            ->whereNull('u.DeletedAt')
            ->leftJoin('personas as p', 'p.Id', '=', 'u.PersonaId')
            ->leftJoin('usuariorol as ur', 'ur.UsuarioId', '=', 'u.Id')
            ->leftJoin('roles as r', 'r.RolId', '=', 'ur.RolId')
            ->leftJoin('sesiones_activas as s', 's.UsuarioId', '=', 'u.Id');

        if ($search !== '') {
            $base->where(function ($q) use ($search) {
                $q->where('u.NombreUsuario', 'like', "%{$search}%")
                  ->orWhere('p.Nombre', 'like', "%{$search}%")
                  ->orWhere('p.Apellido', 'like', "%{$search}%");
            });
        }

        $base->select(
                'u.Id', 'u.NombreUsuario', 'u.Estado', 'u.ultimo_login',
                'u.intentos_fallidos', 'u.bloqueo_until',
                DB::raw("TRIM(CONCAT(COALESCE(p.Nombre,''),' ',COALESCE(p.Apellido,''))) as NombreCompleto"),
                DB::raw('GROUP_CONCAT(DISTINCT r.Nombre SEPARATOR ", ") as Roles'),
                DB::raw('MAX(s.UltimaActividad) as SesionDesde'),
                DB::raw('COUNT(DISTINCT s.SesionId) as SesionesActivas')
            )
            ->groupBy('u.Id', 'u.NombreUsuario', 'u.Estado', 'u.ultimo_login', 'u.intentos_fallidos', 'u.bloqueo_until', 'p.Nombre', 'p.Apellido');

        $usuarios = $base->orderByDesc('u.ultimo_login')->get()->map(function ($u) {
            $u->EnLinea = $u->SesionesActivas > 0;
            return $u;
        });

        return response()->json([
            'usuarios' => $usuarios,
            'resumen'  => [
                'total'          => $usuarios->count(),
                'enLinea'        => $usuarios->where('EnLinea', true)->count(),
                'bloqueados'     => $usuarios->filter(fn ($u) => $u->bloqueo_until && strtotime($u->bloqueo_until) > time())->count(),
                'nuncaIngresado' => $usuarios->whereNull('ultimo_login')->count(),
            ],
        ]);
    }
}
