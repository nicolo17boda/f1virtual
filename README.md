# Formula Virtual

Prima versione locale funzionante, in italiano: home, classifiche piloti e costruttori, andamento punti, calendario, dettaglio GP, piloti e scuderie, archivio S1–S12 e Race Control.

## Sito pubblico su GitHub Pages

Indirizzo: **https://nicolo17boda.github.io/f1virtual/**

Il workflow `.github/workflows/pages.yml` verifica il progetto e pubblica il portale a ogni push su `main`. I percorsi di CSS, JavaScript e immagini funzionano anche sotto `/f1virtual/`. La build contiene solo frontend, immagini approvate e `data/public.json`: non include database, password, bozze o audit.

GitHub Pages ospita il **portale pubblico in sola lettura**. Il gestionale Python/SQLite continua a funzionare in locale: Pages non può eseguire il backend. Le modifiche locali non aggiornano il sito online finché non esporti e invii i nuovi dati. Dopo aver pubblicato o corretto un GP nel gestionale:

```sh
python3 scripts/export_public.py
git add data/public.json
git commit -m "Aggiorna risultati pubblicati"
git push origin main
```

Il workflow pubblica il nuovo snapshot. La data di aggiornamento è visibile sul portale. Non esportare il file `.db` né la password. Per il gestionale online e la pubblicazione immediata dal pannello servirà un hosting Python con database persistente.

Per costruire manualmente l'artefatto pubblico in una cartella vuota:

```sh
python3 scripts/build_pages.py --output /tmp/formula-pages-preview
```

Lo snapshot iniziale include tutte le 12 stagioni importate e gli eventuali risultati già pubblicati nel database locale al momento dell'esportazione.

## Avvio

Serve **Python 3.9 o successivo**. Nessuna dipendenza da installare.

```sh
./scripts/start.sh
```

Apri **http://localhost:5500**. La password generata al primo avvio si trova nel file locale `.local-password` (escluso da Git). Inseriscila in **Race control**. In alternativa configura `FV_ADMIN_PASSWORD` nell'ambiente prima dell'avvio. SQLite viene creato in `data/formula.db`; non cancellarlo se vuoi conservare le modifiche. Il riavvio non reimporta né sovrascrive stagioni esistenti.

## Anteprima con Live Server (Go Live)

Apri la cartella completa `f1virtual` in VS Code e premi **Go Live**. All’indirizzo `http://127.0.0.1:5500/` si apre direttamente il sito, senza elenco delle cartelle. Puoi anche aprire `index.html` con **Open with Live Server**. La porta può cambiare se 5500 è già occupata: usa quella indicata da VS Code.

L’anteprima carica i file aggiornati da `static/`, le immagini da `images/` e i dati pubblicati da `data/public.json`. Non richiede una build e non usa la vecchia cartella `_site`. I link diretti mantengono pagina e stagione durante l’apertura.

Per inserire e correggere risultati serve il gestionale Python: ferma Live Server se occupa la porta 5500, esegui `./scripts/start.sh` e apri `http://localhost:5500/`. Dopo una modifica dei risultati, `python3 scripts/export_public.py` aggiorna anche i dati dell’anteprima statica. Non aprire i file tramite `file://`.

## Prova completa

1. Seleziona **S12 → Race control** e accedi.
2. Il pannello seleziona il primo GP in programma, Monza.
3. Inserisci un arrivo distinto per ogni pilota (es. Bosso 1, Fuso 2, Boda 3, Costa 4). Lascia vuoti i punti manuali per calcolarli automaticamente. Per assenti/ritirati usa punti gara manuali 0 con motivazione.
4. Premi **Calcola anteprima**: compaiono le due classifiche candidate, ancora private.
5. Premi **Pubblica**. Il dettaglio GP, la home e le due classifiche usano subito il nuovo risultato. Gli altri visitatori aggiornano i dati ogni 30 secondi.
6. Riapri quel GP in Race Control, modifica un risultato o una penalità, rigenera l'anteprima e pubblica. Il risultato precedente viene sostituito: nessuna somma duplicata. Sono conservate le revisioni in `audit`.

Punti manuali e penalità richiedono una nota. I punti manuali prevalgono sugli arrivi: se cambi l'arrivo di una gara importata, svuota i campi punti manuali per usare il calcolo automatico. Puoi configurare GP e date, iscrivere piloti, cambiare scuderia per i prossimi risultati, modificare le scale punti e creare una stagione copiando gli iscritti. Lo storico S1–S11 è in sola lettura.

## Telefono nella stessa rete

Arresta il server locale e avvia:

```sh
FV_HOST=0.0.0.0 ./scripts/start.sh
```

Dal telefono apri `http://IP-DEL-MAC:5500` sulla stessa Wi-Fi. Usa una rete fidata: questa modalità è un'anteprima HTTP locale. Per un server pubblico occorrono HTTPS e un server WSGI di produzione; `wsgiref` è solo per sviluppo. Non viene effettuato alcun deploy né modificato il Google Sites.

## Dati e importazione

Snapshot letto dal foglio il 15 dicembre 2026: `data/source.json`, con sole schede sportive. S12 riconciliata: Boda/RedBull 327; Bosso/Mercedes 289; Fuso/McLaren 229; Costa/Cadillac 172. 14 GP con dati, 8 in programma.

```sh
python3 scripts/import_source.py
python3 -m unittest discover -s tests -v
```

Il primo comando ricostruisce tutte le 12 stagioni e produce `data/import-report.json`, senza modificare il database ufficiale. Accetta anche un percorso a un nuovo snapshot JSON nello stesso formato (`S1`…`S12`, ciascuna con `values` come matrice di celle). Un export CSV per ciascuna scheda può essere convertito con `scripts/csv_snapshot.py`. Per verificare un nuovo import usa un database separato, non il database in uso. Per inizializzare un database separato da uno snapshot nuovo, imposta `FV_SOURCE` oltre a `FV_DB`.

```sh
FV_SOURCE=/percorso/snapshot.json FV_DB=/tmp/formula-import.db ./scripts/start.sh
```

Le successive modifiche del gestionale sono ufficiali nel database. Google Sheets è sempre una fonte di importazione in sola lettura; non esiste sincronizzazione in scrittura.

### Limiti documentati

- **S2:** totale Bosso 303 vs somma celle 328; Boda 296 vs 314. Le classifiche mostrano i totali ufficiali del foglio; la progressione mostra la somma delle gare. Discrepanza esposta nell'interfaccia.
- I punti non provano l'ordine d'arrivo. Nessun podio, vittoria o risultato sprint viene inventato. Le statistiche arrivi contano solo risultati espliciti del gestionale. La voce `BODAx2` di Imola S12 è confermata: una pole gara e una pole sprint, conteggiate separatamente.
- S12: gara 25/18/15/12, sprint 8/7/6/5; bonus disattivati; posizioni successive richiedono punti manuali motivati. Spareggio mondiale: vittorie, poi pole, includendo gara e sprint. Parità conservata se i dati necessari sono incompleti o i criteri non distinguono i concorrenti.
- Separazione sprint/gara solo per formule verificate: Imola Bosso/Fuso/Boda; Silverstone tutti. Gli altri punti rimangono totali. Costa: 10 in Ungheria e 4 in Olanda conservati senza spiegazione dedotta.
- S1–S8 non hanno nomi dei circuiti; sono usati i numeri GP. Celle vuote dello storico sono “non documentato”, non automaticamente gare future. Identità combinate S7 conservate senza attribuzione personale arbitraria.
- Associazioni individuali pilota–team importate soltanto nelle stagioni con corrispondenza esplicita riga per riga (S8, S9, S12). Negli altri casi si mostrano i totali costruttori originali.
- Regolamento R1–R7 integrato dal testo fornito dall’organizzatore, con la modifica R1 del 22 luglio 2026. Menu, sponsor e link estranei esclusi. La formulazione sulle due finestre power unit è mantenuta senza dedurre finestre aggiuntive; non vengono automatizzate squalifiche o penalità della patente. I loghi Formula Virtual sono stati forniti dal proprietario; ritratti e circuiti ufficiali restano da recuperare. La grafica circuito attuale è decorativa, dichiarata come tale.
- Nessun controllo visivo in un browser reale eseguibile nella sessione: host browser indisponibile. Responsive implementato; verifica visiva su telefono ancora necessaria.

## Architettura e verifiche

Python standard library + SQLite, frontend HTML/CSS/JavaScript senza build: facile avvio e manutenzione, nessun servizio esterno richiesto. API JSON e cookie HttpOnly/SameSite, scadenza sessioni, limitazione tentativi di login, controllo origine, validazione lato server, transazioni SQLite, token univoci di anteprima e controllo revisione prima di pubblicare. Password in ambiente, mai nel frontend. Backup del database tramite SQLite backup API prima di un deploy o migrazione.

Test automatici: riconciliazione S12, isolamento anteprima, pubblicazione, correzione con penalità, doppia pubblicazione, persistenza al riavvio, accesso non autorizzato, posizioni duplicate, motivazione obbligatoria, anteprime obsolete, cambi team senza perdita dei punti storici, spareggi, pari merito residui e configurazione. Il test usa un database temporaneo.

La fase due ha uno spazio editoriale dedicato a **L’Analisi del Bookmaker**, recap e statistiche; non contiene quote inventate o funzionalità di scommessa.

## Storico scuderie confermato

I profili pilota mostrano gli abbinamenti stagione per stagione forniti dall’organizzatore, conservati in `DRIVER_TEAM_HISTORY` nel frontend. Boda S7: Red Bull, poi Mercedes dalla gara 8. Boda S10: Ferrari, poi McLaren; passaggio dalla gara 12. Vianelli S7: Red Bull, squalificato dalla gara 8. I numeri diversi di Fuso non separano la sua carriera. Le iscrizioni combinate S7 restano distinte: non si attribuiscono punti individuali né si ricalcolano i totali costruttori sulla base di questa tabella.

## Link alle stagioni e statistiche

I collegamenti pubblici conservano la stagione e, per le classifiche, la vista selezionata: per esempio `#standings?season=S9&view=teams`. I vecchi collegamenti come `#gp/S9-1` riconoscono la stagione dall’identificativo del GP. Il titolo della scheda indica pagina e stagione. Vittorie e podi nelle classifiche usano gli stessi criteri delle statistiche di carriera; un asterisco segnala i conteggi parziali.

Controlli frontend senza dipendenze aggiuntive, con Node.js installato:

```sh
node tests/frontend-checks.mjs
```

## Conferme dell’organizzatore — 19 dicembre 2026

- S2: Bosso campione piloti, Mercedes campione costruttori. Questa conferma non spiega né corregge le discrepanze tra totali ufficiali e somma gare.
- Boda S10: Ferrari fino alla gara 11, McLaren dalla gara 12.
- Imola S12: Boda autore della pole gara e della pole sprint. Il tempo importato resta associato alla pole gara, senza inventare un tempo sprint.
- Spareggi: punti, totale vittorie gara+sprint, totale pole gara+sprint. Dati incompleti non vengono interpretati come zero per risolvere un titolo.
- Alcune gare storiche non si sono disputate per annullamento o chiusura anticipata del mondiale. Non è stato specificato l’elenco con la causa di ciascun evento: le gare senza dati sono indicate come “Senza risultati”.

Le conferme sportive sono applicate in lettura dal gestionale e dall’esportazione pubblica (`scripts/sporting.py`), senza migrazioni distruttive dello storico.

## Bonus giro veloce storico

L’organizzatore ha confermato il punto aggiuntivo per il giro veloce nelle S6–S10. La ricostruzione delle posizioni considera quindi 26=P1, 19=P2, 16=P3, 13=P4, 11=P5 e gli altri punteggi compatibili. Il bonus non viene esteso alle altre stagioni. I totali originali restano invariati. I 2 punti, compatibili sia con P9 sia con P10+bonus, restano ambigui salvo un bonus univoco attribuibile a un altro pilota nel GP. Gli zero e i DNF non diventano posizioni inventate. Sprint documentate e penalità non vengono scambiate per bonus giro veloce.
