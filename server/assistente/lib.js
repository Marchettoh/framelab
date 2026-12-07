// Pure helpers (no Firebase/Anthropic imports) so they can be tested locally.

const MAX_TURNS = 12;        // last messages kept from the conversation
const MAX_CHARS = 600;       // per visitor message
const MAX_TOTAL = 6000;      // whole conversation sent by the browser

export function parseRequest(body) {
  const list = body && Array.isArray(body.messages) ? body.messages : null;
  if (!list || list.length === 0) return { error: 'messages' };
  const recent = list.slice(-MAX_TURNS);
  const messages = [];
  let total = 0;
  for (const m of recent) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') {
      return { error: 'format' };
    }
    const content = m.content.trim().slice(0, m.role === 'user' ? MAX_CHARS : 1500);
    if (!content) continue;
    total += content.length;
    // Merge consecutive messages from the same role (the API wants alternating turns).
    const last = messages[messages.length - 1];
    if (last && last.role === m.role) last.content += '\n' + content;
    else messages.push({ role: m.role, content });
  }
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== 'user') return { error: 'format' };
  if (total > MAX_TOTAL) return { error: 'too_long' };
  return { messages };
}

// Splits the model text into the visible reply and the optional WhatsApp draft.
export function splitReply(text) {
  let whatsapp = null;
  const lines = String(text).split('\n');
  const kept = [];
  for (const line of lines) {
    const m = line.match(/^\s*\[WHATSAPP\]\s*(.+)$/i);
    if (m) whatsapp = m[1].trim().slice(0, 500);
    else kept.push(line);
  }
  const clean = (s) => s.replace(/[\u2014\u2013]/g, '-').replace(/\*\*/g, '');
  const reply = clean(kept.join('\n')).replace(/\n{3,}/g, '\n\n').trim();
  return { reply: reply || 'Scrivi pure a Marco su WhatsApp, ti risponde lui.', whatsapp: whatsapp ? clean(whatsapp) : null };
}
