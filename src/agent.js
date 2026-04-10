const OpenAI = require('openai');
const mem = require('./memory');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const MODELO = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const NEGOCIO = process.env.NEGOCIO_NOMBRE || 'el negocio';

// ── Herramientas (function calling) ───────────────────

const herramientas = [
  {
    type: 'function',
    function: {
      name: 'agendar_cita',
      description: 'Agenda una cita para el usuario en la fecha y hora indicada.',
      parameters: {
        type: 'object',
        properties: {
          nombre:  { type: 'string', description: 'Nombre del cliente' },
          fecha:   { type: 'string', description: 'Fecha en formato YYYY-MM-DD' },
          hora:    { type: 'string', description: 'Hora en formato HH:MM (ej: 10:00)' },
          motivo:  { type: 'string', description: 'Motivo o servicio de la cita' },
        },
        required: ['fecha', 'hora'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'cancelar_cita',
      description: 'Cancela una cita existente del usuario.',
      parameters: {
        type: 'object',
        properties: {
          fecha: { type: 'string', description: 'Fecha en formato YYYY-MM-DD' },
          hora:  { type: 'string', description: 'Hora en formato HH:MM' },
        },
        required: ['fecha', 'hora'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'ver_mis_citas',
      description: 'Muestra las próximas citas agendadas del usuario.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'horarios_disponibles',
      description: 'Consulta los horarios libres para una fecha específica.',
      parameters: {
        type: 'object',
        properties: {
          fecha: { type: 'string', description: 'Fecha en formato YYYY-MM-DD' },
        },
        required: ['fecha'],
      },
    },
  },
];

// ── Ejecutar herramienta ───────────────────────────────

function ejecutarHerramienta(nombre, args, numero) {
  if (nombre === 'agendar_cita') {
    return mem.agendarCita({ numero, ...args });
  }
  if (nombre === 'cancelar_cita') {
    return mem.cancelarCita({ numero, ...args });
  }
  if (nombre === 'ver_mis_citas') {
    const citas = mem.getCitasUsuario(numero);
    if (!citas.length) return { mensaje: 'No tienes citas próximas.' };
    const lista = citas.map(c => `• ${c.fecha} a las ${c.hora} — ${c.motivo}`).join('\n');
    return { mensaje: `Tus próximas citas:\n${lista}` };
  }
  if (nombre === 'horarios_disponibles') {
    const libres = mem.getHorariosLibres(args.fecha);
    if (!libres.length) return { mensaje: `No hay horarios disponibles el ${args.fecha}.` };
    return { mensaje: `Horarios libres el ${args.fecha}:\n${libres.join('  |  ')}` };
  }
  return { mensaje: 'Herramienta no reconocida.' };
}

// ── Responder mensaje ──────────────────────────────────

async function responder(numero, mensajeUsuario) {
  // Guardar mensaje del usuario
  mem.guardarMensaje(numero, 'user', mensajeUsuario);

  // Construir historial
  const historial = mem.getHistorial(numero).map(h => ({
    role: h.rol,
    content: h.mensaje,
  }));

  const hoy = new Date().toLocaleDateString('es-MX', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    timeZone: process.env.TZ || 'America/Mexico_City',
  });

  const systemPrompt = `Eres un asistente de agenda para ${NEGOCIO}. Hoy es ${hoy}.
Tu trabajo es ayudar a los clientes a agendar, cancelar y consultar citas por WhatsApp.
Sé amable, breve y directo. Habla en español mexicano natural, sin ser demasiado formal.
Horario de atención: ${process.env.HORARIO_INICIO || '09:00'} a ${process.env.HORARIO_FIN || '19:00'}.
Cuando el usuario quiera agendar, primero pregunta la fecha si no la dio, luego muestra horarios disponibles.
Siempre confirma los datos antes de agendar.`;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...historial,
  ];

  // Primera llamada al modelo
  let response = await openai.chat.completions.create({
    model: MODELO,
    messages,
    tools: herramientas,
    tool_choice: 'auto',
  });

  let msg = response.choices[0].message;

  // Resolver tool calls (puede haber varios)
  while (msg.tool_calls && msg.tool_calls.length > 0) {
    messages.push(msg);

    for (const tc of msg.tool_calls) {
      const args = JSON.parse(tc.function.arguments || '{}');
      const resultado = ejecutarHerramienta(tc.function.name, args, numero);
      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: JSON.stringify(resultado),
      });
    }

    // Segunda llamada para generar respuesta final
    response = await openai.chat.completions.create({
      model: MODELO,
      messages,
      tools: herramientas,
      tool_choice: 'auto',
    });
    msg = response.choices[0].message;
  }

  const respuesta = msg.content || 'No pude procesar tu mensaje, intenta de nuevo.';

  // Guardar respuesta del asistente
  mem.guardarMensaje(numero, 'assistant', respuesta);

  return respuesta;
}

module.exports = { responder };
