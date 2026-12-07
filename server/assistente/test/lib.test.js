import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRequest, splitReply } from '../lib.js';

test('keeps alternating turns and ends on user', () => {
  const r = parseRequest({ messages: [
    { role: 'assistant', content: 'Ciao!' },
    { role: 'user', content: 'Quanto costa un sito?' },
  ] });
  assert.deepEqual(r.messages, [{ role: 'user', content: 'Quanto costa un sito?' }]);
});

test('rejects bad roles and empty lists', () => {
  assert.equal(parseRequest({ messages: [{ role: 'system', content: 'x' }] }).error, 'format');
  assert.equal(parseRequest({}).error, 'messages');
  assert.equal(parseRequest({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }] }).error, 'format');
});

test('truncates long user messages and merges same-role', () => {
  const r = parseRequest({ messages: [
    { role: 'user', content: 'a'.repeat(2000) },
    { role: 'user', content: 'b' },
  ] });
  assert.equal(r.messages.length, 1);
  assert.equal(r.messages[0].content.length, 602);
});

test('extracts the WhatsApp line and strips long dashes', () => {
  const r = splitReply('Perfetto — scrivi a Marco.\n[WHATSAPP] Ciao Marco, ho un bar – mi serve un sito Start.');
  assert.equal(r.reply, 'Perfetto - scrivi a Marco.');
  assert.equal(r.whatsapp, 'Ciao Marco, ho un bar - mi serve un sito Start.');
});

test('no WhatsApp line gives null', () => {
  assert.equal(splitReply('Lo Start costa 800 €.').whatsapp, null);
});
