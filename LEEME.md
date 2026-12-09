# SIMCRA · Cuidado del Agua (CBTis 166)

## Cómo usarlo
1. Copia aquí tu carpeta `img` original (logos).
2. Instala Node 18 o superior y ejecuta `node server.js`.
3. Abre http://localhost:3000

Tus cuentas y datos actuales siguen en `simcra.json`.

## Claves del plantel para crear cuentas (cámbialas con variables de entorno)
| Rol | Clave | Variable |
|---|---|---|
| Administrador | 4321 | CLAVE_ADMIN |
| Directivo | 5432 | CLAVE_DIRECTIVO |
| Mantenimiento | 6543 | CLAVE_MANTTO |
| Docente | 7654 | CLAVE_DOCENTE |

## Qué se agregó
- Roles Mantenimiento (registra niveles, consumo, fugas y mantenimiento) y Docente (consulta y reporta).
- Historial de niveles de cisternas (fecha, nivel y usuario).
- Consumo con cisterna y observaciones; acepta lectura final mayor o menor que la inicial.
- Alerta de consumo anormal (el último día supera 30% al promedio de los 7 días previos).
- Fugas con tipo, hora y fecha de atención, y tiempo de atención en días.
- Mantenimiento ligado a una fuga, con responsable y observaciones.
- Pestaña Reportes: reporte mensual, comparación de periodos, CSV, impresión/PDF, línea base, antes/después, metas de reducción y zonas con más fugas.
- Pestaña Ahorro: recomendaciones e indicador ambiental (litros ahorrados vs línea base).
- Pestaña Bitácora (Administrador): fecha, usuario y acción, más descarga de respaldo.
- Respaldo automático diario en `backups/` (se conservan 14).
- Dashboard con consumo por día real, meta del mes y título de cisternas dinámico.

## Pendiente (a propósito)
Pipas, costo de abastecimiento y días de suministro del ayuntamiento.
