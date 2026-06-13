# Dashboard Real Data Audit

Data audit: 2026-06-12

| FUNZIONE | STATO | SORGENTE DATI | REALE/FAKE | PROBLEMA | FIX |
|---|---|---|---|---|---|
| Autisti online | corretto | `driver_positions.updated_at` + `/api/autisti/posizioni` | reale | Prima era derivato anche da giro aperto; poteva mostrare online senza GPS reale | KPI e stato autista ora usano solo heartbeat GPS reale |
| Giri aperti | funziona | `giri_operativi` da `/api/ufficio/reports` | reale | Compatibilita ID: alcuni giri storici usano `driver-fadi`, anagrafica usa UUID | Risolti alias UUID/username/`driver-nome` |
| Giri chiusi oggi | funziona | `giri_operativi.stato = chiuso` | reale | Nessun problema rilevato | Nessun fix richiesto |
| Veicoli attivi | funziona | `giri_operativi.targa` per giri aperti oggi | reale | Se manca targa nel giro mostra 0/N.D.; nessun valore inventato | Mantiene solo targa reale del giro |
| DDT assegnati | funziona se presenti | `consegne` filtrate per oggi o giro di oggi | reale | Se non ci sono consegne poteva restare tabella vuota poco chiara | Mostra "Nessun DDT reale caricato" |
| DDT consegnati | funziona se presenti | `consegne.stato`, `consegne.esito` | reale | Dipende dalla corretta chiusura POD | Nessun dato inventato |
| Colli consegnati | funziona se presenti | `consegne.colli`, `colli_consegnati`, `esito` | reale | Valori null restano 0 nel totale | Nessun fake |
| Anomalie | funziona | `consegne.stato/esito` e `anomalie` per report dettaglio | reale | Nessun problema rilevato | Nessun fix richiesto |
| Lista autisti live | corretto | `autisti`, `giri_operativi`, `driver_positions` | reale | Stato online prima poteva essere confuso con giro attivo | Online/offline ora basato su GPS reale; giro attivo mostrato separatamente |
| Targa autista | corretto | `giri_operativi.targa` o join `veicoli` | reale | Se `veicolo_id` non fa join ma giro ha targa, prima poteva mostrare N.D. | Usa targa reale dal giro come fallback non-fake |
| Posizione GPS admin | parziale | `driver_positions` | reale | DB attuale non contiene punti GPS; RLS bloccava upsert | Migration aggiunge policy RLS su `driver_positions`; serve applicarla |
| Traccia GPS | pronta, senza dati | `driver_gps_tracking_points` | reale | Non esisteva tabella storico equivalente | Creata migration additiva; mostra traccia solo se arrivano punti reali |
| Mappa admin senza DDT | corretto | `driver_positions`, `driver_gps_tracking_points` | reale | Prima mostrava messaggio "Nessuna consegna..." se mancavano DDT/marker | Ora non dipende dai DDT; se manca GPS mostra "Nessuna posizione GPS reale ricevuta" |
| Giri del giorno | funziona | `giri_operativi`, `consegne` | reale | Se giro senza stop deve mostrare zeri | DDT, consegnati, mancanti, parziali e colli restano 0 reali |
| Km percorsi | funziona se disponibili | `giri_operativi.km_iniziali`, `km_finali` | reale | Se km finali assenti non va calcolato | Mostra N.D. |
| Report giornata | parziale | `giri_operativi`, `consegne`, `anomalie` | reale | "Fuori bordo" non ha sorgente DB | Mostra N.D.; serve modello dati se richiesto |
| Export PDF/WhatsApp in dashboard | non implementato | nessuna | N.D. | Testo placeholder poteva suggerire funzione pronta | Rimosso placeholder; indica solo dati DB/N.D. |

## Cosa funziona davvero

- Lettura dashboard da `/api/ufficio/reports`.
- Lettura autisti/veicoli da database.
- Lettura giri da `giri_operativi`.
- Lettura consegne/DDT da `consegne`.
- Lettura anomalie da `anomalie`.
- Lettura live GPS da `driver_positions`, se il browser autista invia coordinate reali e la policy RLS e applicata.

## Cosa non funziona o manca

- Il database remoto al momento non contiene posizioni in `driver_positions`.
- La traccia richiede applicazione della migration `20260612_driver_gps_tracking_points.sql`.
- "Fuori bordo" non ha una tabella/campo sorgente: resta N.D.
- Export PDF e WhatsApp non sono implementati nella dashboard admin.

## Rimosso o corretto per evitare fake

- KPI "Autisti online" non usa piu il giro aperto come proxy.
- ETA non usa piu velocita presunta; viene mostrata solo con velocita GPS reale.
- Mappa vuota non parla piu di DDT mancanti quando il problema e GPS assente.
- Report giornata non mostra piu testo placeholder di export pronto.
