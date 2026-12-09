import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config.js';
import { authRouter } from './routes/auth.js';
import { usersRouter } from './routes/users.js';
import { dbRouter } from './routes/db.js';
import { rolesRouter } from './routes/roles.js';

const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use(
  cors({
    origin(origin, cb) {
      // allow same-machine tools (no Origin header) and the configured frontends
      if (!origin || config.corsOrigins.includes(origin.replace(/\/$/, ''))) return cb(null, true);
      cb(new Error('Origin not allowed'));
    },
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);
// Customer PO copies are sent as base64 inside the Sales Order, up to 5 MB
app.use(express.json({ limit: '12mb' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

app.use('/auth', authRouter);
app.use('/users', usersRouter);
app.use('/roles', rolesRouter);
app.use('/db', dbRouter);

app.use((_req, res) => {
  res.status(404).json({ error: { message: 'Not found' } });
});

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(err.message === 'Origin not allowed' ? 403 : 500).json({ error: { message: err.message || 'Server error' } });
});

app.listen(config.port, () => {
  console.log(`Jay Polymers API listening on port ${config.port}`);
});
