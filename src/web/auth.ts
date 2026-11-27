import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const SESSION_COOKIE_NAME = 'dw_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function sha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

export class AuthManager {
  private readonly passwordDigest: Buffer;
  private readonly secret: Buffer;

  constructor(adminPassword: string, sessionSecret?: string) {
    this.passwordDigest = sha256(adminPassword);
    const resolvedSecret =
      sessionSecret && sessionSecret.trim().length > 0
        ? sessionSecret.trim()
        : `discord-welcome-derived-secret:${adminPassword}`;
    this.secret = sha256(resolvedSecret);
  }

  verifyPassword(candidate: string): boolean {
    if (typeof candidate !== 'string') return false;
    return crypto.timingSafeEqual(sha256(candidate), this.passwordDigest);
  }

  createSessionToken(now: number = Date.now()): string {
    const payload = Buffer.from(
      JSON.stringify({ iat: now, exp: now + SESSION_TTL_MS }),
      'utf8',
    ).toString('base64url');
    const sig = this.sign(payload);
    return `${payload}.${sig}`;
  }

  verifySessionToken(token: unknown, now: number = Date.now()): boolean {
    if (typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [payload, sig] = parts;
    if (!payload || !sig) return false;

    const expectedSig = this.sign(payload);
    const sigBuf = Buffer.from(sig, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return false;
    }

    try {
      const decoded = JSON.parse(
        Buffer.from(payload, 'base64url').toString('utf8'),
      ) as { exp?: number };
      return typeof decoded.exp === 'number' && decoded.exp > now;
    } catch {
      return false;
    }
  }

  isAuthenticated(req: Request): boolean {
    const token = req.cookies?.[SESSION_COOKIE_NAME];
    return this.verifySessionToken(token);
  }

  requireAuth = (req: Request, res: Response, next: NextFunction): void => {
    if (!this.isAuthenticated(req)) {
      res.status(401).json({ error: '尚未登入或登入已逾時，請重新登入' });
      return;
    }
    next();
  };

  private sign(payload: string): string {
    return crypto.createHmac('sha256', this.secret).update(payload).digest('base64url');
  }
}
