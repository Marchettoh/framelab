# Area riservata (gestionale) - /admin/

Gestionale interno di Frame Lab: clienti, preventivi, lavori, manutenzioni, fatture e incassi, scadenze, impostazioni.
Si apre da **www.framelabweb.it/admin/** oppure cliccando il badge **"Verona"** (pallino verde) in cima alla home.

## Come funziona

- Frontend: HTML, CSS e JavaScript vanilla in `admin/` (moduli ES, nessuna dipendenza, nessuna build), stessa grafica del sito.
- Login: **Firebase Authentication** (email e password), chiamato via REST: nessuno script esterno, la CSP resta `script-src 'self'`.
- Dati: **Cloud Firestore**, via REST. Le regole in `admin/firestore.rules` lasciano leggere e scrivere **solo** gli utenti il cui UID è nella collezione `admins`. Senza quella riga, anche con email e password valide, non si vede niente.
- La configurazione in `admin/js/config.js` (apiKey e projectId) **non è segreta**: identifica solo il progetto. La protezione vera sono le regole.
- Pagina esclusa dai motori di ricerca (`noindex` e `Disallow: /admin/` in robots.txt).

## Collegare Firebase (una volta sola, circa 10 minuti)

1. **Progetto**: su https://console.firebase.google.com crea un progetto (es. `framelab-admin`) o usane uno esistente. Piano gratuito Spark sufficiente.
2. **App web**: Impostazioni progetto → Le tue app → aggiungi app Web. Copia `apiKey` e `projectId` in `admin/js/config.js`.
3. **Authentication** → Metodo di accesso → attiva **Email/password**. Poi Utenti → **Aggiungi utente** con la tua email e una password lunga.
   Consigliato: Authentication → Impostazioni → Azioni utente → **disattiva "Abilita creazione"** (così nessuno può registrarsi da solo).
4. **Firestore Database** → Crea database (modalità produzione, regione `eur3` o `europe-west`).
   - Scheda **Regole**: incolla il contenuto di `admin/firestore.rules` e pubblica.
   - Scheda **Dati**: crea la collezione `admins` con un documento il cui **ID è l'UID** del tuo utente (lo trovi in Authentication → Utenti). Un campo qualsiasi, es. `email: info@framelabweb.it`.
5. Consigliato: Google Cloud Console → API e servizi → Credenziali → chiave API del browser → restrizione **Referrer HTTP** a `https://www.framelabweb.it/*`, `https://framelabweb.it/*` e `http://localhost:*/*`.
   Funziona perché `admin/index.html` usa `<meta name="referrer" content="strict-origin">`: alle API di Google arriva solo l'indirizzo del sito, mai il percorso. Con `no-referrer` la chiave ristretta bloccherebbe il login.

Fatto questo, il login in `/admin/` funziona e i dati si salvano su Firestore.

## Modalità prova

Finché `config.js` è vuoto, aprendo `/admin/` da **localhost** compare "Entra in prova": dati salvati solo nel browser, utile per provare il gestionale. Online, senza configurazione, la pagina mostra solo l'avviso "Area non ancora collegata".

## Cose da sapere

- **Fatture**: è un registro per seguire numeri, scadenze e incassi. La fattura elettronica va emessa e inviata allo SdI con il software di fatturazione.
- **Preventivi**: "Anteprima e PDF" apre il documento impaginato; "Stampa o salva PDF" usa la stampa del browser (scegli "Salva come PDF"). P.IVA, PEC e IBAN dello studio si inseriscono in Impostazioni: finché mancano, sul PDF compare un avviso rosso.
- **Listino** precaricato con i prezzi approvati il 2026-12-01 (senza IVA, regime forfettario), modificabile in Impostazioni. Dal 2026-12-03 include le landing (490 €, landing + annunci 890 € di avvio, gestione annunci 290 €/mese): chi aveva già salvato il listino le trova aggiunte in fondo una sola volta.
- **Regime fiscale** in Impostazioni: forfettario di default (niente IVA, dicitura "art. 1, commi 54-89, Legge 190/2014" sul PDF, marca da bollo da 2 € sopra 77,47 € addebitabile al cliente). Si può passare all'ordinario: vale per i nuovi documenti, quelli vecchi restano col loro regime.
- **Copia di sicurezza**: Impostazioni → "Scarica i dati" salva tutto in un file JSON; "Importa da file" lo ripristina.
- Sessione: senza "Ricordami" si chiude con la scheda del browser.

## Collegamento con Agendly

In **Impostazioni → Collega Agendly** si entra con l'account di Agendly (progetto Firebase separato `agendly-372bf`, sempre via REST). Da quel momento:

- **Nuovo impegno** (Panoramica, scheda cliente, lavoro, manutenzione, Scadenze) crea la voce direttamente in Agendly, categoria "lavoro", con notifica push: la invia la Cloud Function dei promemoria di Agendly.
- Si sceglie dove vanno i nuovi impegni: agenda personale o uno spazio di Agendly (in uno spazio Lavoro l'impegno è assegnato a sé, visibilità "assegnati").
- Gli impegni di Agendly compaiono in **Scadenze** e **Panoramica**; quelli creati dal gestionale restano legati al cliente (collezione `appointments`) e compaiono nella sua scheda.
- Ogni scadenza automatica (consegne, rate, rinnovi, domini) ha il pulsante **→ Agendly** per trasformarla in promemoria.
- Valgono le regole di Agendly: il gestionale può fare solo ciò che quell'account può fare nell'app.
- Se in Agendly entri con Google, "Crea una password" invia l'email per aggiungere una password allo stesso account.
- La sessione di Agendly resta salvata in questo browser finché non premi "Scollega".

## Conti e imposte

- Pagina **06 Conti e imposte**: entrate (fatture pagate, principio di cassa), uscite (nuova collezione `expenses`), grafico mese per mese, uscite per categoria, netto stimato e percentuale da accantonare.
- Stima delle imposte del regime forfettario: incassi × coefficiente (67% software) meno contributi INPS versati, aliquota 5% (primi 5 anni) o 15%; contributi Gestione Separata 26,07% (24% con la spunta "Sono anche dipendente", attiva di default; aliquote INPS 2026) oppure artigiani/commercianti (minimale e aliquota da inserire, riduzione 35%).
- Calendario F24 con codici: imposta 1792/1790/1791 (30 giugno, 30 novembre, metodo storico, soglie 51,65 € e 257,52 €), INPS saldo e acconti, bollo fatture elettroniche 2521-2524. Le date di sabato/domenica slittano al lunedì. "Segna pagato" registra l'F24 tra le uscite. Gli F24 compaiono anche in Scadenze.
- Tutti i parametri sono modificabili da "Parametri fiscali". Sono stime da far verificare al commercialista.
- **Regole Firestore**: la collezione `expenses` è nuova, quindi va ripubblicato `admin/firestore.rules` (Firebase console > Firestore > Regole).

## Stile e materiali del lavoro

- Nella scheda di ogni lavoro: **Stile e palette** (fino a 3 proposte da 10 palette pronte o personalizzate, anteprima del sito su computer e telefono con i colori scelti, stile dei titoli, "Scelta dal cliente") e **Materiali dal cliente** (checklist per gruppi con stato Da chiedere / Richiesto / Ricevuto / Non serve, note, voci extra, richiesta da copiare o inviare su WhatsApp o email).
- **Presentazione per il cliente** (`#/lavori/{id}/presentazione`): copertina, proposte con anteprima e codici colore, elenco dei materiali mancanti; si stampa o si salva in PDF.
- I dati stanno nel campo `brief` del documento del lavoro: nessuna nuova collezione, le regole Firestore non cambiano.

## Contratto dal preventivo

- Su un preventivo **accettato** compare "Crea il contratto": si scelgono le condizioni (consegna, giri di modifiche, garanzia, penale, recesso, NDA, allegato privacy, manutenzione) e si apre il contratto in `#/preventivi/{id}/contratto`, da stampare o salvare in PDF.
- Il testo parte dalle bozze in `contratti/` (sito web, manutenzione, art. 28 GDPR), adattato al forfettario e ai dati di Impostazioni (titolare, P.IVA, C.F., PEC, IBAN, REA). Con un cliente privato cambia le clausole da consumatore.
- Stati: bozza, inviato, firmato (data, modo di firma, dove si trova il file). Il contratto è salvato nel campo `contract` del preventivo: le regole Firestore non cambiano.
- **Da far rivedere a un avvocato prima dell'uso.**

## Potenziali clienti

- Sezione `#/potenziali` (menu 02): elenco delle attività da contattare con nome, posizione su Google Maps (link incollato da Maps oppure indirizzo scritto a mano, il pulsante "Maps" lo cerca), ramo (con suggerimenti), prodotto da proporre, stato (Da contattare, Contattato, Interessato, Diventato cliente, Non interessato), telefono e note facoltativi.
- "Diventa cliente" apre la scheda nuovo cliente già compilata (nome, telefono, indirizzo, note con ramo e prodotto) e collega il potenziale al cliente creato.
- **Regole Firestore**: la collezione `prospects` è nuova, quindi va ripubblicato `admin/firestore.rules` (Firebase console > Firestore > Regole). Finché non lo fai il resto del gestionale funziona e la sezione mostra un avviso.

## Domande e risposte, appunti e riunioni (scheda cliente)

- Nella scheda di ogni cliente, sotto i numeri, ci sono due riquadri per arrivare alle riunioni preparato.
- **Domande e risposte**: ogni riga ha la domanda a sinistra e la risposta a fianco, da scrivere direttamente (si salva quando esci dal campo). Le domande sono raggruppate per argomento, con il conteggio delle risposte e la barra di avanzamento. La stellina segna le domande importanti. Filtri: Tutte, Da chiedere, Con risposta, Importanti.
- Si aggiungono una alla volta (con argomento), con **Incolla un elenco** (una per riga; una riga che finisce con i due punti, es. "Consegne:", diventa l'argomento) oppure con **Usa un modello**. Le domande già presenti non vengono duplicate.
- **Modelli di domande** (Impostazioni): elenchi riutilizzabili per tutti i clienti. Di partenza: Primo incontro sito web, Gestionale o web app su misura, Landing e annunci, Prima della consegna. Si creano, modificano ed eliminano lì; "Salva come modello" nella scheda cliente trasforma le domande di un cliente in un modello. Sono salvati nelle impostazioni (campo `qTemplates`).
- **Copia domande e risposte** (riepilogo) e **Copia le domande aperte** (messaggio pronto per il cliente, anche su WhatsApp o email).
- **Appunti e riunioni**: prossima riunione (giorno, ora, luogo, obiettivo; compare in Scadenze e Panoramica, "→ Agendly" la mette in agenda) e diario degli appunti (appunto, riunione, telefonata, idea, da fare).
- **Prepara la riunione** (`#/clienti/{id}/riunione`): scheda da stampare o salvare in PDF con obiettivo, contatti, domande aperte con le righe per scrivere, cose già sapute, ultimi appunti.
- **Riunione fatta**: salva nel diario com'è andata con le risposte avute e libera la data. Le domande senza risposta restano.
- I dati del cliente stanno nel campo `notebook` del suo documento e i modelli nelle impostazioni: nessuna nuova collezione, le regole Firestore non cambiano. Tutto è compreso in "Scarica i dati".
