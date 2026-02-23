const express = require('express');
const path = require('path');
const crypto = require('crypto');
const Database = require('better-sqlite3');

const app = express();
const PORT = 3000;

app.use(express.json());

const apiRouter = express.Router();

const db = new Database(path.join(__dirname, 'users.db'));

const captchaStore = new Map();
const CAPTCHA_EXPIRY_MS = 5 * 60 * 1000;

function createCaptcha() {
  const a = Math.floor(Math.random() * 10) + 1;
  const b = Math.floor(Math.random() * 10) + 1;
  const id = crypto.randomBytes(8).toString('hex');
  const question = `¿Cuánto es ${a} + ${b}?`;
  const answer = String(a + b);
  captchaStore.set(id, { answer, expiresAt: Date.now() + CAPTCHA_EXPIRY_MS });
  return { id, question };
}

function verifyCaptcha(id, userAnswer) {
  if (!id || !userAnswer) return false;
  const stored = captchaStore.get(id);
  if (!stored) return false;
  if (Date.now() > stored.expiresAt) {
    captchaStore.delete(id);
    return false;
  }
  const ok = stored.answer === String(userAnswer).trim();
  captchaStore.delete(id);
  return ok;
}

function cleanExpiredCaptchas() {
  const now = Date.now();
  for (const [id, data] of captchaStore.entries()) {
    if (now > data.expiresAt) captchaStore.delete(id);
  }
}


db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);


function validateFormat(body) {
  const errors = [];

  if (!body || typeof body !== 'object') {
    return ['Se requiere un objeto JSON válido.'];
  }

  if (!body.username || typeof body.username !== 'string') {
    errors.push('Campo "username" requerido y debe ser texto.');
  } else if (body.username.trim().length < 3) {
    errors.push('El usuario debe tener al menos 3 caracteres.');
  }

  if (!body.email || typeof body.email !== 'string') {
    errors.push('Campo "email" requerido y debe ser texto.');
  } else {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(body.email.trim())) {
      errors.push('El email no tiene un formato válido.');
    }
  }

  if (!body.password || typeof body.password !== 'string') {
    errors.push('Campo "password" requerido y debe ser texto.');
  } else {
    if (body.password.length < 8) {
      errors.push('La contraseña debe tener al menos 8 caracteres.');
    }
    if (!/[A-Z]/.test(body.password)) {
      errors.push('La contraseña debe tener al menos una mayúscula.');
    }
    if (!/[0-9]/.test(body.password)) {
      errors.push('La contraseña debe tener al menos un número.');
    }
  }

  if (!body.passwordConfirm || typeof body.passwordConfirm !== 'string') {
    errors.push('Campo "passwordConfirm" requerido y debe ser texto.');
  }

  return errors;
}


function validateCoherence(body) {
  if (body.password !== body.passwordConfirm) {
    return ['La confirmación de contraseña no coincide con la contraseña.'];
  }
  return [];
}


function emailExists(email) {
  const row = db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim().toLowerCase());
  return !!row;
}


function usernameExists(username) {
  const row = db.prepare('SELECT id FROM users WHERE username = ?').get(username.trim());
  return !!row;
}


apiRouter.get('/captcha', (req, res) => {
  cleanExpiredCaptchas();
  res.json(createCaptcha());
});

apiRouter.post('/register', (req, res) => {
  const body = req.body;

  if (!verifyCaptcha(body.captchaId, body.captchaAnswer)) {
    return res.status(400).json({
      success: false,
      errors: ['Prueba de humanidad incorrecta o expirada. Intenta de nuevo.'],
    });
  }

  const formatErrors = validateFormat(body);
  if (formatErrors.length > 0) {
    return res.status(400).json({ success: false, errors: formatErrors });
  }


  const coherenceErrors = validateCoherence(body);
  if (coherenceErrors.length > 0) {
    return res.status(400).json({ success: false, errors: coherenceErrors });
  }

  const email = body.email.trim().toLowerCase();
  const username = body.username.trim();

  if (emailExists(email)) {
    return res.status(409).json({
      success: false,
      errors: ['El email ya está registrado.'],
    });
  }

  if (usernameExists(username)) {
    return res.status(409).json({
      success: false,
      errors: ['El nombre de usuario ya está en uso.'],
    });
  }

  try {
    const stmt = db.prepare(`
      INSERT INTO users (username, email, password) VALUES (?, ?, ?)
    `);
    stmt.run(username, email, body.password);
  } catch (err) {
    return res.status(500).json({
      success: false,
      errors: ['Error al guardar el registro.'],
    });
  }

  res.status(201).json({
    success: true,
    message: 'Usuario registrado correctamente.',
  });
});

app.use('/api', apiRouter);

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.use(express.static(__dirname));

app.listen(PORT, () => {
  console.log(`Servidor en http://localhost:${PORT}`);
});
