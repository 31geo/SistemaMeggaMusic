<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Registra en la tabla `auditoria` cada mutación exitosa hecha desde el
 * panel admin (POST/PUT/PATCH/DELETE bajo /api/admin/*). La acción y el
 * recurso se derivan de la ruta para no requerir instrumentación manual
 * en cada controlador.
 */
class AuditLog
{
    private const RECURSOS = [
        'usuarios' => 'Usuario', 'clientes' => 'Cliente', 'trabajadores' => 'Trabajador',
        'proveedores' => 'Proveedor', 'categorias' => 'Categoría', 'productos' => 'Producto',
        'ventas' => 'Venta', 'compras' => 'Compra', 'cotizaciones' => 'Cotización',
        'pedidos' => 'Pedido Web', 'cajas' => 'Caja', 'asistencias' => 'Asistencia',
        'calendario' => 'Evento de Calendario', 'comprobantes' => 'Comprobante',
        'notas' => 'Nota de Crédito/Débito', 'pagos-trabajadores' => 'Pago a Trabajador',
        'contactos' => 'Contacto', 'preguntas' => 'Pregunta', 'calificaciones' => 'Calificación',
    ];

    private const ACCIONES_ESPECIALES = [
        'estado' => 'Cambiar estado de', 'anular' => 'Anular', 'aprobar' => 'Aprobar',
        'restore' => 'Restaurar', 'marcar-pagado' => 'Marcar como pagado',
        'entrada' => 'Marcar entrada de', 'salida' => 'Marcar salida de', 'responder' => 'Responder',
        'tachar' => 'Marcar/desmarcar', 'leido' => 'Marcar leído', 'respondido' => 'Marcar respondido',
        'cerrar' => 'Cerrar', 'abrir' => 'Abrir', 'enviar-sunat' => 'Enviar a SUNAT',
        'nota-credito' => 'Emitir nota de crédito para', 'nota-debito' => 'Emitir nota de débito para',
    ];

    private const CAMPOS_SENSIBLES = ['password', 'Password', 'contraseña', 'clave', 'jwt', 'token'];

    public function handle(Request $request, Closure $next)
    {
        $response = $next($request);
        $this->registrar($request, $response);
        return $response;
    }

    private function registrar(Request $request, $response): void
    {
        if (!in_array($request->method(), ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
            return;
        }
        if (!str_starts_with($request->path(), 'api/admin/')) {
            return;
        }
        if (!session('user_id')) {
            return;
        }
        if ($response->getStatusCode() >= 400) {
            return;
        }

        $segmentos = explode('/', trim(substr($request->path(), strlen('api/admin/')), '/'));
        $recurso   = $segmentos[0] ?? '';
        $ultimo    = end($segmentos);

        $nombreRecurso   = self::RECURSOS[$recurso] ?? ucfirst(str_replace('-', ' ', $recurso));
        $accionEspecial  = self::ACCIONES_ESPECIALES[$ultimo] ?? null;

        $verbo = match ($request->method()) {
            'POST'   => 'Crear',
            'PUT', 'PATCH' => 'Actualizar',
            'DELETE' => 'Eliminar',
            default  => $request->method(),
        };

        $accion = $accionEspecial
            ? "{$accionEspecial} {$nombreRecurso}"
            : "{$verbo} {$nombreRecurso}";

        $payload = $request->except(self::CAMPOS_SENSIBLES);
        $detalle = !empty($payload) ? json_encode($payload, JSON_UNESCAPED_UNICODE) : null;
        if ($detalle && strlen($detalle) > 500) {
            $detalle = substr($detalle, 0, 500) . '…';
        }

        DB::table('auditoria')->insert([
            'UsuarioId'  => session('user_id'),
            'Accion'     => $accion,
            'Detalle'    => $detalle,
            'Fecha'      => now(),
            'IpAddress'  => $request->ip(),
            'UserAgent'  => substr((string) $request->userAgent(), 0, 255),
            'CreatedAt'  => now(),
        ]);
    }
}
