require('dotenv').config();
const express = require('express');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const pino = require('pino');
const path = require('path');
const fs = require('fs');
const { responder } = require('./agent');
const mem = require('./memory');
const cron = require('node-cron');

const app = express();
app.use(express.json());

// ── Health check ───────────────────────────────────────
app.get('/', (req, res) => res.send('✅ Agente agendador corriendo'));
app.get('/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

// ── Ver citas del día (endpoint admin) ────────────────
app.get('/citas/:fecha', (req, res) => {
  const citas = mem.getCitasDelDia(req.params.fecha);
  res.json(citas);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🌐 Servidor en puerto ${PORT}`));

// ── WhatsApp con Baileys ───────────────────────────────

const authDir = path.join(__dirname, '../data/auth');
if (!fs.existsSync(authDir)) fs.mkdirSync(authDir, { recursive: true });

// Para evitar spam del mismo número
const cooldown = new Map();

async function conectarWhatsApp() {
  const { state, saveCreds } = await useMultiFileAuthState(authDir);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }), // cambia a 'info' para debug
    printQRInTerminal: false,           // lo hacemos nosotros abajo
  });

  // ── QR code ─────────────────────────────────────────
  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('  Escanea el QR con WhatsApp (Dispositivos vinculados)');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'open') {
      console.log('✅ WhatsApp conectado correctamente');
    }

    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      const reconectar = code !== DisconnectReason.loggedOut;
      console.log(`⚠️  Conexión cerrada (código ${code}). Reconectar: ${reconectar}`);
      if (reconectar) setTimeout(conectarWhatsApp, 5000);
      else console.log('❌ Sesión cerrada. Elimina /data/auth y vuelve a escanear el QR.');
    }
  });

  sock.ev.on('creds.update', saveCreds);

  // ── Mensajes entrantes ───────────────────────────────
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;

    for (const msg of messages) {
      // Ignorar mensajes propios, de grupo, y de estado
      if (msg.key.fromMe) continue;
      if (msg.key.remoteJid?.endsWith('@g.us')) continue;
      if (msg.key.remoteJid === 'status@broadcast') continue;

      const numero = msg.key.remoteJid;
      const texto =
        msg.message?.conversation ||
        msg.message?.extendedTextMessage?.text ||
        msg.message?.imageMessage?.caption ||
        '';

      if (!texto.trim()) continue;

      // Cooldown: 1 segundo entre mensajes del mismo número
      const ahora = Date.now();
      if (cooldown.get(numero) && ahora - cooldown.get(numero) < 1000) continue;
      cooldown.set(numero, ahora);

      console.log(`📩 ${numero}: ${texto}`);

      try {
        // Indicador de escritura
        await sock.sendPresenceUpdate('composing', numero);

        const respuesta = await responder(numero, texto);

        await sock.sendMessage(numero, { text: respuesta });
        console.log(`📤 Respuesta enviada a ${numero}`);
      } catch (err) {
        console.error('Error al procesar mensaje:', err.message);
        await sock.sendMessage(numero, {
          text: 'Ocurrió un error, por favor intenta de nuevo.',
        });
      }
    }
  });
}

// ── Recordatorio diario de citas (cada día a las 8 AM) ─
cron.schedule('0 8 * * *', async () => {
  const hoy = new Date().toISOString().split('T')[0];
  const citas = mem.getCitasDelDia(hoy);
  if (citas.length > 0) {
    console.log(`📅 Citas de hoy (${hoy}):`);
    citas.forEach(c => console.log(`  ${c.hora} — ${c.nombre} — ${c.motivo}`));
  }
}, { timezone: process.env.TZ || 'America/Mexico_City' });

// ── Arrancar ───────────────────────────────────────────
conectarWhatsApp();
