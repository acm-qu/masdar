import express from 'express';
import { loginAdmin, logoutAdmin } from '../middleware/jwtMiddleware.js';
import rateLimit from '../middleware/rateLimit.js';

const authRouter = express.Router();
// Slows password guessing: 10 attempts per 15 minutes per IP (per worker)
const loginLimiter = rateLimit({ max: 10, windowMs: 15 * 60 * 1000 });

// POST /api/auth/login - Admin login
authRouter.post('/login', loginLimiter, loginAdmin);

// POST /api/auth/logout - Admin logout
authRouter.post('/logout', logoutAdmin);

export default authRouter;
