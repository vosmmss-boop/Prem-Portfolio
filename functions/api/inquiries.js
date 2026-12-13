/**
 * Cloudflare Pages Function: /api/inquiries
 * Server-side Firebase Realtime Database proxy for patient inquiries.
 */

const jsonHeaders = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store'
};

function response(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: jsonHeaders });
}

function normalizeBase64(value) {
  return value.replace(/-----[^-]+-----/g, '').replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
}

function base64UrlEncode(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function importPrivateKey(pem) {
  const binary = atob(normalizeBase64(pem));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return crypto.subtle.importKey(
    'pkcs8',
    bytes,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

async function getAccessToken(serviceAccount) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/firebase.database',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now
  }));
  const signingInput = `${header}.${payload}`;
  const key = await importPrivateKey(serviceAccount.private_key);
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(signingInput)
  );
  const assertion = `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData.access_token) {
    throw new Error(tokenData.error_description || 'Unable to authenticate with Firebase');
  }
  return tokenData.access_token;
}

function getServiceConfig(env) {
  if (!env?.FIREBASE_SERVICE_ACCOUNT_JSON) throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not configured');
  if (!env?.FIREBASE_DATABASE_URL) throw new Error('FIREBASE_DATABASE_URL is not configured');
  const serviceAccount = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  return {
    serviceAccount,
    databaseUrl: env.FIREBASE_DATABASE_URL.replace(/\/$/, '')
  };
}

async function firebaseRequest(databaseUrl, accessToken, path, method = 'GET', body) {
  const url = `${databaseUrl}/${path}.json?access_token=${encodeURIComponent(accessToken)}`;
  const init = { method, headers: { 'Content-Type': 'application/json' } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const result = await fetch(url, init);
  const data = await result.json().catch(() => null);
  if (!result.ok) throw new Error(data?.error || `Firebase request failed (${result.status})`);
  return data;
}

function parseInquiryNode(raw, fallbackId) {
  if (!raw || typeof raw !== 'object' || raw._emptyList) return null;
  return { ...raw, id: String(raw.id || fallbackId || '') };
}

async function listInquiries(databaseUrl, accessToken) {
  const root = await firebaseRequest(databaseUrl, accessToken, 'patient_inquiries');
  if (!root || typeof root !== 'object') return [];
  return Object.entries(root)
    .map(([key, value]) => parseInquiryNode(value, key))
    .filter(Boolean)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

async function getAdminUid(request, env) {
  const authorization = request.headers.get('Authorization') || '';
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;

  const verification = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(match[1])}`);
  if (!verification.ok) return null;
  const claims = await verification.json();
  const allowed = String(env?.FIREBASE_ADMIN_UIDS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  if (!allowed.includes(claims.sub)) return null;
  return claims.sub;
}

function sanitizeText(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function publicTrackingMatch(inquiry, trackingId, phone, fullName) {
  const normalizedTracking = sanitizeText(trackingId, 40).toLowerCase();
  if (!normalizedTracking) return false;
  if (String(inquiry.trackingId || inquiry.id || '').toLowerCase() !== normalizedTracking) return false;
  if (phone) {
    const normalizedPhone = sanitizeText(phone, 40).replace(/[^0-9]/g, '');
    if (normalizedPhone && String(inquiry.phone || '').replace(/[^0-9]/g, '') !== normalizedPhone) return false;
  }
  if (fullName) {
    const normalizedName = sanitizeText(fullName, 100).toLowerCase();
    if (normalizedName && !String(inquiry.fullName || '').toLowerCase().includes(normalizedName)) return false;
  }
  return true;
}

function sanitizeInboundInquiry(inquiry) {
  if (!inquiry || typeof inquiry !== 'object') return null;
  const id = sanitizeText(inquiry.id, 100);
  const trackingId = sanitizeText(inquiry.trackingId, 40);
  if (!id || !trackingId) return null;

  return {
    id,
    trackingId,
    createdAt: sanitizeText(inquiry.createdAt, 100),
    fullName: sanitizeText(inquiry.fullName, 100),
    age: sanitizeText(inquiry.age, 20) || 'N/A',
    gender: sanitizeText(inquiry.gender, 20) || 'Other',
    phone: sanitizeText(inquiry.phone, 40),
    email: sanitizeText(inquiry.email, 150),
    province: sanitizeText(inquiry.province, 100),
    district: sanitizeText(inquiry.district, 100),
    municipality: sanitizeText(inquiry.municipality, 100),
    wardNo: sanitizeText(inquiry.wardNo, 20),
    toleName: sanitizeText(inquiry.toleName, 100),
    requestType: sanitizeText(inquiry.requestType, 30) || 'Appointment',
    problemDetails: sanitizeText(inquiry.problemDetails, 3000),
    preferredDate: sanitizeText(inquiry.preferredDate, 100),
    status: 'Pending',
    attachment: typeof inquiry.attachment === 'string' ? sanitizeText(inquiry.attachment, 5000) : undefined,
    messages: Array.isArray(inquiry.messages)
      ? inquiry.messages.slice(-20).map((message) => ({
          id: sanitizeText(message?.id, 100),
          sender: 'doctor',
          senderName: sanitizeText(message?.senderName, 100),
          message: sanitizeText(message?.message, 2000),
          timestamp: sanitizeText(message?.timestamp, 100)
        })).filter((message) => message.id && message.message)
      : []
  };
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }
  });
}

export async function onRequest(context) {
  const { request, env } = context;
  const method = request.method;

  try {
    const { databaseUrl } = getServiceConfig(env);
    const serviceAccount = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
    const accessToken = await getAccessToken(serviceAccount);

    if (method === 'POST') {
      const payload = await request.json();
      const inquiry = sanitizeInboundInquiry(payload);
      if (!inquiry || !inquiry.fullName || !inquiry.phone || !inquiry.problemDetails) {
        return response({ success: false, error: 'Missing required inquiry fields' }, 400);
      }
      await firebaseRequest(databaseUrl, accessToken, `patient_inquiries/${encodeURIComponent(inquiry.id)}`, 'PUT', inquiry);
      return response({ success: true, inquiry });
    }

    if (method === 'GET') {
      const url = new URL(request.url);
      const trackingId = url.searchParams.get('trackingId');
      const phone = url.searchParams.get('phone');
      const fullName = url.searchParams.get('fullName');

      const adminUid = await getAdminUid(request, env);
      if (trackingId) {
        const inquiries = await listInquiries(databaseUrl, accessToken);
        const match = inquiries.find((inquiry) => publicTrackingMatch(inquiry, trackingId, phone, fullName));
        if (!match) return response({ success: false, error: 'Inquiry not found' }, 404);
        return response({ success: true, inquiry: match });
      }

      if (!adminUid) return response({ success: false, error: 'Unauthorized' }, 401);
      return response({ success: true, inquiries: await listInquiries(databaseUrl, accessToken) });
    }

    if (method === 'PUT' || method === 'PATCH') {
      const payload = await request.json();
      const id = sanitizeText(payload?.id, 100);
      if (!id) return response({ success: false, error: 'Missing inquiry id' }, 400);
      const current = await firebaseRequest(databaseUrl, accessToken, `patient_inquiries/${encodeURIComponent(id)}`);
      if (!current) return response({ success: false, error: 'Inquiry not found' }, 404);

      const adminUid = await getAdminUid(request, env);
      if (!adminUid) {
        if (!payload.publicAction) return response({ success: false, error: 'Unauthorized' }, 401);
        const trackingMatches = String(current.trackingId || current.id || '').toLowerCase() === String(payload.trackingId || '').toLowerCase();
        const phoneMatches = String(current.phone || '').replace(/[^0-9]/g, '') === String(payload.phone || '').replace(/[^0-9]/g, '');
        if (!trackingMatches || !phoneMatches) return response({ success: false, error: 'Unauthorized' }, 401);
        const updated = {
          ...current,
          messages: Array.isArray(payload.messages) ? payload.messages.slice(-50) : current.messages,
          patientReview: payload.patientReview || current.patientReview
        };
        await firebaseRequest(databaseUrl, accessToken, `patient_inquiries/${encodeURIComponent(id)}`, 'PUT', updated);
        return response({ success: true, inquiry: updated });
      }

      const updated = { ...current, ...payload, id: current.id || id };
      await firebaseRequest(databaseUrl, accessToken, `patient_inquiries/${encodeURIComponent(id)}`, 'PUT', updated);
      return response({ success: true, inquiry: updated });
    }

    if (method === 'DELETE') {
      const adminUid = await getAdminUid(request, env);
      if (!adminUid) return response({ success: false, error: 'Unauthorized' }, 401);
      const url = new URL(request.url);
      const id = sanitizeText(url.searchParams.get('id'), 100);
      if (!id) return response({ success: false, error: 'Missing inquiry id' }, 400);
      await firebaseRequest(databaseUrl, accessToken, `patient_inquiries/${encodeURIComponent(id)}`, 'DELETE');
      return response({ success: true });
    }

    return response({ success: false, error: 'Method not allowed' }, 405);
  } catch (error) {
    return response({ success: false, error: error?.message || 'Server error' }, 500);
  }
}
