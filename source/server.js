import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import cookieParser from 'cookie-parser';
import coursesRouter from './public/routes/coursesRoute.js';
import resourcesRouter from './public/routes/resourcesRoute.js';
import uploadsRouter from './public/routes/uploadsRoute.js';
import adminRouter from './public/routes/adminRoute.js';
import authRouter from './public/routes/authRoute.js';
import authenticateJWT from './public/middleware/jwtMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// LiteSpeed proxies requests to Node; trust its X-Forwarded-For so rate limits see real client IPs.
app.set('trust proxy', 1);
app.use(express.json());
app.use(cookieParser());

app.use('/api/auth', authRouter);
app.use('/api/courses', coursesRouter);
app.use('/api/resources', resourcesRouter);
app.use('/api/uploads', uploadsRouter);
app.use('/api/admin', adminRouter);

// In production LiteSpeed serves the frontend, /data and /files straight from the
// subdomain folder (see deploy/htaccess), so Node only ever sees /api. Locally we
// mimic that so `npm run dev` works without a web server.
if (process.env.NODE_ENV !== 'production') {
  const frontend = path.join(__dirname, 'public', 'frontend');
  // Same redirect deploy/htaccess does in production for old shared course links.
  app.get('/views/courseDetail.html', (req, res) => {
    const code = String(req.query.code || '').replace(/\s+/g, '').toUpperCase();
    res.redirect(301, code ? `/c/${encodeURIComponent(code)}` : '/');
  });
  app.get(['/views/admin.html', '/views/login.html'], (req, res) => {
    res.redirect(req.path === '/views/admin.html' ? '/admin' : '/login');
  });
  app.use(express.static(frontend));
  app.use('/images', express.static(path.join(__dirname, '..', 'images')));
  if (process.env.DATA_DIR) app.use('/data', express.static(process.env.DATA_DIR));
  if (process.env.FILES_DIR) app.use('/files', express.static(process.env.FILES_DIR));
  app.get('/login', (req, res) => res.sendFile(path.join(frontend, 'views', 'login.html')));
  app.get('/admin', authenticateJWT, (req, res) => res.sendFile(path.join(frontend, 'views', 'admin.html')));
  app.get(/^\/(?!api).*/, (req, res) => {
    if (req.path.includes('.')) return res.status(404).end();
    res.sendFile(path.join(frontend, 'index.html'));
  });
}

// lsnode (cPanel "Setup Node.js App") intercepts listen() and supplies its own socket.
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server is running on port ${PORT}`));

export default app;
