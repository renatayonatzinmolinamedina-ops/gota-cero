# SIMCRA · Cuidado del Agua (CBTis 166)

## Cómo usarlo
1. **Copia aquí tu `simcra.json` actual** (junto a `server.js`). Ahí están tus alumnos y cuentas; esta carpeta no trae uno para no pisarte los datos. Si no lo copias, el sistema arranca vacío.
2. Deja la carpeta `img` junto a `index.html` (trae `logo.jpeg` y `cbtt.jpeg`).
3. Con Node 18 o superior ejecuta `node server.js` y abre http://localhost:3000

## Cuentas y permisos
- Toda cuenta que se cree es de **Alumno**.
- El Administrador entra a **Accesos**, busca a la persona y le cambia el permiso (Docente, Directivo, Mantenimiento o Administrador).
- Ya no existen las claves del plantel.

| Permiso | Qué puede hacer |
|---|---|
| Alumno | Reportar fugas y ver su estado |
| Docente | Inicio y Gráficas (solo ver) + reportar fugas |
| Directivo | Inicio, Gráficas y Mantenimiento (solo ver) + reportar fugas |
| Mantenimiento | Inicio, Registrar, Gráficas, Mantenimiento + cambiar estado de fugas |
| Administrador | Todo lo anterior + Accesos |

## Cisternas
- En **Registrar**, las cisternas están a un lado y cambian al instante con cada clic.
- Carita feliz (70% o más), dudosa (21% a 69%), cansada y en rojo (20% o menos).
- Al llegar al 100% avisa que está llena y no deja registrar más litros.

## Pendiente (según el PDF)
Pipas, costo de abastecimiento y días de suministro del ayuntamiento.
