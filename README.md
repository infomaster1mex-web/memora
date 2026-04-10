# 🤖 Agente Agendador WhatsApp

Bot de WhatsApp con IA (ChatGPT) que agenda, cancela y consulta citas por mensajes.

---

## 🚀 Deploy en Railway — paso a paso

### 1. Sube el código a GitHub

```bash
git init
git add .
git commit -m "primer commit"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/agente-agendador.git
git push -u origin main
```

### 2. Crea el proyecto en Railway

1. Entra a [railway.app](https://railway.app)
2. Clic en **New Project** → **Deploy from GitHub repo**
3. Selecciona tu repositorio

### 3. Agrega las variables de entorno en Railway

Ve a tu proyecto → **Variables** y agrega:

| Variable | Valor |
|----------|-------|
| `OPENAI_API_KEY` | `sk-proj-XXXX...` (tu key de OpenAI) |
| `OPENAI_MODEL` | `gpt-4o-mini` |
| `NEGOCIO_NOMBRE` | El nombre de tu negocio |
| `HORARIO_INICIO` | `09:00` |
| `HORARIO_FIN` | `19:00` |
| `TZ` | `America/Mexico_City` |

### 4. Volumen persistente (IMPORTANTE)

Para que la sesión de WhatsApp sobreviva reinicios:

1. En Railway → tu servicio → **Settings** → **Volumes**
2. Clic en **Add Volume**
3. Mount path: `/app/data`

### 5. Escanea el QR

1. Ve a Railway → tu servicio → pestaña **Logs**
2. Espera que aparezca el QR en los logs
3. En tu WhatsApp → **Dispositivos vinculados** → **Vincular dispositivo**
4. Escanea el QR

¡Listo! Ya está conectado.

---

## 💬 Comandos que entiende el bot

El bot entiende lenguaje natural, por ejemplo:

- _"Quiero agendar una cita para mañana"_
- _"¿Qué horarios tienen el viernes?"_
- _"Cancela mi cita del lunes a las 10"_
- _"¿Cuándo es mi próxima cita?"_

---

## 🔗 Endpoints de administración

- `GET /` — health check
- `GET /citas/2024-12-25` — ver citas de un día específico

---

## 🛠 Cambiar modelo

En la variable `OPENAI_MODEL` puedes poner:
- `gpt-4o-mini` — más barato, suficiente para agendar
- `gpt-4o` — más inteligente, más caro
