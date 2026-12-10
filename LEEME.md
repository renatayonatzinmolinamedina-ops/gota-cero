# Gota Cero · CBTis cuida el agua (CBTis 166)

1. Copia tu `simcra.json` junto a `server.js` (ahí están tus cuentas). Si no, arranca vacío.
2. Deja la carpeta `img` junto a `index.html`.
3. Node 18+: `node server.js` y abre http://localhost:3000

## Entrada
Opciones: Alumno, Directivo, Administrador, Docente / Mantto. Toda cuenta nueva es Alumno; la administradora cambia el permiso en **Accesos**.

| Permiso | Puede |
|---|---|
| Alumno | Reportar fugas y ver su estado |
| Docente | Inicio y Gráficas (ver) + reportar fugas |
| Directivo | Inicio, Gráficas, Mantenimiento y Abasto (ver) + reportar fugas |
| Mantenimiento | Registrar niveles/consumo, Mantenimiento, Abasto, Gráficas, estado de fugas |
| Administrador | Todo + Accesos |

## Gráficas
Consumo diario = suma de los consumos guardados en Registrar → Consumo del día (lectura inicial − final). Barras = litros por día; línea punteada = promedio.
