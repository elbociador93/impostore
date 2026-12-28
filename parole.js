// Elenco delle parole, divise per categoria. Puoi aggiungerne quante vuoi.
module.exports = {
  'Casa': 'Casa, Divano, Frigorifero, Lampada, Specchio, Cuscino, Forno, Scala, Tappeto, Finestra, Armadio, Lavatrice, Balcone, Camino, Chiave, Letto, Doccia, Orologio, Cantina, Scopa',
  'Cibo': 'Pizza, Gelato, Lasagna, Formaggio, Cioccolato, Anguria, Pane, Caffè, Uovo, Miele, Risotto, Fragola, Hamburger, Popcorn, Limone, Tiramisù, Sushi, Peperoncino, Vino, Marmellata',
  'Animali': 'Leone, Pinguino, Elefante, Gatto, Squalo, Ape, Cavallo, Serpente, Farfalla, Lupo, Pappagallo, Delfino, Tartaruga, Ragno, Scimmia, Gallina, Giraffa, Riccio, Polpo, Mucca',
  'Luoghi': 'Spiaggia, Ospedale, Aeroporto, Scuola, Cinema, Montagna, Chiesa, Supermercato, Biblioteca, Stadio, Castello, Deserto, Museo, Isola, Ristorante, Stazione, Palestra, Bosco, Farmacia, Vulcano',
  'Mestieri': 'Medico, Pompiere, Cuoco, Insegnante, Barbiere, Pilota, Contadino, Idraulico, Giornalista, Poliziotto, Attore, Fotografo, Avvocato, Meccanico, Astronauta, Cameriere, Pescatore, Muratore, Veterinario, Bagnino',
  'Oggetti': 'Ombrello, Telefono, Occhiali, Zaino, Forbici, Candela, Chitarra, Valigia, Portafoglio, Martello, Pallone, Libro, Bussola, Spazzolino, Telecomando, Anello, Palloncino, Coltello, Penna, Bottiglia',
  'Sport e tempo libero': 'Calcio, Tennis, Nuoto, Sci, Ciclismo, Pugilato, Campeggio, Pesca, Scacchi, Karaoke, Surf, Yoga, Pallavolo, Bowling, Equitazione, Danza, Biliardo, Maratona, Videogioco, Paracadutismo',
  'Natura': 'Sole, Luna, Pioggia, Neve, Arcobaleno, Terremoto, Fiume, Cascata, Tempesta, Fiore, Cactus, Stella, Mare, Fulmine, Nebbia, Fungo, Albero, Grotta, Ghiacciaio, Sabbia',
  'Feste e momenti': 'Matrimonio, Compleanno, Natale, Carnevale, Pasqua, Capodanno, Halloween, Vacanza, Esame, Laurea, Trasloco, Picnic, Appuntamento, Concerto, Viaggio, Colloquio, Ferragosto, Battesimo, Grigliata, Sfilata',
  'Mezzi e viaggi': 'Treno, Aereo, Bicicletta, Nave, Ambulanza, Elicottero, Motorino, Taxi, Trattore, Mongolfiera, Sottomarino, Camion, Metropolitana, Monopattino, Autobus, Razzo, Barca, Semaforo, Autostrada, Passaporto'
};
for (const k in module.exports) module.exports[k] = module.exports[k].split(',').map(s => s.trim());
