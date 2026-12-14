const express = require('express');
const jwt = require('jsonwebtoken');
const client = require('prom-client');

const app = express();
app.use(express.json());

const PORT = process.env.PORT_TX || 3002;
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret';

const register = new client.Registry();
client.collectDefaultMetrics({ register });

const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total de peticiones HTTP en tx-api',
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
  const end = httpRequestDuration.startTimer({ service: 'tx-api', method: req.method });
  res.on('finish', () => {
    const route = req.route ? req.route.path : req.path;
    const status = String(res.statusCode);
    httpRequestsTotal.inc({ service: 'tx-api', method: req.method, route, status_code: status });
    end({ route, status_code: status });
  });
  next();
});

function verifyJwtMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return res.status(401).json({ error: 'Authorization: Bearer <token> requerido' });
  }
  try {
    req.user = jwt.verify(parts[1], JWT_SECRET);
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Token JWT invalido o expirado' });
  }
}

app.post('/api/pagos', verifyJwtMiddleware, (req, res) => {
  const { monto, moneda } = req.body || {};
  if (!monto || Number(monto) <= 0) {
    return res.status(400).json({ error: 'Monto invalido' });
  }
  if (Number(monto) > 1000 && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Rol insuficiente para montos mayores a 1000' });
  }
  return res.status(200).json({
    status: 'aprobado',
    usuario: req.user.sub,
    rol: req.user.role,
    monto: Number(monto),
    moneda: moneda || 'USD'
  });
});

app.get('/api/error', verifyJwtMiddleware, (req, res) => {
  return res.status(500).json({ error: 'Falla interna simulada en procesador de transacciones' });
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

app.listen(PORT, () => console.log(`tx-api escuchando en puerto ${PORT}`));
