import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';
import type { AuthUser, OrgAuthContext } from './types';
import { PaymentError } from './types';

interface FirebaseConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

let cachedCfg: FirebaseConfig | null = null;
function loadFirebaseConfig(): FirebaseConfig {
  if (cachedCfg) return cachedCfg;
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<FirebaseConfig>;
  cachedCfg = {
    projectId: raw.projectId || '',
    apiKey: raw.apiKey || '',
    firestoreDatabaseId: raw.firestoreDatabaseId || '(default)',
  };
  return cachedCfg;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
      bearerToken?: string;
      orgAuth?: OrgAuthContext;
      rawBody?: string;
    }
  }
}

export async function requireFirebaseAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) {
    res.status(401).json({ error: 'UNAUTHENTICATED', message: 'Autenticação necessária.' });
    return;
  }
  const idToken = match[1].trim();
  const cfg = loadFirebaseConfig();
  if (!cfg.apiKey) {
    res.status(500).json({ error: 'SERVER_CONFIG', message: 'Configuração de autenticação indisponível.' });
    return;
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!resp.ok) {
      res.status(401).json({ error: 'INVALID_TOKEN', message: 'Sessão inválida ou expirada.' });
      return;
    }
    const data = (await resp.json()) as {
      users?: Array<{
        localId: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
      }>;
    };
    const u = data.users?.[0];
    if (!u || !u.localId) {
      res.status(401).json({ error: 'INVALID_TOKEN', message: 'Utilizador não encontrado.' });
      return;
    }
    req.authUser = {
      uid: u.localId,
      email: u.email || '',
      emailVerified: Boolean(u.emailVerified),
      displayName: u.displayName,
    };
    req.bearerToken = idToken;
    next();
  } catch {
    res.status(502).json({ error: 'AUTH_UNAVAILABLE', message: 'Falha ao validar autenticação.' });
  }
}

function validateOrgId(orgId: string): boolean {
  return /^[a-zA-Z0-9_-]{3,128}$/.test(orgId);
}

/**
 * Verifies the caller has access to `orgId` directly against Firestore using their own Bearer token.
 * Enforces strict multi-tenant authorization matching firestore.rules.
 */
export async function requireOrgAccess(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const orgId = String(req.params.orgId || req.body?.orgId || req.query?.orgId || '').trim();
  if (!validateOrgId(orgId)) {
    res.status(400).json({ error: 'INVALID_ORG_ID', message: 'Identificador de organização inválido.' });
    return;
  }
  const user = req.authUser;
  const token = req.bearerToken;
  if (!user || !token) {
    res.status(401).json({ error: 'UNAUTHENTICATED', message: 'Autenticação necessária.' });
    return;
  }

  const cfg = loadFirebaseConfig();
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents`;

  try {
    // 1. Check organization doc (owner or member readable per firestore.rules)
    const orgResp = await fetch(`${baseUrl}/organizations/${encodeURIComponent(orgId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (orgResp.status === 403 || orgResp.status === 404) {
      res.status(403).json({
        error: 'ORG_ACCESS_DENIED',
        message: 'Sem autorização para aceder às integrações de pagamento deste estabelecimento.',
      });
      return;
    }

    if (!orgResp.ok) {
      res.status(502).json({ error: 'AUTH_CHECK_FAILED', message: 'Não foi possível verificar permissões.' });
      return;
    }

    const orgDoc = (await orgResp.json()) as {
      fields?: Record<string, { stringValue?: string }>;
    };
    const ownerId = orgDoc.fields?.ownerId?.stringValue || '';
    const isOwner = ownerId === user.uid;

    let role = isOwner ? 'owner' : 'cashier';
    if (!isOwner) {
      const memberResp = await fetch(
        `${baseUrl}/organizations/${encodeURIComponent(orgId)}/members/${encodeURIComponent(user.uid)}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (memberResp.ok) {
        const memberDoc = (await memberResp.json()) as {
          fields?: Record<string, { stringValue?: string; booleanValue?: boolean }>;
        };
        if (memberDoc.fields?.active?.booleanValue === false) {
          res.status(403).json({ error: 'MEMBER_SUSPENDED', message: 'Conta de funcionário suspensa.' });
          return;
        }
        role = memberDoc.fields?.role?.stringValue || 'cashier';
      } else {
        // Not owner and not an active member doc with their UID
        res.status(403).json({
          error: 'ORG_ACCESS_DENIED',
          message: 'Sem autorização para este estabelecimento.',
        });
        return;
      }
    }

    const canManagePayments = role === 'owner' || role === 'manager' || role === 'accountant';
    const canRefund = role === 'owner' || role === 'manager' || role === 'supervisor';
    const canProcessSales = role !== 'kitchen';

    req.orgAuth = {
      user,
      orgId,
      role,
      isOwner,
      canManagePayments,
      canProcessSales,
      canRefund,
    };
    next();
  } catch (err) {
    if (err instanceof PaymentError) {
      res.status(err.statusCode).json({ error: err.code, message: err.message });
      return;
    }
    res.status(502).json({ error: 'AUTH_CHECK_FAILED', message: 'Erro ao validar acesso à organização.' });
  }
}
