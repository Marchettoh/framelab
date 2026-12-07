// "L'assistente di Marco": chat endpoint for www.framelabweb.it.
// Firebase Cloud Functions (2nd gen) in project framelab-admin, region europe-west1.
// The Anthropic API key lives in Secret Manager (ANTHROPIC_API_KEY), never in the site.
// No conversation is stored: only hourly/daily counters for rate limiting (hashed IP).

import { createHash } from 'node:crypto';
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import Anthropic from '@anthropic-ai/sdk';
import { SYSTEM_PROMPT } from './knowledge.js';
import { parseRequest, splitReply } from './lib.js';

const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');

const MODEL = 'claude-haiku-5-5';
const ALLOWED_ORIGINS = new Set([
  'https://www.framelabweb.it',
  'https://framelabweb.it',
]);
const PER_IP_PER_HOUR = 30;   // messages per visitor per hour
const GLOBAL_PER_DAY = 1500;  // messages per day for the whole site (spending cap)

initializeApp();
const db = getFirestore();

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

// Returns null when allowed, or a short Italian message when a limit is reached.
async function checkLimits(ip) {
  const now = new Date();
  const hourKey = now.toISOString().slice(0, 13).replace(/[-T]/g, '');
  const dayKey = hourKey.slice(0, 8);
  const ipHash = createHash('sha256').update('fl-assistente:' + ip).digest('hex').slice(0, 24);
  const ipRef = db.collection('assistant_limits').doc(`ip_${ipHash}_${hourKey}`);
  const dayRef = db.collection('assistant_limits').doc(`day_${dayKey}`);
  const expireAt = Timestamp.fromMillis(now.getTime() + 2 * 24 * 3600 * 1000);

  return db.runTransaction(async (tx) => {
    const [ipSnap, daySnap] = await Promise.all([tx.get(ipRef), tx.get(dayRef)]);
    const ipCount = ipSnap.exists ? ipSnap.get('count') : 0;
    const dayCount = daySnap.exists ? daySnap.get('count') : 0;
    if (dayCount >= GLOBAL_PER_DAY) return 'day';
    if (ipCount >= PER_IP_PER_HOUR) return 'ip';
    tx.set(ipRef, { count: FieldValue.increment(1), expireAt }, { merge: true });
    tx.set(dayRef, { count: FieldValue.increment(1), expireAt }, { merge: true });
    return null;
  });
}

export const assistente = onRequest(
  {
    region: 'europe-west1',
    secrets: [ANTHROPIC_API_KEY],
    maxInstances: 3,
    concurrency: 40,
    memory: '256MiB',
    timeoutSeconds: 30,
  },
  async (req, res) => {
    const origin = req.get('origin');
    if (!isAllowedOrigin(origin)) {
      res.status(403).json({ error: 'origin' });
      return;
    }
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Vary', 'Origin');
    if (req.method === 'OPTIONS') {
      res.set('Access-Control-Allow-Methods', 'POST');
      res.set('Access-Control-Allow-Headers', 'Content-Type');
      res.set('Access-Control-Max-Age', '86400');
      res.status(204).send('');
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'method' });
      return;
    }

    const parsed = parseRequest(req.body);
    if (parsed.error) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    let limited;
    try {
      limited = await checkLimits(req.ip || 'unknown');
    } catch (err) {
      logger.error('limits', err);
      res.status(503).json({ error: 'busy' });
      return;
    }
    if (limited) {
      res.status(429).json({ error: limited });
      return;
    }

    try {
      const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY.value(), maxRetries: 1, timeout: 20000 });
      const response = await client.messages.create({
        model: MODEL,
        max_tokens: 700,
        thinking: { type: 'disabled' },
        output_config: { effort: 'low' },
        system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
        messages: parsed.messages,
      });
      if (response.stop_reason === 'refusal') {
        res.json({ reply: 'Su questo non posso aiutarti. Se hai domande su siti, gestionali o prodotti di Frame Lab, chiedi pure.', whatsapp: null });
        return;
      }
      const text = response.content
        .filter((b) => b.type === 'text')
        .map((b) => b.text)
        .join('\n');
      res.json(splitReply(text));
    } catch (err) {
      if (err instanceof Anthropic.RateLimitError) {
        logger.warn('anthropic rate limit');
        res.status(429).json({ error: 'busy' });
      } else if (err instanceof Anthropic.APIError) {
        logger.error('anthropic', err.status, err.message);
        res.status(502).json({ error: 'upstream' });
      } else {
        logger.error('unexpected', err);
        res.status(500).json({ error: 'internal' });
      }
    }
  },
);
