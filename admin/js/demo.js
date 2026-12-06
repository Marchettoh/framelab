// Sample data for local trial mode only (never used with Firebase). Names are fictional examples.
import * as db from './db.js';
import * as M from './model.js';
import { today, addDays, addMonths } from './ui.js';

export async function seedDemo() {
  const t = today();
  const c1 = await db.save('clients', { name: 'Esempio Ristorante Srl', kind: 'azienda', status: 'attivo', contact: 'Mario Esempio', email: 'info@esempio-ristorante.it', phone: '045 000 0001', city: 'Verona', province: 'VR', vat: '00000000001', source: 'passaparola', notes: 'Cliente di prova creato dalla modalità demo.' });
  const c2 = await db.save('clients', { name: 'Studio Esempio Associati', kind: 'professionista', status: 'attivo', contact: 'Giulia Prova', email: 'studio@esempio.it', phone: '045 000 0002', city: 'Verona', province: 'VR', source: 'sito' });
  const c3 = await db.save('clients', { name: 'Officina Demo', kind: 'azienda', status: 'lead', contact: 'Luca Demo', phone: '045 000 0003', city: 'Villafranca di Verona', province: 'VR', source: 'whatsapp' });

  const q1 = await db.save('quotes', { number: M.nextNumber('quotes', 'PREV'), clientId: c1.id, title: 'Sito con prenotazioni online', kind: 'Sito web', date: addDays(t, -40), validUntil: addDays(t, -10), status: 'accettato', items: [{ desc: 'Sito Pro (prenotazioni, catalogo o multilingua)', qty: 1, price: 1800 }, { desc: 'Testi (copywriting) per pagina', qty: 4, price: 60 }], discount: 0, vatRate: 22, paymentTerms: M.settings().paymentTerms, notes: M.settings().quoteNotes });
  await db.save('quotes', { number: M.nextNumber('quotes', 'PREV'), clientId: c3.id, title: 'Sito vetrina officina', kind: 'Sito web', date: addDays(t, -6), validUntil: addDays(t, 24), status: 'inviato', items: [{ desc: 'Sito Start (fino a 3 pagine, 2 giri di modifiche)', qty: 1, price: 800 }, { desc: 'Pagina aggiuntiva', qty: 1, price: 120 }], discount: 0, vatRate: 22, paymentTerms: M.settings().paymentTerms, notes: '' });
  await db.save('quotes', { number: M.nextNumber('quotes', 'PREV'), clientId: c2.id, title: 'Gestionale pratiche', kind: 'Sito + gestionale', date: t, validUntil: addDays(t, 30), status: 'bozza', items: [{ desc: 'Sito + gestionale su misura (da)', qty: 1, price: 2000 }], discount: 0, vatRate: 22, paymentTerms: M.settings().paymentTerms, notes: '' });

  const p1 = await M.projectFromQuote(db.get('quotes', q1.id));
  const tr = p1.tranches;
  tr[0].paid = true;
  tr[1].dueDate = addDays(t, 9);
  tr[2].dueDate = addDays(t, 25);
  await db.save('projects', { ...p1, status: 'in-corso', progress: 55, startDate: addDays(t, -30), dueDate: addDays(t, 25), tranches: tr,
    tasks: [{ text: 'Raccolta materiali e foto', done: true }, { text: 'Bozza grafica home', done: true }, { text: 'Sistema prenotazioni', done: false }, { text: 'Test su telefono', done: false }] });
  const p2 = await db.save('projects', { title: 'Sito studio professionale', clientId: c2.id, kind: 'Sito web', status: 'consegnato', progress: 100, startDate: addDays(t, -150), dueDate: addDays(t, -100), amount: 1200, url: 'www.esempio.it', tranches: [], tasks: [] });

  const inv = async (clientId, description, amount, date, status, paidDate) => db.save('invoices', { number: M.nextNumber('invoices', 'FT', date), clientId, description, amount, vatRate: 22, date, dueDate: addDays(date, 30), status, paidDate: paidDate || '', source: 'altro' });
  await inv(c2.id, 'Sito Business: acconto 40%', 480, addMonths(t, -5), 'pagata', addMonths(t, -5));
  await inv(c2.id, 'Sito Business: saldo', 720, addMonths(t, -3), 'pagata', addMonths(t, -3));
  await inv(c2.id, 'Manutenzione Plus 12 mesi', 720, addMonths(t, -3), 'pagata', addDays(addMonths(t, -3), 12));
  await inv(c1.id, 'Sito con prenotazioni: acconto 40%', 816, addDays(t, -28), 'pagata', addDays(t, -20));
  await inv(c3.id, 'Consulenza iniziale', 90, addDays(t, -45), 'emessa');

  await db.save('maintenances', { clientId: c2.id, projectId: p2.id, plan: 'plus', status: 'attivo', billing: 'annuale', startDate: addMonths(t, -3), minMonths: 12, siteUrl: 'https://www.esempio.it', domain: 'esempio.it', domainExpiry: addDays(t, 40), hosting: 'GitHub Pages',
    logs: [{ id: 'l1', date: addDays(t, -3), minutes: 45, desc: 'Aggiornati orari e foto del team' }, { id: 'l2', date: t, minutes: 30, desc: 'Nuova pagina servizi' }] });
  await db.save('deadlines', { title: 'Appuntamento con il commercialista', date: addDays(t, 12), kind: 'Fiscale', done: false });
  const exp = (description, amount, date, category, supplier) => db.save('expenses', { description, amount, date, category, supplier, notes: '' });
  await exp('Abbonamento software di design', 15, addDays(t, -5), 'software', 'Fornitore di esempio');
  await exp('Rinnovo domini clienti', 48, addDays(t, -18), 'hosting', 'Registrar di esempio');
  await exp('Monitor per lo studio', 230, addDays(t, -40), 'hardware', 'Negozio di esempio');
  await exp('Commercialista, trimestre', 180, addDays(t, -25), 'commercialista', 'Studio di esempio');
  await db.save('deadlines', { title: 'Call di avvio con Officina Demo', date: addDays(t, 3), kind: 'Appuntamento', clientId: c3.id, done: false });
  const pr = (name, sector, offer, status, maps, extra = {}) => db.save('prospects', { name, sector, offer, status, maps, ...extra });
  await pr('Pizzeria Esempio', 'Pizzeria', 'Nexogo', 'da-contattare', 'Via Esempio 1, Verona');
  await pr('Bar Demo', 'Bar', 'Sito web', 'contattato', 'Piazza Prova 3, Verona', { phone: '045 000 0004', notes: 'Richiamare lunedì.' });
  await pr('Salone Prova', 'Parrucchiere', 'Agendly', 'interessato', 'Corso Demo 12, San Bonifacio');
  await pr('Trattoria di Esempio', 'Ristorante', 'FoodCost', 'da-contattare', '');
}
