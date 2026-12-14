const express = require('express');
const jwt = require('jsonwebtoken');
const client = require('prom-client');

const app = express();
app.use(express.json());

const PORT = process.env.PORT_AUTH || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret';

const register = new client.Registry();
client.collectDefaultMetrics({ register });

const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total de peticiones HTTP en auth-service',
  labelNames: ['service', 'method', 'route', 'status_code'],
  registers: [register]
});

const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duracion de peticiones HTTP en segundos',
  labelNames: ['service', 'method', 'route', 'status_code'],
  buckets: [0.05, 0.1, 0.3, 0.5, 1, 2, 5],
  registers: [register]
});

app.use((req, res, next) => {
  if (req.path === '/metrics') return next();
  const end = httpRequestDuration.startTimer({ service: 'auth-service', method: req.method });
  res.on('finish', () => {
    const route = req.route ? req.route.path : req.path;
    const status = String(res.statusCode);
    httpRequestsTotal.inc({ service: 'auth-service', method: req.method, route, status_code: status });
    end({ route, status_code: status });
  });
  next();
});

const USERS = [
  { username: 'miguel', password: '123', role: 'admin' },
  { username: 'cliente1', password: '123', role: 'cliente' }
];

app.post('/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = USERS.find(u => u.username === username && u.password === password);
  if (!user) {
    return res.status(401).json({ error: 'Credenciales invalidas' });
  }
  const token = jwt.sign({ sub: user.username, role: user.role }, JWT_SECRET, { expiresIn: '15m' });
  return res.status(200).json({ access_token: token, token_type: 'Bearer', expires_in: 900 });
});

app.get('/auth/verify', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return res.status(401).json({ valid: false, error: 'Token faltante o formato invalido' });
  }
  try {
    const decoded = jwt.verify(parts[1], JWT_SECRET);
    return res.status(200).json({ valid: true, user: decoded });
  } catch (err) {
    return res.status(401).json({ valid: false, error: 'Token invalido o expirado' });
  }
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

app.listen(PORT, () => console.log(`auth-service escuchando en puerto ${PORT}`));
