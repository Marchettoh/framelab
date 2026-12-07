# Diego, l'assistente di Marco (chat IA del sito)

Chat in basso a destra su home, prezzi, fondatori e pagine prodotto. Risponde con **Claude Haiku 5.5** (`claude-haiku-5-5`) usando solo le informazioni in `knowledge.js`, e quando serve prepara un messaggio WhatsApp per Marco.

- Sito: `assets/js/assistente.js` + `assistente.css` (nessuna libreria, CSP invariata a parte `connect-src` verso la funzione).
- Server: funzione Firebase `assistente` (2nd gen, `europe-west1`, progetto `framelab-admin`). URL: `https://europe-west1-framelab-admin.cloudfunctions.net/assistente`.
- Chiave Anthropic solo in Secret Manager (`ANTHROPIC_API_KEY`), mai nel sito.
- Limiti: 30 messaggi/ora per visitatore (IP in hash), 1.500 messaggi/giorno per tutto il sito, max 3 istanze, risposte max 700 token. Accettate solo richieste da www.framelabweb.it, framelabweb.it e localhost.
- Nessuna conversazione salvata sul server. Contatori in Firestore `assistant_limits` con campo `expireAt` (attivare la TTL su quel campo per cancellarli da soli).
- Costo stimato: circa 0,1 centesimi a messaggio (Haiku 5.5: 0,10 $ input / 0,50 $ output per milione di token, prompt in cache).

## Prima pubblicazione (una volta sola)
1. **Chiave Anthropic**: su https://platform.claude.com > API keys crea una chiave "framelab-sito". In Billing imposta un limite di spesa mensile (es. 10 $).
2. **Piano Blaze** su Firebase per `framelab-admin` (serve per le Functions; la quota gratuita copre questo uso). Imposta un avviso di budget, es. 5 €.
3. Dal PC, in questa cartella:
   ```
   npm install
   firebase functions:secrets:set ANTHROPIC_API_KEY --project framelab-admin
   npm run deploy
   ```
   (al secondo comando incolli la chiave: non viene mostrata).
4. Prova: apri il sito in locale (`http://localhost`) o dopo il merge e fai una domanda.
5. Solo dopo che la funzione risponde, si unisce la PR del sito.

## Aggiornare prezzi o prodotti
Modifica `knowledge.js` e rilancia `npm run deploy`. Il sito non va ripubblicato.

## Test e anteprima
- `npm test`: test delle regole su messaggi e riga WhatsApp.
- `anteprima/crea-anteprima.sh <cartella>`: copia del sito con risposte di esempio (nessuna chiamata all'IA).
