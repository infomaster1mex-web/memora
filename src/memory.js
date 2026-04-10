const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'agenda.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS citas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    numero TEXT NOT NULL,
    nombre TEXT,
    fecha TEXT NOT NULL,
    hora TEXT NOT NULL,
    motivo TEXT,
    estado TEXT DEFAULT 'confirmada',
    creado_en TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS historial (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    numero TEXT NOT NULL,
    rol TEXT NOT NULL,
    mensaje TEXT NOT NULL,
    creado_en TEXT DEFAULT (datetime('now'))
  );
`);

// ── Citas ──────────────────────────────────────────────

function agendarCita({ numero, nombre, fecha, hora, motivo }) {
  // Verificar si ya hay cita en ese horario
  const conflicto = db.prepare(
    `SELECT * FROM citas WHERE fecha = ? AND hora = ? AND estado != 'cancelada'`
  ).get(fecha, hora);

  if (conflicto) return { ok: false, mensaje: `Ya hay una cita a las ${hora} del ${fecha}.` };

  db.prepare(
    `INSERT INTO citas (numero, nombre, fecha, hora, motivo) VALUES (?, ?, ?, ?, ?)`
  ).run(numero, nombre || 'Sin nombre', fecha, hora, motivo || 'Sin especificar');

  return { ok: true, mensaje: `Cita agendada para el ${fecha} a las ${hora}.` };
}

function cancelarCita({ numero, fecha, hora }) {
  const result = db.prepare(
    `UPDATE citas SET estado = 'cancelada' WHERE numero = ? AND fecha = ? AND hora = ? AND estado = 'confirmada'`
  ).run(numero, fecha, hora);

  return result.changes > 0
    ? { ok: true, mensaje: `Cita del ${fecha} a las ${hora} cancelada.` }
    : { ok: false, mensaje: `No encontré esa cita para cancelar.` };
}

function getCitasDelDia(fecha) {
  return db.prepare(
    `SELECT * FROM citas WHERE fecha = ? AND estado != 'cancelada' ORDER BY hora`
  ).all(fecha);
}

function getCitasUsuario(numero) {
  return db.prepare(
    `SELECT * FROM citas WHERE numero = ? AND estado != 'cancelada' AND fecha >= date('now') ORDER BY fecha, hora LIMIT 5`
  ).all(numero);
}

function getHorariosLibres(fecha) {
  const ocupados = db.prepare(
    `SELECT hora FROM citas WHERE fecha = ? AND estado != 'cancelada'`
  ).all(fecha).map(r => r.hora);

  const inicio = parseInt(process.env.HORARIO_INICIO?.split(':')[0] || '9');
  const fin = parseInt(process.env.HORARIO_FIN?.split(':')[0] || '19');

  const todos = [];
  for (let h = inicio; h < fin; h++) {
    todos.push(`${String(h).padStart(2, '0')}:00`);
    todos.push(`${String(h).padStart(2, '0')}:30`);
  }

  return todos.filter(h => !ocupados.includes(h));
}

// ── Historial ──────────────────────────────────────────

function guardarMensaje(numero, rol, mensaje) {
  db.prepare(
    `INSERT INTO historial (numero, rol, mensaje) VALUES (?, ?, ?)`
  ).run(numero, rol, mensaje);

  // Mantener solo los últimos 20 mensajes por usuario
  db.prepare(
    `DELETE FROM historial WHERE numero = ? AND id NOT IN (
      SELECT id FROM historial WHERE numero = ? ORDER BY id DESC LIMIT 20
    )`
  ).run(numero, numero);
}

function getHistorial(numero) {
  return db.prepare(
    `SELECT rol, mensaje FROM historial WHERE numero = ? ORDER BY id ASC`
  ).all(numero);
}

module.exports = {
  agendarCita,
  cancelarCita,
  getCitasDelDia,
  getCitasUsuario,
  getHorariosLibres,
  guardarMensaje,
  getHistorial,
};
