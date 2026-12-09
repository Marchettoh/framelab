// Contract generated from an accepted quote. Draft text to be reviewed by a lawyer.
import * as db from './db.js';
import { settings, quoteTotals, fiscal, PLANS, STAMP_THRESHOLD, STAMP_AMOUNT } from './model.js';
import { esc, eur, fdateLong, today, round2 } from './ui.js';

export const STATUS = [['bozza', 'Bozza', 'muted'], ['inviato', 'Inviato al cliente', 'info'], ['firmato', 'Firmato', 'ok']];
export const SIGN_METHODS = [
  ['digitale', 'Firma digitale (file .p7m o PDF firmato)'],
  ['fea', 'Firma elettronica avanzata con OTP (servizio online)'],
  ['autografa', 'Firma a mano, originale o scansione'],
];

export function nextContractNumber(date = today()) {
  const y = date.slice(0, 4);
  let max = 0;
  for (const q of db.all('quotes')) {
    const m = /^CTR-(\d{4})-(\d+)$/.exec(q.contract?.number || '');
    if (m && m[1] === y) max = Math.max(max, Number(m[2]));
  }
  return `CTR-${y}-${String(max + 1).padStart(3, '0')}`;
}

const hasMaint = (q) => (q.items || []).some((it) => /manutenzion|canone/i.test(it.desc || ''));

export function contractDefaults(q, client = {}) {
  return {
    consumer: client.kind === 'privato',
    deliveryDays: 30,
    materialsDays: 15,
    approvalDays: 7,
    testDays: 10,
    revDesign: 2,
    revTest: 1,
    warrantyDays: 60,
    paymentDays: 15,
    penalty: false,
    penaltyPct: 0.5,
    penaltyMax: 5,
    graceDays: 15,
    recessPct: 20,
    ndaYears: 3,
    noticeDays: 15,
    dpa: true,
    maint: hasMaint(q),
    maintPlan: 'base',
    credit: true,
    sourcePct: 30,
    sourceMaintPct: 15,
    place: 'Verona',
  };
}

export const contractFields = () => [
  { k: 'consumer', label: 'Il cliente è un privato senza P.IVA (consumatore)', type: 'checkbox', full: true, help: 'Cambia le clausole: interessi legali, niente limiti di responsabilità, foro del cliente, recesso di 14 giorni.' },
  { k: 'deliveryDays', label: 'Consegna per il collaudo (giorni lavorativi)', type: 'number', min: 1, required: true },
  { k: 'materialsDays', label: 'Il cliente consegna i materiali entro (giorni)', type: 'number', min: 1, required: true },
  { k: 'approvalDays', label: 'Il cliente approva entro (giorni lavorativi)', type: 'number', min: 1, required: true },
  { k: 'testDays', label: 'Durata del collaudo (giorni lavorativi)', type: 'number', min: 1, required: true },
  { k: 'revDesign', label: 'Giri di modifiche sulla grafica', type: 'number', min: 0, required: true },
  { k: 'revTest', label: 'Giri di modifiche in collaudo', type: 'number', min: 0, required: true },
  { k: 'warrantyDays', label: 'Garanzia dopo la consegna (giorni)', type: 'number', min: 0, required: true },
  { k: 'paymentDays', label: 'Pagamento fatture entro (giorni)', type: 'number', min: 0, required: true },
  { k: 'penalty', label: 'Prevedi una penale per i ritardi di Frame Lab', type: 'checkbox', full: true },
  { k: 'penaltyPct', label: 'Penale per settimana di ritardo (%)', type: 'number', min: 0, max: 10, step: '0.1' },
  { k: 'penaltyMax', label: 'Tetto massimo della penale (%)', type: 'number', min: 0, max: 20, step: '0.5' },
  { k: 'graceDays', label: 'Tolleranza prima della penale (giorni lavorativi)', type: 'number', min: 0 },
  { k: 'recessPct', label: 'Indennizzo se il cliente recede (% delle attività non svolte)', type: 'number', min: 0, max: 100 },
  { k: 'noticeDays', label: 'Preavviso per recesso e sospensioni (giorni)', type: 'number', min: 1, required: true },
  { k: 'ndaYears', label: 'Riservatezza dopo la fine del contratto (anni)', type: 'number', min: 1, required: true },
  { k: 'dpa', label: 'Allega l\'accordo sul trattamento dei dati (moduli, hosting, dati dei clienti del cliente)', type: 'checkbox', full: true },
  { k: 'maint', label: 'Includi la manutenzione dopo la consegna', type: 'checkbox', full: true },
  { k: 'maintPlan', label: 'Piano di manutenzione', type: 'select', required: true, options: [['base', `Base · ${PLANS.base.fee} €/mese`], ['plus', `Plus · ${PLANS.plus.fee} €/mese`]] },
  { k: 'sourcePct', label: 'Cessione di codice sorgente e file di lavoro (% del prezzo del progetto)', type: 'number', min: 0, max: 200, required: true },
  { k: 'sourceMaintPct', label: 'Cessione con almeno 12 mesi di manutenzione pagata (% del prezzo del progetto)', type: 'number', min: 0, max: 200, required: true },
  { k: 'credit', label: 'Scritta "Realizzato da Frame Lab" e uso nel portfolio', type: 'checkbox', full: true },
  { k: 'place', label: 'Luogo di firma', required: true },
];

/* ---------- Document ---------- */
const todo = (label) => `<span class="todo">[${esc(label)}]</span>`;
const val = (v, label) => (v ? esc(v) : todo(label));
const n = (x) => esc(String(x ?? ''));

export function contractDoc(q, client, s = settings()) {
  const c = q.contract || {};
  const P = { ...contractDefaults(q, client), ...(c.params || {}) };
  const t = quoteTotals(q);
  const f = fiscal(q);
  const B2C = Boolean(P.consumer);
  const rate = (s.pricelist || []).find((x) => x.id === 'ora')?.price || 45;
  const split = [20, 80].map((p) => ({ p, amount: round2(t.taxable * p / 100) }));
  const stampLine = f.forf && f.stampCharge ? ` A ogni fattura di importo superiore a ${eur(STAMP_THRESHOLD)} si aggiunge l'imposta di bollo di ${eur(STAMP_AMOUNT)}, a carico del Cliente.` : '';
  const plan = PLANS[P.maintPlan] || PLANS.base;
  const owner = s.owner || '';
  const cAddr = [client.address, [client.zip, client.city, client.province && `(${client.province})`].filter(Boolean).join(' ')].filter(Boolean).join(', ');

  const arts = [];
  const art = (title, ...paras) => arts.push({ title, paras: paras.filter(Boolean) });

  art('Oggetto e servizi inclusi',
    `Frame Lab si impegna a realizzare per il Cliente quanto descritto nell'<b>Allegato A</b> (offerta n. ${n(q.number)} del ${fdateLong(q.date)}, "${n(q.title)}"), con lavoro prevalentemente proprio e con organizzazione autonoma, ai sensi degli artt. 2222 e seguenti del Codice Civile.`,
    'Sono comprese solo le attività elencate nell\'Allegato A. Ciò che non vi è indicato (ad esempio testi, fotografie, traduzioni, SEO continuativa, pubblicità, integrazioni con software di terzi, contenuti oltre quanto previsto) è escluso e, se richiesto, sarà oggetto di un preventivo separato.',
    `Fanno parte del Contratto: Allegato A (offerta)${P.dpa ? ', Allegato B (accordo sul trattamento dei dati personali)' : ''}${P.maint ? `, Allegato ${P.dpa ? 'C' : 'B'} (manutenzione e assistenza)` : ''}. In caso di contrasto prevale il testo del Contratto, poi l'Allegato A, poi gli altri allegati.`);

  art('Accessi, materiali e approvazioni',
    `Il Cliente fornisce testi, immagini, logo, dati aziendali e gli accessi necessari (dominio, caselle e-mail, profili Google e social, sito attuale) entro <b>${n(P.materialsDays)} giorni</b> dalla firma, e risponde alle richieste di approvazione entro <b>${n(P.approvalDays)} giorni lavorativi</b>, tramite un referente unico con potere di decidere.`,
    `Il lavoro procede per fasi: raccolta dei materiali, proposta grafica, sviluppo su un ambiente di prova, collaudo, pubblicazione. Sono compresi <b>${n(P.revDesign)}</b> giri di modifiche sulla proposta grafica e <b>${n(P.revTest)}</b> in collaudo. Ulteriori modifiche, o modifiche a quanto già approvato, si quotano a parte alla tariffa di ${eur(rate)} l'ora, previo preventivo accettato.`,
    'Il Cliente garantisce di avere tutti i diritti (d\'autore, d\'immagine, di marchio) sui materiali che fornisce e tiene indenne Frame Lab da pretese di terzi su di essi. Resta responsabile della correttezza e liceità dei contenuti pubblicati.',
    'Gli accessi forniti sono usati solo per eseguire il Contratto. Al termine Frame Lab restituisce o cancella quelli non più necessari e il Cliente può cambiarne le password.');

  art('Tempi di consegna e penali',
    `Frame Lab rende disponibile il lavoro per il collaudo entro <b>${n(P.deliveryDays)} giorni lavorativi</b> dal ricevimento di tutti i materiali e dell'acconto. I ritardi del Cliente nel fornire materiali o approvazioni spostano i termini per un periodo almeno pari al ritardo; se superano 60 giorni dopo un sollecito scritto, Frame Lab può sospendere il progetto e fatturare le attività svolte.`,
    P.penalty
      ? `Se il ritardo è imputabile solo a Frame Lab e supera di oltre ${n(P.graceDays)} giorni lavorativi il termine, il Cliente ha diritto a una penale pari allo ${n(P.penaltyPct)}% del corrispettivo per ogni settimana intera di ritardo, fino a un massimo del ${n(P.penaltyMax)}%, da detrarre dal saldo. La penale copre ogni danno da ritardo, salvo dolo o colpa grave.`
      : 'I termini sono indicativi e non essenziali e non sono previste penali, salvo dolo o colpa grave di Frame Lab.');

  art('Collaudo e accettazione',
    `Quando il lavoro è pronto Frame Lab lo comunica per iscritto. Il Cliente ha <b>${n(P.testDays)} giorni lavorativi</b> per verificarlo e segnalare per iscritto i difetti, cioè le differenze rispetto all'Allegato A, che Frame Lab corregge in tempi ragionevoli.`,
    'Il lavoro si intende accettato alla prima di queste date: approvazione scritta del Cliente; fine del periodo di collaudo senza segnalazioni scritte; pubblicazione online richiesta o consentita dal Cliente. Le richieste che non riguardano difetti non impediscono l\'accettazione.');

  art('Compenso, rate e IBAN',
    `Il corrispettivo è di <b>${eur(t.taxable)}</b>${f.forf ? '' : ` più IVA al ${n(f.rate)}%`}, come da Allegato A.`,
    `Si paga in due rate: <b>20%</b> alla firma (${eur(split[0].amount)}) e <b>80%</b> a lavoro finito, all'accettazione e comunque prima della pubblicazione (${eur(split[1].amount)}).${stampLine}`,
    `I pagamenti avvengono con bonifico bancario sull'IBAN ${val(s.iban, 'IBAN da inserire in Impostazioni')} intestato a ${val(owner || s.company, 'titolare')}, entro <b>${n(P.paymentDays)} giorni</b> dalla data della fattura.`,
    'Restano a carico del Cliente i costi di servizi di terzi (dominio, hosting, licenze, servizi e-mail, mappe, font a pagamento), se non inclusi nell\'Allegato A.');

  art('Pagamento puntuale',
    B2C
      ? 'In caso di ritardo nei pagamenti sono dovuti gli interessi legali ai sensi dell\'art. 1284 c.c.'
      : 'In caso di ritardo nei pagamenti decorrono, senza bisogno di messa in mora, gli interessi moratori del D.Lgs. 231/2002, oltre a 40 € per i costi di recupero.',
    `Se il ritardo supera 30 giorni dalla scadenza, Frame Lab può sospendere i lavori e, se il sito è già online e ospitato da Frame Lab, la sua pubblicazione, con preavviso scritto di <b>${n(P.noticeDays)} giorni</b>.`);

  art('Regime fiscale',
    f.forf
      ? `Frame Lab opera in regime forfettario: le fatture sono emesse senza IVA, con la dicitura "${esc(f.note)}"${f.stampCharge ? `, e con l'imposta di bollo di ${eur(STAMP_AMOUNT)} sugli importi superiori a ${eur(STAMP_THRESHOLD)}` : ''}. Le fatture sono elettroniche e inviate tramite il Sistema di Interscambio al codice destinatario o alla PEC del Cliente.`
      : `Gli importi sono indicati al netto dell'IVA, che si applica con l'aliquota di legge (${n(f.rate)}%). Le fatture sono elettroniche e inviate tramite il Sistema di Interscambio.`,
    f.forf ? 'Se Frame Lab dovesse uscire dal regime forfettario, gli importi ancora da fatturare resteranno invariati come imponibile e vi si aggiungerà l\'IVA di legge, previa comunicazione scritta al Cliente.' : '');

  art('Durata dei servizi',
    `Il Contratto vale dalla firma fino all'accettazione del lavoro e alla fine del periodo di garanzia.${P.maint ? ` La manutenzione (Allegato ${P.dpa ? 'C' : 'B'}) parte dalla pubblicazione, dura almeno 12 mesi e si rinnova di anno in anno, salvo disdetta scritta almeno 60 giorni prima della scadenza.` : ' Hosting e manutenzione dopo la pubblicazione non sono compresi e si regolano con un accordo separato.'}`);

  art('Garanzia',
    `Per <b>${n(P.warrantyDays)} giorni</b> dall'accettazione Frame Lab corregge gratis i malfunzionamenti dovuti a errori del proprio codice, segnalati per iscritto. Il lavoro è garantito sulle ultime versioni stabili dei principali browser (Chrome, Safari, Firefox, Edge) su computer e smartphone.`,
    'La garanzia non copre modifiche fatte dal Cliente o da terzi, aggiornamenti successivi di browser, sistemi o servizi esterni, uso non conforme, problemi di hosting non gestito da Frame Lab.',
    B2C ? 'Restano in ogni caso salve, e si aggiungono a quanto sopra, le garanzie legali di conformità previste dal Codice del Consumo per i contenuti e servizi digitali.' : '');

  art('Responsabilità',
    B2C
      ? 'Frame Lab risponde dei danni causati da proprio inadempimento secondo la legge. Non garantisce risultati commerciali, posizionamenti sui motori di ricerca o volumi di traffico, che dipendono da fattori esterni.'
      : 'Frame Lab risponde solo dei danni diretti e prevedibili causati da proprio inadempimento. Salvo dolo o colpa grave (art. 1229 c.c.), la sua responsabilità complessiva non supera l\'importo pagato dal Cliente per il Contratto, ed è esclusa per mancato guadagno, perdita di clienti, danni d\'immagine, perdita di dati non dovuta a sua colpa.',
    B2C ? '' : 'Frame Lab non garantisce risultati commerciali, posizionamenti sui motori di ricerca o volumi di traffico e non risponde di disservizi, modifiche o aumenti di prezzo dei fornitori terzi (registrar, hosting, piattaforme esterne).');

  art('Proprietà intellettuale e file sorgente',
    'Frame Lab consegna il lavoro finito e pronto all\'uso: il sito pubblicato e funzionante e, se previsti, il logo in PNG, SVG e PDF in versione chiara e scura e le grafiche esportate nei formati concordati.',
    'Al pagamento integrale il Cliente può usare liberamente il lavoro finito per la propria attività, senza limiti di tempo, e diventa titolare dei diritti di utilizzazione economica del logo, delle grafiche e dei testi realizzati apposta per lui. Fino ad allora ha solo un diritto d\'uso provvisorio, che cessa in caso di mancato pagamento.',
    'Il codice sorgente e i file di lavoro (progetti grafici modificabili, componenti, modelli, librerie, strumenti e know-how) restano di proprietà di Frame Lab, che può riutilizzarli anche per altri lavori, senza mai riutilizzare marchi, contenuti o dati del Cliente. Sulle parti di codice inserite nel sito il Cliente riceve una licenza d\'uso gratuita, perpetua e non esclusiva, limitata all\'uso del sito. I componenti open source o di terzi restano soggetti alle loro licenze.',
    `Su richiesta scritta del Cliente, Frame Lab cede il codice sorgente e i file di lavoro del progetto con un corrispettivo a parte pari al <b>${n(P.sourcePct)}%</b> del prezzo del progetto${Number(P.sourceMaintPct) < Number(P.sourcePct) ? `, ridotto al <b>${n(P.sourceMaintPct)}%</b> se il Cliente ha pagato a Frame Lab almeno 12 mesi di manutenzione` : ''}. La cessione avviene dopo il pagamento integrale.`,
    'Il dominio è intestato al Cliente. Al pagamento integrale Frame Lab consegna le credenziali dei servizi intestati al Cliente. Se il Cliente cambia fornitore, riceve comunque una copia dei propri contenuti (testi, immagini, dati) e del sito così come è pubblicato.',
    P.credit ? 'Salvo opposizione scritta del Cliente, Frame Lab può inserire nel piè di pagina la scritta "Realizzato da Frame Lab" con link al proprio sito e mostrare il lavoro, il nome e il logo del Cliente nel proprio portfolio, senza rivelare informazioni riservate.' : '');

  art('Riservatezza (NDA)',
    `Le Parti tengono riservate le informazioni dell'altra di cui vengono a conoscenza (dati commerciali, clienti, accessi, progetti) e le usano solo per eseguire il Contratto, per tutta la sua durata e per <b>${n(P.ndaYears)} anni</b> dopo. L'obbligo non riguarda le informazioni già pubbliche o da comunicare per legge o su ordine di un'autorità. Vale anche per collaboratori e subfornitori, che Frame Lab vincola agli stessi obblighi.`);

  art('Dati personali (GDPR)',
    'Ciascuna Parte tratta i dati dei referenti dell\'altra come titolare autonomo, solo per gestire il Contratto, secondo il Regolamento (UE) 2016/679.',
    P.dpa ? 'Per i dati personali che Frame Lab tratta per conto del Cliente (ad esempio quelli raccolti dai moduli del sito o presenti nell\'hosting), il Cliente è titolare e Frame Lab responsabile del trattamento ai sensi dell\'art. 28 GDPR, secondo l\'<b>Allegato B</b>.' : 'Se in futuro Frame Lab dovrà trattare dati personali per conto del Cliente, le Parti firmeranno un accordo ai sensi dell\'art. 28 GDPR.',
    'Informativa privacy, cookie policy e scelte sui cookie del sito restano a carico del Cliente come titolare. Frame Lab può predisporre testi di base, che il Cliente verifica: Frame Lab non presta consulenza legale.');

  art('Recesso e preavviso',
    `Il Cliente può recedere in qualsiasi momento con comunicazione scritta, pagando le attività svolte, le spese sostenute${P.recessPct ? ` e un indennizzo pari al ${n(P.recessPct)}% del corrispettivo delle attività non ancora svolte` : ''}, ai sensi dell'art. 2227 c.c. Gli acconti versati si trattengono fino a concorrenza di tali importi.`,
    `Frame Lab può recedere per giusta causa (ad esempio richieste illecite o mancata collaborazione prolungata) con preavviso scritto di <b>${n(P.noticeDays)} giorni</b>, fatturando le attività svolte.`,
    B2C ? 'Se il Contratto è concluso a distanza o fuori dai locali di Frame Lab, il Cliente consumatore ha inoltre diritto di recedere senza motivo entro 14 giorni dalla firma (artt. 52 e seguenti del Codice del Consumo). Se chiede di iniziare i lavori prima di tale termine e poi recede, paga le attività già svolte.' : '');

  art('Risoluzione',
    'Ciascuna Parte può risolvere il Contratto ai sensi dell\'art. 1456 c.c., con comunicazione scritta, se l\'altra viola gli obblighi su diritti dei materiali, pagamenti (oltre 60 giorni di ritardo) o riservatezza. In caso di risoluzione restano dovuti i corrispettivi delle attività già svolte.');

  art('Comunicazioni',
    `Le comunicazioni importanti (collaudo, contestazioni, recesso, risoluzione, disdetta) si fanno per iscritto via PEC o e-mail agli indirizzi indicati in apertura. Quelle operative possono avvenire anche via e-mail ordinaria, telefono o WhatsApp con i referenti. Ogni Parte comunica subito per iscritto il cambio dei propri recapiti.`);

  art('Modifiche solo per scritto e clausola di salvaguardia',
    'Il Contratto e gli allegati sostituiscono ogni accordo precedente sullo stesso oggetto. Ogni modifica vale solo se concordata per iscritto, anche via e-mail. Il Cliente non può cedere il Contratto senza il consenso scritto di Frame Lab; Frame Lab può avvalersi di collaboratori, restando responsabile del loro operato.',
    'Se una clausola risulta nulla o inefficace, le altre restano valide e le Parti la sostituiscono con una clausola valida il più possibile vicina al loro intento originario.');

  art('Firma',
    'Il Contratto può essere firmato a mano oppure con firma digitale o firma elettronica avanzata, che hanno lo stesso valore della firma autografa (art. 20 del D.Lgs. 82/2005, Codice dell\'Amministrazione Digitale). Ciascuna Parte riceve una copia del documento firmato.');

  art('Legge applicabile e foro',
    'Il Contratto è regolato dalla legge italiana.',
    B2C ? 'Per ogni controversia con il Cliente consumatore è competente il giudice del luogo di residenza o domicilio del Cliente.' : 'Per ogni controversia è competente in via esclusiva il Foro di Verona.');

  const num = (title) => arts.findIndex((a) => a.title === title) + 1;
  const vex = B2C ? [] : [
    `art. ${num('Accessi, materiali e approvazioni')} (garanzie sui materiali)`,
    `art. ${num('Tempi di consegna e penali')} (sospensione e termini${P.penalty ? ', limite della penale' : ' non essenziali'})`,
    `art. ${num('Collaudo e accettazione')} (accettazione tacita)`,
    `art. ${num('Pagamento puntuale')} (sospensione per mancato pagamento)`,
    `art. ${num('Garanzia')} (esclusioni)`,
    `art. ${num('Responsabilità')} (limitazioni di responsabilità)`,
    `art. ${num('Proprietà intellettuale e file sorgente')} (file sorgente e file di lavoro)`,
    `art. ${num('Recesso e preavviso')} (recesso e indennizzo)`,
    `art. ${num('Risoluzione')} (clausola risolutiva espressa)`,
    `art. ${num('Modifiche solo per scritto e clausola di salvaguardia')} (divieto di cessione)`,
    `art. ${num('Legge applicabile e foro')} (foro competente)`,
  ];
  const sign = (who) => `<div><p class="doc-kicker">${who}</p><span class="sign-line"></span></div>`;
  const items = q.items || [];

  return `<article class="doc contract" aria-label="Contratto">
    <header class="doc-head">
      <div class="doc-brand"><svg class="brand-mark" aria-hidden="true"><use href="#fl-mark"/></svg><span class="brand-word">FRAME LAB</span></div>
      <div class="doc-company"><b>Contratto n. ${val(c.number, 'numero')}</b><br>${fdateLong(c.date || today())}<br>rif. offerta ${n(q.number)}</div>
    </header>
    <h1 class="ct-title">Contratto per la realizzazione di ${/sito/i.test(q.kind || '') ? 'un sito web' : 'un progetto digitale'}</h1>
    <section class="ct-parties">
      <p><b>Tra</b> ${val(owner, 'nome del titolare, in Impostazioni')}, titolare della ditta individuale <b>${esc(s.company)}</b>, con sede in ${val(s.address, 'sede')}, C.F. ${val(s.taxCode, 'codice fiscale')}, P.IVA ${val(s.vat, 'P.IVA')}${s.rea ? `, REA ${esc(s.rea)}` : ''}, PEC ${val(s.pec, 'PEC')}, e-mail ${esc(s.email)} (di seguito <b>"Frame Lab"</b>)</p>
      <p><b>e</b> <b>${val(client.name, 'nome del cliente')}</b>, con sede o residenza in ${val(cAddr, 'indirizzo del cliente')}, ${client.vat ? `P.IVA ${esc(client.vat)}, ` : ''}C.F. ${val(client.taxCode || (client.vat && !B2C ? client.vat : ''), 'codice fiscale del cliente')}${!B2C ? `, codice SDI o PEC ${val(client.sdi || client.pec, 'SDI o PEC del cliente')}` : ''}${client.contact ? `, nella persona di ${esc(client.contact)}` : ''}, e-mail ${val(client.email, 'e-mail del cliente')} (di seguito il <b>"Cliente"</b>),</p>
      <p>insieme le <b>"Parti"</b>, si conviene quanto segue.</p>
    </section>
    ${arts.map((a, i) => `<section class="ct-art"><h2><span>Art. ${i + 1}</span> ${esc(a.title)}</h2>${a.paras.map((p, j) => `<p><span class="ct-n">${i + 1}.${j + 1}</span> ${p}</p>`).join('')}</section>`).join('')}
    <p class="ct-place">${esc(P.place)}, ${c.signedDate ? fdateLong(c.signedDate) : '____________________'}</p>
    <footer class="doc-sign">${sign('Frame Lab')}${sign('Il Cliente')}</footer>
    ${vex.length ? `<section class="ct-vex"><h2>Approvazione specifica delle clausole (artt. 1341 e 1342 c.c.)</h2><p>Il Cliente dichiara di aver letto e di approvare specificamente: ${vex.join('; ')}.</p><footer class="doc-sign doc-sign--one">${sign('Il Cliente')}</footer></section>` : ''}

    <section class="ct-annex"><p class="doc-kicker">Allegato A</p><h2>Offerta ${n(q.number)}: ${n(q.title)}</h2>
      <table class="doc-table"><thead><tr><th scope="col">Descrizione</th><th scope="col" class="num">Q.tà</th><th scope="col" class="num">Prezzo</th><th scope="col" class="num">Totale</th></tr></thead>
      <tbody>${items.map((it, i) => `<tr><td>${esc(it.desc).replace(/\n/g, '<br>')}</td><td class="num">${esc(it.qty)}</td><td class="num">${eur(it.price)}</td><td class="num">${eur(t.lines[i])}</td></tr>`).join('')}</tbody></table>
      <div class="doc-totals">${t.discount ? `<div><span>Sconto</span><b>- ${eur(t.discount)}</b></div>` : ''}<div><span>Corrispettivo</span><b>${eur(t.taxable)}</b></div>${f.forf ? '' : `<div><span>IVA ${esc(t.rate)}%</span><b>${eur(t.vat)}</b></div>`}</div>
      ${f.forf ? `<p class="doc-legal">${esc(f.note)}</p>` : ''}
      ${q.notes ? `<p class="ct-small">${esc(q.notes).replace(/\n/g, '<br>')}</p>` : ''}
    </section>
    ${P.dpa ? `<section class="ct-annex"><p class="doc-kicker">Allegato B</p><h2>Accordo sul trattamento dei dati personali (art. 28 GDPR)</h2>
      <ol class="ct-list">
        <li><b>Ruoli.</b> Il Cliente è titolare del trattamento; Frame Lab è responsabile del trattamento per i dati che tratta per suo conto nell'esecuzione del Contratto.</li>
        <li><b>Trattamento.</b> Natura: raccolta tramite il sito, conservazione, consultazione, backup e cancellazione. Finalità: realizzare, ospitare e mantenere il sito. Interessati: utenti e clienti del Cliente che usano moduli, prenotazioni o aree del sito. Dati: dati di contatto e quanto inserito nei moduli. Durata: quella del Contratto e della manutenzione.</li>
        <li><b>Istruzioni.</b> Frame Lab tratta i dati solo su istruzione documentata del Cliente (Contratto, presente accordo, richieste scritte) e lo avvisa se un'istruzione gli sembra contraria alla legge.</li>
        <li><b>Riservatezza e sicurezza.</b> Solo persone autorizzate e vincolate alla riservatezza accedono ai dati. Frame Lab adotta misure adeguate al rischio (art. 32 GDPR), tra cui connessioni cifrate, accessi protetti e backup.</li>
        <li><b>Sub-responsabili.</b> Il Cliente autorizza in generale l'uso di fornitori (hosting, e-mail, servizi cloud), che Frame Lab vincola agli stessi obblighi. Frame Lab comunica in anticipo le aggiunte e il Cliente può opporsi per motivi legittimi. I trasferimenti fuori dallo Spazio Economico Europeo avvengono solo con le garanzie del Capo V del GDPR.</li>
        <li><b>Assistenza e violazioni.</b> Frame Lab assiste il Cliente nelle richieste degli interessati e negli adempimenti degli artt. 32-36 GDPR e lo informa di ogni violazione dei dati entro 48 ore da quando ne viene a conoscenza.</li>
        <li><b>Fine del trattamento e verifiche.</b> Alla fine del Contratto Frame Lab, a scelta del Cliente, restituisce o cancella i dati, salvo obblighi di legge, e mette a disposizione le informazioni necessarie a dimostrare il rispetto dell'art. 28 GDPR.</li>
      </ol></section>` : ''}
    ${P.maint ? `<section class="ct-annex"><p class="doc-kicker">Allegato ${P.dpa ? 'C' : 'B'}</p><h2>Manutenzione e assistenza: piano ${esc(plan.label)}</h2>
      <ol class="ct-list">
        <li><b>Servizi.</b> Hosting con HTTPS, gestione e rinnovo del dominio intestato al Cliente, aggiornamenti tecnici, backup, ${plan.minutes >= 60 ? `${plan.minutes / 60} ore` : `${plan.minutes} minuti`} di piccole modifiche al mese${P.maintPlan === 'plus' ? ', report periodico, assistenza entro 24 ore lavorative, dominio ed e-mail inclusi' : ''}.</li>
        <li><b>Esclusi.</b> Nuove pagine o funzioni, restyling, testi e foto, pubblicità, ripristini dovuti a modifiche del Cliente o di terzi: si quotano a parte a ${eur(rate)} l'ora.</li>
        <li><b>Canone.</b> ${eur(plan.fee)} al mese${f.forf ? ', senza IVA (regime forfettario)' : ' più IVA'}, fatturato in anticipo, pagamento entro ${n(P.paymentDays)} giorni dalla fattura. Frame Lab può aggiornare il canone dal rinnovo successivo con almeno 60 giorni di preavviso.</li>
        <li><b>Durata.</b> Minimo 12 mesi dalla pubblicazione, rinnovo automatico annuale salvo disdetta scritta almeno 60 giorni prima della scadenza.</li>
        <li><b>Uscita.</b> Alla cessazione, se i pagamenti sono in regola, Frame Lab consegna entro 15 giorni lavorativi copia del sito e dei dati, credenziali e codici di trasferimento del dominio.</li>
      </ol></section>` : ''}
    <p class="doc-foot">${esc(s.company)} · ${esc(s.website)} · ${esc(s.email)} · ${esc(s.phone)}</p>
  </article>`;
}
