import type { MiddlewareHandler } from 'hono';
import type { AuthUser, HonoAppEnv } from './types';

// ============================================================================
// Web Crypto API (HMAC-SHA256) JWT 驗證與角色權限守門員
// 【隱私紅線】驗證流程僅做唯讀查詢，絕對不寫入任何 last_login_at / last_active_at
// ============================================================================

export interface SessionJwtPayload {
  sub: string; // 對應 users.user_id
  iat: number;
  exp: number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const buffer = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

/**
 * 簽發 HMAC-SHA256 Session JWT（供登入流程或自動化測試使用）
 */
export async function signSessionToken(
  userId: string,
  secret: string,
  ttlSeconds = 3600
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = bytesToBase64Url(
    encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  );
  const payload = bytesToBase64Url(
    encoder.encode(
      JSON.stringify({
        sub: userId,
        iat: now,
        exp: now + ttlSeconds,
      } satisfies SessionJwtPayload)
    )
  );
  const signingInput = `${header}.${payload}`;
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput));
  return `${signingInput}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

/**
 * 驗證 HMAC-SHA256 Session JWT 並回傳 payload；任何簽章不符或過期皆回傳 null
 */
export async function verifySessionToken(
  token: string,
  secret: string
): Promise<SessionJwtPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = parts;
  try {
    const header = JSON.parse(decoder.decode(base64UrlToBytes(headerB64))) as {
      alg?: string;
    };
    if (header.alg !== 'HS256') return null;

    const key = await importHmacKey(secret);
    const sigBytes = base64UrlToBytes(signatureB64);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      encoder.encode(`${headerB64}.${payloadB64}`)
    );
    if (!valid) return null;

    const payload = JSON.parse(
      decoder.decode(base64UrlToBytes(payloadB64))
    ) as Partial<SessionJwtPayload>;
    if (
      typeof payload.sub !== 'string' ||
      payload.sub.trim().length === 0 ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }

    const now = Math.floor(Date.now() / 1000);
    if (payload.exp <= now) return null;

    return {
      sub: payload.sub,
      iat: typeof payload.iat === 'number' ? payload.iat : now,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

/**
 * 全域身分驗證 Middleware
 * - 嚴格從 Authorization: Bearer <jwt> 解析使用者身分
 * - 絕對不信任 query / body / 自訂 header 傳入的 user_id
 * - 絕對不更新任何上線時間（系統無 last_login_at 欄位）
 */
export const authMiddleware: MiddlewareHandler<HonoAppEnv> = async (c, next) => {
  const secret = c.env.AUTH_JWT_SECRET;
  if (!secret || secret.trim().length < 16) {
    return c.json(
      { error: '伺服器尚未設定驗證密鑰，請聯繫系統管理員。' },
      500
    );
  }

  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: '請先登入後再繼續使用讀經樂。' }, 401);
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const payload = await verifySessionToken(token, secret);
  if (!payload) {
    return c.json({ error: '登入憑證無效或已過期，請重新登入。' }, 401);
  }

  const user = await c.env.DB.prepare(
    `SELECT user_id, auth_subject, display_name, role,
            preferred_extra_chapters, reminder_enabled, is_active
     FROM users
     WHERE user_id = ? AND is_active = 1`
  )
    .bind(payload.sub)
    .first<AuthUser>();

  if (!user) {
    return c.json({ error: '找不到有效的使用者帳號。' }, 401);
  }

  c.set('user', user);
  await next();
};

/**
 * 小組長權限守門員 Middleware
 * - 僅允許 role = 'leader' 進入帶領者陪伴中心路由
 * - 一般組員（member）與小隊長（captain）皆回傳 403 Forbidden
 */
export const requireLeaderMiddleware: MiddlewareHandler<HonoAppEnv> = async (
  c,
  next
) => {
  const user = c.get('user');
  if (!user || user.role !== 'leader') {
    return c.json(
      { error: '此區域僅限小組長存取，如需協助請聯絡您的小組長。' },
      403
    );
  }
  await next();
};
