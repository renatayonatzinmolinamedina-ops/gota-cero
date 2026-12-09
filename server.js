// SIMCRA · servidor sin dependencias (Node 18+).  Uso:  node server.js   →  http://localhost:3000
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const FILE = path.join(__dirname, 'simcra.json');
// Claves para crear cuentas del personal (cámbialas con variables de entorno)
const CLAVES = {
  Administrador: process.env.CLAVE_ADMIN || '4321',
  Directivo: process.env.CLAVE_DIRECTIVO || '5432',
  Mantenimiento: process.env.CLAVE_MANTTO || '6543',
  Docente: process.env.CLAVE_DOCENTE || '7654'
};
const ROLES = ['Alumno', 'Docente', 'Directivo', 'Administrador', 'Mantenimiento'];
const TODOS = ROLES, STAFF = ['Administrador', 'Directivo', 'Mantenimiento'];
const OPER = ['Administrador', 'Mantenimiento'], DIR = ['Administrador', 'Directivo'], VEN = ['Administrador', 'Directivo', 'Mantenimiento', 'Docente'];
// Qué pestañas puede ver cada rol
const TABS = {
  inicio: VEN, registrar: OPER, fugas: TODOS, publicaciones: TODOS, graficas: VEN,
  reportes: DIR, mantenimiento: STAFF, ahorro: TODOS, alumnos: DIR, bitacora: ['Administrador'], perfil: TODOS
};

const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const uid = () => crypto.randomBytes(5).toString('hex');
const hash = (p, s) => crypto.scryptSync(String(p), s, 32).toString('hex');

let db;
// ---- Almacenamiento ----
// Con MYSQL_URL (o MYSQL_HOST...) guarda en MySQL (administrable con phpMyAdmin). Sin ellas, usa simcra.json (uso local).
const MYSQL_URL = process.env.MYSQL_URL || process.env.DATABASE_URL || '';
const USA_MYSQL = !!(MYSQL_URL || process.env.MYSQL_HOST);
const COLECCIONES = ['cisternas', 'consumos', 'consumosGrupo', 'fugas', 'publicaciones', 'mantenimientos', 'usuarios', 'lecturas', 'metas', 'bitacora'];
const tabla = c => 'simcra_' + c.replace(/[A-Z]/g, m => '_' + m.toLowerCase());   // consumosGrupo → simcra_consumos_grupo
const claveFila = x => String((x && (x.folio || x.nombre || x.id || x.fecha || x.periodo)) || '').slice(0, 190);
const firmaDe = filas => filas.length + ':' + crypto.createHash('sha1').update(filas.join('\n')).digest('hex');
let pool = null, temporizador = null, cola = Promise.resolve(); const firmas = {};

const BK = path.join(__dirname, 'backups'); let ultimoResp = '';
function respaldo() { try { const d = hoy(); if (d === ultimoResp) return; fs.mkdirSync(BK, { recursive: true }); fs.copyFileSync(FILE, path.join(BK, 'simcra-' + d + '.json')); ultimoResp = d; fs.readdirSync(BK).sort().slice(0, -14).forEach(f => fs.unlinkSync(path.join(BK, f))); } catch (e) { console.error('Respaldo:', e.message); } }

function guardar() {
  if (!USA_MYSQL) { fs.writeFileSync(FILE, JSON.stringify(db)); respaldo(); return; }
  clearTimeout(temporizador); temporizador = setTimeout(vaciar, 250);   // agrupa varios cambios seguidos en una sola escritura
}
function vaciar() {
  clearTimeout(temporizador);
  cola = cola.then(volcar).catch(e => { console.error('Error al guardar en MySQL:', e.message); clearTimeout(temporizador); temporizador = setTimeout(vaciar, 5000); });
  return cola;
}
// Escribe en MySQL solo las colecciones que cambiaron (una tabla por colección, una fila por registro)
async function volcar() {
  for (const c of COLECCIONES) {
    const items = (db[c] || []).slice(), filas = items.map(x => JSON.stringify(x)), firma = firmaDe(filas);
    if (firma === firmas[c]) continue;
    const t = tabla(c), con = await pool.getConnection();
    try {
      await con.beginTransaction();
      await con.query('DELETE FROM ' + t);
      let lote = [], bytes = 0;
      const enviar = async () => { if (lote.length) { await con.query('INSERT INTO ' + t + ' (orden, clave, datos) VALUES ?', [lote]); lote = []; bytes = 0; } };
      for (let i = 0; i < filas.length; i++) {
        lote.push([i, claveFila(items[i]), filas[i]]); bytes += filas[i].length;
        if (lote.length >= 500 || bytes > 4e6) await enviar();
      }
      await enviar();
      await con.commit(); firmas[c] = firma;
    } catch (e) { try { await con.rollback(); } catch (_) {} throw e; }
    finally { con.release(); }
  }
}
async function conectar() {
  const mysql = require('mysql2/promise');
  let cfg;
  if (MYSQL_URL) { const u = new URL(MYSQL_URL); cfg = { host: u.hostname, port: Number(u.port) || 3306, user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), database: decodeURIComponent(u.pathname.slice(1)) }; }
  else cfg = { host: process.env.MYSQL_HOST, port: Number(process.env.MYSQL_PORT) || 3306, user: process.env.MYSQL_USER, password: process.env.MYSQL_PASSWORD, database: process.env.MYSQL_DATABASE };
  const local = ['localhost', '127.0.0.1'].includes(cfg.host);
  const conSsl = process.env.MYSQL_SSL ? process.env.MYSQL_SSL !== 'false' : !local;
  const ssl = !conSsl ? undefined : (process.env.MYSQL_SSL_CA ? { ca: process.env.MYSQL_SSL_CA } : { rejectUnauthorized: false });
  pool = mysql.createPool({ ...cfg, ssl, charset: 'utf8mb4', waitForConnections: true, connectionLimit: 4, connectTimeout: 15000 });
  for (const c of COLECCIONES) await pool.query('CREATE TABLE IF NOT EXISTS ' + tabla(c) + ' (orden INT NOT NULL PRIMARY KEY, clave VARCHAR(191) NOT NULL DEFAULT \'\', datos LONGTEXT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
}
const dbInicial = () => ({
  cisternas: [
    { id: 1, nombre: 'Cisterna 1', cap: 50000, actual: 35000 },
    { id: 2, nombre: 'Cisterna 2', cap: 6500, actual: 4500 },
    { id: 3, nombre: 'Cisterna 3', cap: 4500, actual: 3000 }
  ],
  consumos: [], consumosGrupo: [], fugas: [], publicaciones: [], mantenimientos: [], usuarios: [], lecturas: [], metas: [], bitacora: []
});
async function cargarDb() {
  if (USA_MYSQL) {
    await conectar();
    const d = {}; let hay = false;
    for (const c of COLECCIONES) {
      const [rows] = await pool.query('SELECT datos FROM ' + tabla(c) + ' ORDER BY orden');
      d[c] = rows.map(r => JSON.parse(r.datos)); if (rows.length) hay = true;
    }
    if (hay) { db = d; COLECCIONES.forEach(c => { firmas[c] = firmaDe(db[c].map(x => JSON.stringify(x))); }); }
    else {   // base vacía: importa simcra.json la primera vez
      let ini = null; try { ini = JSON.parse(fs.readFileSync(FILE, 'utf8')); console.log('Base vacía: importando simcra.json a MySQL...'); } catch (e) {}
      db = ini || dbInicial();
    }
    COLECCIONES.forEach(c => { if (!Array.isArray(db[c])) db[c] = []; });
    return;
  }
  try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { db = null; }
  if (!db) { db = dbInicial(); guardar(); }
}

// Bitácora de operaciones importantes (fecha, usuario y acción)
const bit = (u, accion) => { db.bitacora.push({ fecha: new Date().toISOString(), usuario: u.nombre, rol: u.rol, accion }); if (db.bitacora.length > 2000) db.bitacora.shift(); };
// Línea base: consumo promedio diario de los primeros 30 días con registro
function lineaBase() {
  const dias = {}; db.consumos.forEach(c => dias[c.fecha] = (dias[c.fecha] || 0) + c.litros);
  const f = Object.keys(dias).sort().slice(0, 30); if (!f.length) return null;
  return { desde: f[0], dias: f.length, prom: Math.round(f.reduce((s, x) => s + dias[x], 0) / f.length) };
}


async function iniciar() {
  await cargarDb();
  ['lecturas', 'metas', 'bitacora', 'mantenimientos', 'consumosGrupo'].forEach(k => { if (!db[k]) db[k] = []; });

  // Cuentas iniciales (solo si no existen). Cambia la contraseña desde Perfil > Modificar perfil.
  [['Renata', 'Administrador', 'admin4321', 'Administrador'], ['Valeria', 'Directivo', 'directivo5432', 'Directivo']].forEach(([nombre, rol, pass, viejo]) => {
    const v = db.usuarios.find(u => u.nombre === viejo && u.rol === rol);   // renombra la cuenta inicial anterior
    if (v && !db.usuarios.some(u => u.nombre.toLowerCase() === nombre.toLowerCase())) { v.nombre = nombre; guardar(); return; }
    if (db.usuarios.some(u => u.nombre.toLowerCase() === nombre.toLowerCase())) return;
    const salt = crypto.randomBytes(8).toString('hex');
    db.usuarios.push({ nombre, rol, salt, hash: hash(pass, salt), grado: null, grupo: null, correo: '', pronombre: '', foto: null });
    guardar();
  });
  if (USA_MYSQL) { await vaciar(); console.log('Conectado a MySQL.'); }
}

const publico = u => ({ nombre: u.nombre, rol: u.rol, foto: u.foto || null, grado: u.grado || null, grupo: u.grupo || null, pronombre: u.pronombre || '', correo: u.correo || '' });
const err = (res, code, msg) => send(res, code, { error: msg });
function send(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, X-Token', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS' });
  res.end(JSON.stringify(obj));
}
const body = req => new Promise(ok => {
  let d = ''; req.on('data', c => { d += c; if (d.length > 12e6) req.destroy(); });
  req.on('end', () => { try { ok(JSON.parse(d || '{}')); } catch (e) { ok({}); } });
});
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

function crearToken(u) { u.token = crypto.randomBytes(24).toString('hex'); }

async function api(req, res, partes, q) {
  const m = req.method, b = ['POST', 'PATCH', 'DELETE'].includes(m) ? await body(req) : {};
  const [r, id, sub] = partes;
  const yo = db.usuarios.find(u => u.token && u.token === req.headers['x-token']);
  const necesita = (...roles) => { if (!yo) { err(res, 401, 'Inicia sesión de nuevo.'); return false; } if (roles.length && !roles.includes(yo.rol)) { err(res, 403, 'No tienes permiso para esto.'); return false; } return true; };

  // ---- Cuenta ----
  if (r === 'registro' && m === 'POST') {
    const nombre = String(b.nombre || '').trim(), pass = String(b.pass || ''), rol = b.rol;
    if (nombre.length < 3) return err(res, 400, 'Escribe tu nombre completo (mínimo 3 letras).');
    if (pass.length < 4) return err(res, 400, 'La contraseña debe tener al menos 4 caracteres.');
    if (!ROLES.includes(rol)) return err(res, 400, 'Elige un rol válido.');
    if (db.usuarios.some(u => u.nombre.toLowerCase() === nombre.toLowerCase())) return err(res, 400, 'Ese nombre ya está registrado. Inicia sesión.');
    if (rol !== 'Alumno' && b.clave !== CLAVES[rol]) return err(res, 403, 'La clave del plantel para ' + rol + ' es incorrecta.');
    let grado = null, grupo = null;
    if (rol === 'Alumno') {
      grado = Number(b.grado); grupo = String(b.grupo || '').toUpperCase();
      if (!(grado >= 1 && grado <= 6) || !['A', 'B'].includes(grupo)) return err(res, 400, 'Elige tu grado (1 a 6) y grupo (A o B).');
    }
    const salt = crypto.randomBytes(8).toString('hex');
    const u = { nombre, rol, salt, hash: hash(pass, salt), grado, grupo, correo: String(b.correo || '').trim(), pronombre: String(b.pronombre || '').slice(0, 30), foto: b.foto || null };
    crearToken(u); db.usuarios.push(u); bit(u, 'Cuenta creada'); guardar();
    return send(res, 200, { ...publico(u), token: u.token });
  }
  if (r === 'login' && m === 'POST') {
    const u = db.usuarios.find(x => x.nombre.toLowerCase() === String(b.nombre || '').trim().toLowerCase());
    if (!u) return err(res, 401, 'No existe una cuenta con ese nombre. Toca "Crear cuenta nueva" para registrarte primero.');
    if (hash(b.pass || '', u.salt) !== u.hash) return err(res, 401, 'Contraseña incorrecta.');
    if (b.rol && b.rol !== u.rol) return err(res, 403, 'Esa cuenta no es de tipo ' + b.rol + '. Elige tu rol correcto.');
    crearToken(u); guardar();
    return send(res, 200, { ...publico(u), token: u.token });
  }
  if (r === 'yo' && m === 'GET') { if (!necesita()) return; return send(res, 200, publico(yo)); }
  if (r === 'logout' && m === 'POST') { if (yo) { delete yo.token; guardar(); } return send(res, 200, { ok: true }); }
  if (r === 'perfil' && m === 'PATCH') {
    if (!necesita()) return;
    const nuevo = String(b.nombre || '').trim();
    if (nuevo && nuevo.toLowerCase() !== yo.nombre.toLowerCase()) {
      if (nuevo.length < 3) return err(res, 400, 'El nombre es muy corto.');
      if (db.usuarios.some(u => u.nombre.toLowerCase() === nuevo.toLowerCase())) return err(res, 400, 'Ese nombre ya está en uso.');
      const viejo = yo.nombre; yo.nombre = nuevo;
      db.fugas.forEach(f => { if (f.autor === viejo) f.autor = nuevo; });
      db.publicaciones.forEach(p => { if (p.autor === viejo) p.autor = nuevo; });
    }
    if (b.foto) yo.foto = b.foto;
    if (b.quitarFoto) yo.foto = null;
    if (typeof b.pronombre === 'string') yo.pronombre = b.pronombre.slice(0, 30);
    if (typeof b.correo === 'string') yo.correo = b.correo.trim();
    if (yo.rol === 'Alumno') {
      if (b.grado) { const g = Number(b.grado); if (g >= 1 && g <= 6) yo.grado = g; }
      if (b.grupo && ['A', 'B'].includes(String(b.grupo).toUpperCase())) yo.grupo = String(b.grupo).toUpperCase();
    }
    if (b.pass) { if (String(b.pass).length < 4) return err(res, 400, 'La contraseña debe tener al menos 4 caracteres.'); yo.salt = crypto.randomBytes(8).toString('hex'); yo.hash = hash(b.pass, yo.salt); }
    guardar(); return send(res, 200, { ...publico(yo), token: yo.token });
  }

  // ---- Datos (según rol) ----
  if (r === 'db' && m === 'GET') {
    if (!necesita()) return;
    const out = { fugas: db.fugas, publicaciones: db.publicaciones, usuarios: db.usuarios.map(u => ({ nombre: u.nombre, foto: u.foto, rol: u.rol })) };
    const ve = t => TABS[t].includes(yo.rol);
    if (ve('inicio') || ve('reportes')) { out.cisternas = db.cisternas; out.consumos = db.consumos; out.metas = db.metas; out.base = lineaBase(); }
    if (ve('graficas') || ve('registrar') || ve('reportes')) out.consumosGrupo = db.consumosGrupo;
    if (ve('mantenimiento') || ve('reportes')) out.mantenimientos = db.mantenimientos;
    if (ve('registrar')) out.lecturas = db.lecturas.slice(-30).reverse();
    if (ve('bitacora')) out.bitacora = db.bitacora.slice(-100).reverse();
    return send(res, 200, out);
  }
  if (r === 'alumnos' && m === 'GET') { if (!necesita(...TABS.alumnos)) return; return send(res, 200, db.usuarios.filter(u => u.rol === 'Alumno').map(publico)); }

  if (r === 'cisternas' && m === 'PATCH') {
    if (!necesita(...OPER)) return;
    const c = db.cisternas.find(x => x.id == id); if (!c) return err(res, 404, 'No encontrada.');
    const n = Number(b.actual); if (!(n >= 0 && n <= c.cap)) return err(res, 400, 'Nivel fuera de rango.');
    c.actual = n; db.lecturas.push({ id: uid(), cisterna: c.id, nombre: c.nombre, fecha: hoy(), nivel: n, usuario: yo.nombre }); bit(yo, 'Nivel de ' + c.nombre + ': ' + n + ' L'); guardar(); return send(res, 200, c);
  }
  if (r === 'consumos' && m === 'POST') {
    if (!necesita(...OPER)) return;
    const l = Number(b.litros); if (!(l >= 0)) return err(res, 400, 'Litros inválidos.');
    const c = { fecha: b.fecha || hoy(), litros: l, cisterna: Number(b.cisterna) || null, obs: String(b.obs || '').slice(0, 200), usuario: yo.nombre }; db.consumos.push(c); bit(yo, 'Consumo ' + c.fecha + ': ' + l + ' L'); db.consumos.sort((a, z) => a.fecha.localeCompare(z.fecha)); guardar(); return send(res, 200, c);
  }
  if (r === 'consumos-grupo' && m === 'POST') {
    if (!necesita(...OPER)) return;
    const grado = Number(b.grado), grupo = String(b.grupo || '').toUpperCase(), l = Number(b.litros);
    if (!(grado >= 1 && grado <= 6) || !['A', 'B'].includes(grupo) || !(l >= 0) || !b.fecha) return err(res, 400, 'Revisa grado, grupo, fecha y litros.');
    const ex = db.consumosGrupo.find(c => c.grado === grado && c.grupo === grupo && c.fecha === b.fecha);
    if (ex) ex.litros = l; else db.consumosGrupo.push({ grado, grupo, fecha: b.fecha, litros: l });
    guardar(); return send(res, 200, { ok: true });
  }
  if (r === 'mantenimientos' && m === 'POST') {
    if (!necesita(...OPER)) return;
    if (!String(b.actividad || '').trim()) return err(res, 400, 'Escribe la actividad.');
    const x = { id: uid(), fecha: b.fecha || hoy(), actividad: String(b.actividad).trim(), costo: Number(b.costo) || 0, responsable: yo.nombre, idFuga: String(b.idFuga || ''), observaciones: String(b.observaciones || '').slice(0, 200) };
    db.mantenimientos.push(x); bit(yo, 'Mantenimiento: ' + x.actividad); guardar(); return send(res, 200, x);
  }

  // ---- Fugas: todos reportan; Administrador y Mantenimiento cambian el estado ----
  if (r === 'fugas' && m === 'POST') {
    if (!necesita()) return;
    if (!String(b.lugar || '').trim() || !String(b.detalle || '').trim()) return err(res, 400, 'Completa lugar y detalle.');
    const f = { id: uid(), folio: 'F-' + String(db.fugas.length + 1).padStart(3, '0'), lugar: String(b.lugar).trim(), detalle: String(b.detalle).trim(), urgencia: ['Baja', 'Media', 'Alta'].includes(b.urgencia) ? b.urgencia : 'Baja', estado: 'Pendiente', tipo: ['Llave', 'Sanitario', 'Tubería', 'Cisterna/Tinaco', 'Jardín', 'Bebedero', 'Otro'].includes(b.tipo) ? b.tipo : 'Otro', autor: yo.nombre, fecha: hoy(), hora: new Date().toTimeString().slice(0, 5), fechaAtencion: null, img: b.img || null };
    db.fugas.unshift(f); guardar(); return send(res, 200, f);
  }
  if (r === 'fugas' && m === 'PATCH') {
    if (!necesita(...OPER)) return;
    const f = db.fugas.find(x => x.id === id); if (!f) return err(res, 404, 'No encontrada.');
    if (['Pendiente', 'En proceso', 'Atendida'].includes(b.estado)) { f.estado = b.estado; f.fechaAtencion = b.estado === 'Atendida' ? hoy() : null; bit(yo, 'Fuga ' + f.folio + ' → ' + b.estado); }
    guardar(); return send(res, 200, f);
  }

  // ---- Publicaciones: todos publican (descripción + foto); personal marca la palomita ----
  if (r === 'publicaciones' && m === 'POST' && !id) {
    if (!necesita()) return;
    const texto = String(b.texto || '').trim(); if (!texto) return err(res, 400, 'Escribe una descripción.');
    const p = { id: uid(), autor: yo.nombre, texto: texto.slice(0, 600), img: b.img || null, fecha: hoy(), resuelto: false, resueltoPor: null };
    db.publicaciones.unshift(p); guardar(); return send(res, 200, p);
  }
  if (r === 'publicaciones' && sub === 'resuelto' && m === 'POST') {
    if (!necesita(...STAFF)) return;
    const p = db.publicaciones.find(x => x.id === id); if (!p) return err(res, 404, 'No encontrada.');
    p.resuelto = !!b.resuelto; p.resueltoPor = p.resuelto ? yo.nombre : null; guardar(); return send(res, 200, p);
  }
  if (r === 'publicaciones' && m === 'DELETE') {
    if (!necesita('Administrador')) return;
    db.publicaciones = db.publicaciones.filter(x => x.id !== id); guardar(); return send(res, 200, { ok: true });
  }
  // ---- Metas de reducción (sobre la línea base) y respaldo ----
  if (r === 'metas' && m === 'POST') {
    if (!necesita('Administrador')) return;
    const p = Number(b.porcentaje), per = String(b.periodo || ''), lb = lineaBase();
    if (!/^\d{4}-\d{2}$/.test(per) || !(p > 0 && p <= 100)) return err(res, 400, 'Revisa el mes y el porcentaje (1 a 100).');
    if (!lb) return err(res, 400, 'Primero registra consumos para tener una línea base.');
    db.metas = db.metas.filter(x => x.periodo !== per);
    const meta = { id: uid(), periodo: per, porcentaje: p, consumoObjetivo: Math.round(lb.prom * (1 - p / 100)) };
    db.metas.push(meta); db.metas.sort((a, z) => a.periodo.localeCompare(z.periodo)); bit(yo, 'Meta ' + per + ': -' + p + '%'); guardar(); return send(res, 200, meta);
  }
  if (r === 'respaldo' && m === 'GET') {
    if (!necesita('Administrador')) return;
    bit(yo, 'Respaldo descargado'); guardar();
    return send(res, 200, { ...db, usuarios: db.usuarios.map(u => ({ nombre: u.nombre, rol: u.rol, grado: u.grado, grupo: u.grupo, correo: u.correo })) });
  }
  return err(res, 404, 'Ruta no encontrada.');
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') return send(res, 204, {});
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url.pathname.slice(5).split('/').filter(Boolean).map(decodeURIComponent), url.searchParams);
    let f = path.normalize(path.join(__dirname, url.pathname === '/' ? 'index.html' : url.pathname));
    if (!f.startsWith(__dirname) || /server\.js$|simcra\.json$|package(-lock)?\.json$|\.env|\.md$|node_modules|[\\/]backups[\\/]/.test(f) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('No encontrado'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  } catch (e) { console.error(e); err(res, 500, 'Error del servidor.'); }
});

iniciar().then(() => servidor.listen(PORT, () => console.log('SIMCRA en http://localhost:' + PORT)))
  .catch(e => { console.error('No se pudo iniciar SIMCRA:', e.message); process.exit(1); });
async function cerrar() { if (USA_MYSQL && pool) { try { await vaciar(); } catch (e) {} } process.exit(0); }
process.on('SIGTERM', cerrar); process.on('SIGINT', cerrar);
