# SIMCRA con MySQL (phpMyAdmin) y Render

## 1. Crear la base MySQL
Render **no ofrece MySQL**, así que necesitas una base MySQL en otro servicio. Requisito clave: que permita **conexiones remotas** (desde Render).
Ojo: los hostings gratis tipo InfinityFree **no** permiten conexión externa, no te servirán.
Opciones: un proveedor de MySQL en la nube con plan gratuito (verifica sus límites actuales) o un hosting de pago barato con "MySQL remoto" y phpMyAdmin.
Anota: **host, puerto, usuario, contraseña y nombre de la base**.

## 2. Ver y editar con phpMyAdmin
- Si tu proveedor incluye phpMyAdmin, úsalo directamente.
- Si no, instala XAMPP en tu PC, y en `phpMyAdmin/config.inc.php` agrega tu servidor remoto
  (`$cfg['Servers'][2]['host']`, `['port']`, `['auth_type']='cookie'`, `['ssl']=true`).
No necesitas crear tablas: SIMCRA las crea solas al arrancar (`simcra_usuarios`, `simcra_fugas`, `simcra_consumos`, etc.).
Cada fila guarda un registro en la columna `datos` (JSON). Mejor no editar a mano esa columna.

## 3. Subir a GitHub
Crea un repositorio **privado** y sube esta carpeta (incluye tu carpeta `img`).
`simcra.json` trae tus cuentas y datos actuales: se importa **una sola vez** cuando la base está vacía.
Después de que Render arranque bien, puedes borrarlo del repositorio.

## 4. Crear el servicio en Render
**Opción rápida (Blueprint):** New > **Blueprint** > elige el repositorio. Render lee `render.yaml` y solo te pide `MYSQL_URL`:
pega la *Service URI* de Aiven tal cual (`mysql://avnadmin:...@...aivencloud.com:PUERTO/defaultdb?ssl-mode=REQUIRED`).
Las 4 claves `CLAVE_*` se generan solas; las ves en el servicio > **Environment**.
Las tablas llevan el prefijo `simcra_`, así que puedes usar el mismo servidor de Aiven que otros proyectos.

**Opción manual:** New > **Web Service** > Runtime Node, Build `npm install`, Start `npm start`, y agrega las variables de `.env.example`.
Si la contraseña tiene símbolos (@ # / :), en `MYSQL_URL` escríbelos codificados (por ejemplo `@` → `%40`).

## 5. Comprobar
En los logs de Render debe aparecer:
`Conectado a MySQL.` y `SIMCRA en http://localhost:...`
Si falla, el log dice el motivo y el servidor se detiene a propósito (así no se pierden datos).
Luego entra a la URL `https://tu-servicio.onrender.com`, inicia sesión y revisa en phpMyAdmin que las tablas tengan filas.

## Notas
- Plan gratis de Render: el servicio "duerme" tras un rato sin visitas y tarda ~1 minuto en despertar. Tus datos no se pierden, están en MySQL.
- Los cambios se guardan unos 250 ms después de cada acción; al apagarse Render se guardan los pendientes.
- Para usar local sin MySQL: no definas `MYSQL_URL` y seguirá usando `simcra.json`.
