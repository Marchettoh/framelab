# TurboMastin – tolto temporaneamente dal sito (3/12/2026)

Su richiesta del titolare, TurboMastin è stato tolto dalla home finché non si decide di rimetterlo.
Questa cartella inizia con `_`, quindi GitHub Pages non la pubblica.

## Cosa è stato tolto
- **Card nella vetrina "Prodotti e lavori"** (`index.html`): copia esatta in `card-index.html`
  (aveva `id="lavori"`).
- **Frase nella card servizio "Siti Web"** (`index.html`), subito dopo "...aree riservate e gestione contenuti.":
  ```html
   Come <a href="#lavori" class="text-link">TurboMastin</a>, il sito statico dell'officina di San Pietro in Cariano.
  ```
- **Stili** (`styles.css`): le due regole `.work-media--turbomastin` e `.pc-visual--turbomastin`, in `stili.css`.
- **Immagini**: `turbomastin-logo.svg` e `turbomastin-mobile.jpg`, spostate qui da `assets/img/`.

## Altre modifiche fatte per non lasciare buchi nella griglia
- La card larga di Kairo è stata spostata prima di Cashflow.
- La card viola "Il prossimo progetto può essere il tuo." ha la classe `product-card--cta-half`
  e su desktop sta accanto a Cashflow invece di occupare tutta la riga.

## Per rimetterlo
1. Riportare le due immagini in `assets/img/`.
2. Incollare le due regole di `stili.css` in `styles.css` (vicino alle altre `.work-media--*` e `.pc-visual--*`).
3. Reinserire la frase nella card "Siti Web".
4. Reinserire `card-index.html` nella `product-grid`, togliere `product-card--cta-half` dalla card viola
   e, se si vuole, rimettere Kairo dopo TurboMastin come prima.
