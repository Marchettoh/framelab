// Solo per l'anteprima locale: risposte di esempio, nessuna chiamata all'IA.
// Si usa con <script src="assistente-demo.js"></script> prima di assistente.js con data-demo.
(function () {
  var R = [
    [/costa|prezz|sito/i, 'Dipende da cosa ti serve. I siti hanno tre pacchetti a prezzo fisso, senza IVA:\n- Start 800 €: fino a 3 pagine, modulo contatti, SEO di base\n- Business 1.200 €: fino a 7 pagine, blog, Google Business e SEO on-page\n- Pro 1.800 €: in più prenotazioni, menu o catalogo, multilingua\n\nPaghi il 20% all\'avvio e l\'80% a lavoro finito. Che attività hai? Così ti dico quale fa per te.', null],
    [/manutenzion/i, 'La manutenzione ha due piani, minimo 12 mesi:\n- Base 30 €/mese: hosting, SSL, backup, aggiornamenti, sicurezza e 30 minuti di modifiche al mese\n- Plus 60 €/mese: in più 2 ore di modifiche, report mensile, assistenza entro 24 ore, dominio ed email inclusi\n\nPagando l\'anno in anticipo risparmi il 10%: Base 324 €, Plus 648 €.', null],
    [/promo|fondator/i, 'Per i preventivi confermati entro il 31 gennaio 2027 il primo anno di manutenzione Base è incluso, vale 360 €. I primi 3 clienti hanno anche il 20% in meno sul sito: Start 640 €, Business 960 €, Pro 1.440 €.\n\nQuanti posti sono ancora liberi te lo conferma Marco. Dettagli su www.framelabweb.it/fondatori/', null],
    [/gestora/i, 'Gestora è il gestionale di Marco per ordini, magazzino e produzione: ogni commessa tracciata fino alla consegna e giacenze allineate con gli ordini. Nel canone ci sono configurazione sui tuoi processi, hosting, backup, aggiornamenti e importazione dei dati. Per il prezzo e una demo sui tuoi processi ti conviene scrivere a Marco.', 'Ciao Marco, vorrei una demo di Gestora per la mia attività.'],
    [/ristorant|pizzer|bar|locale/i, 'Per un ristorante di solito va bene il Business, 1.200 €, se ti basta presentare il locale e il menu. Se vuoi le prenotazioni online o il menu con il catalogo, c\'è il Pro a 1.800 €: un esempio è Kairo, kairo.framelabweb.it.\n\nVuoi che prepari un messaggio per Marco? Dimmi pure come ti chiami.', null],
    [/sono |mi chiamo/i, 'Perfetto, ecco il messaggio pronto: lo invii tu da WhatsApp e Marco ti risponde con una proposta.', 'Ciao Marco, sono Giulia e ho un ristorante a Verona. Mi interessa un sito con il menu e le prenotazioni, possiamo sentirci?']
  ];
  window.FLAssistenteDemo = function (payload) {
    var last = payload.messages[payload.messages.length - 1].content;
    var hit = null;
    for (var i = R.length - 1; i >= 0; i--) if (R[i][0].test(last)) { hit = R[i]; break; }
    var reply = hit ? hit[1] : 'Su questo non ho informazioni certe: te lo conferma Marco. Vuoi scrivergli su WhatsApp?';
    var wa = hit ? hit[2] : 'Ciao Marco, ' + last;
    return new Promise(function (ok) { setTimeout(function () { ok({ reply: reply, whatsapp: wa }); }, 900); });
  };
})();
