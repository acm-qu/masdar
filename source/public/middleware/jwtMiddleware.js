import jwt from 'jsonwebtoken';
import crypto from 'crypto';

const SESSION_DAYS = 30;
// Compares without leaking, through timing, how much of the password was right.
const samePassword = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

const JWT_SECRET = process.env.JWT_SECRET;
// A guessable default would let anyone forge an admin login, so refuse to start without one.
if (!JWT_SECRET) throw new Error('JWT_SECRET is not set');

// JWT authentication middleware for admin panel access
export const authenticateJWT = (req, res, next) => {
  const token = req.cookies?.adminToken;

  if (!token) {
    if (req.originalUrl.startsWith('/api/')) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    // Redirect to login page if no token
    return res.redirect('/login');
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.admin = decoded;
    next();
  } catch (error) {
    // Clear invalid token
    res.clearCookie('adminToken');
    if (req.originalUrl.startsWith('/api/')) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    return res.redirect('/login');
  }
};

// Login endpoint to generate JWT
export const loginAdmin = (req, res) => {
  const { password } = req.body;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminPassword) {
    return res.status(500).json({ error: 'Admin password not configured' });
  }

  if (typeof password !== 'string' || !samePassword(password, adminPassword)) {
    return res.status(401).json({ error: 'Invalid password' });
  }

  // Generate JWT token
  const token = jwt.sign(
    { role: 'admin', timestamp: Date.now() },
    JWT_SECRET,
    { expiresIn: `${SESSION_DAYS}d` }
  );

  // Set token in httpOnly cookie
  res.cookie('adminToken', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  });

  // The token only travels in the httpOnly cookie, never to page scripts.
  res.json({ message: 'Login successful' });
};

// Logout endpoint to clear JWT
export const logoutAdmin = (req, res) => {
  res.clearCookie('adminToken');
  res.json({ message: 'Logout successful' });
};

export default authenticateJWT;
