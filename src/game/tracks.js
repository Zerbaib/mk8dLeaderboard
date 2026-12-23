// The tracks of each game: Mario Kart 8 Deluxe (96: base game + Booster Course Pass), Mario Kart 8 on Wii U
// (the 48 of the first 12 cups: base game + its two DLC packs), Mario Kart 7, Mario Kart DS and Mario Kart Wii
// (32 each, their own cups), Mario Kart World (30 in its cups + the 18 its free updates added to the time trials).
const { OPEN_GAMES, GAME_BY_ID, DEFAULT_GAME, ccsOf, gamePath } = require('./games');

const CUPS = [
  ['Mushroom Cup', ['Mario Kart Stadium', 'Water Park', 'Sweet Sweet Canyon', 'Thwomp Ruins']],
  ['Flower Cup', ['Mario Circuit', 'Toad Harbor', 'Twisted Mansion', 'Shy Guy Falls']],
  ['Star Cup', ['Sunshine Airport', 'Dolphin Shoals', 'Electrodrome', 'Mount Wario']],
  ['Special Cup', ['Cloudtop Cruise', 'Bone-Dry Dunes', "Bowser's Castle", 'Rainbow Road']],
  ['Shell Cup', ['Wii Moo Moo Meadows', 'GBA Mario Circuit', 'DS Cheep Cheep Beach', "N64 Toad's Turnpike"]],
  ['Banana Cup', ['GCN Dry Dry Desert', 'SNES Donut Plains 3', 'N64 Royal Raceway', '3DS DK Jungle']],
  ['Leaf Cup', ['DS Wario Stadium', 'GCN Sherbet Land', '3DS Music Park', 'N64 Yoshi Valley']],
  ['Lightning Cup', ['DS Tick-Tock Clock', '3DS Piranha Plant Slide', 'Wii Grumble Volcano', 'N64 Rainbow Road']],
  ['Egg Cup', ['GCN Yoshi Circuit', 'Excitebike Arena', 'Dragon Driftway', 'Mute City']],
  ['Triforce Cup', ["Wii Wario's Gold Mine", 'SNES Rainbow Road', 'Ice Ice Outpost', 'Hyrule Circuit']],
  ['Crossing Cup', ['GCN Baby Park', 'GBA Cheese Land', 'Wild Woods', 'Animal Crossing']],
  ['Bell Cup', ['3DS Neo Bowser City', 'GBA Ribbon Road', 'Super Bell Subway', 'Big Blue']],
  ['Golden Dash Cup', ['Tour Paris Promenade', '3DS Toad Circuit', 'N64 Choco Mountain', 'Wii Coconut Mall']],
  ['Lucky Cat Cup', ['Tour Tokyo Blur', 'DS Shroom Ridge', 'GBA Sky Garden', 'Ninja Hideaway']],
  ['Turnip Cup', ['Tour New York Minute', 'SNES Mario Circuit 3', 'N64 Kalimari Desert', 'DS Waluigi Pinball']],
  ['Propeller Cup', ['Tour Sydney Sprint', 'GBA Snow Land', 'Wii Mushroom Gorge', 'Sky-High Sundae']],
  ['Rock Cup', ['Tour London Loop', 'GBA Boo Lake', '3DS Rock Rock Mountain', 'Wii Maple Treeway']],
  ['Moon Cup', ['Tour Berlin Byways', 'DS Peach Gardens', 'Merry Mountain', '3DS Rainbow Road']],
  ['Fruit Cup', ['Tour Amsterdam Drift', 'GBA Riverside Park', 'Wii DK Summit', "Yoshi's Island"]],
  ['Boomerang Cup', ['Tour Bangkok Rush', 'DS Mario Circuit', 'GCN Waluigi Stadium', 'Tour Singapore Speedway']],
  ['Feather Cup', ['Tour Athens Dash', 'GCN Daisy Cruiser', 'Wii Moonview Highway', 'Squeaky Clean Sprint']],
  ['Cherry Cup', ['Tour Los Angeles Laps', 'GBA Sunset Wilds', 'Wii Koopa Cape', 'Tour Vancouver Velocity']],
  ['Acorn Cup', ['Tour Rome Avanti', 'GCN DK Mountain', 'Wii Daisy Circuit', 'Piranha Plant Cove']],
  ['Spiny Cup', ['Tour Madrid Drive', "3DS Rosalina's Ice World", 'SNES Bowser Castle 3', 'Wii Rainbow Road']],
];

// Mario Kart 7: its new tracks have no console before their name (they are the "3DS ..." tracks of the later games)
const CUPS_MK7 = [
  ['Mushroom Cup', ['Toad Circuit', 'Daisy Hills', 'Cheep Cheep Lagoon', 'Shy Guy Bazaar']],
  ['Flower Cup', ['Wuhu Loop', 'Mario Circuit', 'Music Park', 'Rock Rock Mountain']],
  ['Star Cup', ['Piranha Plant Slide', 'Wario Shipyard', 'Neo Bowser City', 'Maka Wuhu']],
  ['Special Cup', ['DK Jungle', "Rosalina's Ice World", "Bowser's Castle", 'Rainbow Road']],
  ['Shell Cup', ['N64 Luigi Raceway', 'GBA Bowser Castle 1', 'Wii Mushroom Gorge', "DS Luigi's Mansion"]],
  ['Banana Cup', ['N64 Koopa Beach', 'SNES Mario Circuit 2', 'Wii Coconut Mall', 'DS Waluigi Pinball']],
  ['Leaf Cup', ['N64 Kalimari Desert', 'DS DK Pass', 'GCN Daisy Cruiser', 'Wii Maple Treeway']],
  ['Lightning Cup', ['Wii Koopa Cape', 'GCN Dino Dino Jungle', 'DS Airship Fortress', 'SNES Rainbow Road']],
];

// Mario Kart DS: its new tracks have no console before their name either ("DS ..." in the later games)
const CUPS_MKDS = [
  ['Mushroom Cup', ['Figure-8 Circuit', 'Yoshi Falls', 'Cheep Cheep Beach', "Luigi's Mansion"]],
  ['Flower Cup', ['Desert Hills', 'Delfino Square', 'Waluigi Pinball', 'Shroom Ridge']],
  ['Star Cup', ['DK Pass', 'Tick-Tock Clock', 'Mario Circuit', 'Airship Fortress']],
  ['Special Cup', ['Wario Stadium', 'Peach Gardens', 'Bowser Castle', 'Rainbow Road']],
  ['Shell Cup', ['SNES Mario Circuit 1', 'N64 Moo Moo Farm', 'GBA Peach Circuit', 'GCN Luigi Circuit']],
  ['Banana Cup', ['SNES Donut Plains 1', 'N64 Frappe Snowland', 'GBA Bowser Castle 2', 'GCN Baby Park']],
  ['Leaf Cup', ['SNES Koopa Beach 2', 'N64 Choco Mountain', 'GBA Luigi Circuit', 'GCN Mushroom Bridge']],
  ['Lightning Cup', ['SNES Choco Island 2', 'N64 Banshee Boardwalk', 'GBA Sky Garden', 'GCN Yoshi Circuit']],
];

// Mario Kart Wii: its new tracks have no console before their name either ("Wii ..." in the later games)
const CUPS_MKWII = [
  ['Mushroom Cup', ['Luigi Circuit', 'Moo Moo Meadows', 'Mushroom Gorge', "Toad's Factory"]],
  ['Flower Cup', ['Mario Circuit', 'Coconut Mall', 'DK Summit', "Wario's Gold Mine"]],
  ['Star Cup', ['Daisy Circuit', 'Koopa Cape', 'Maple Treeway', 'Grumble Volcano']],
  ['Special Cup', ['Dry Dry Ruins', 'Moonview Highway', "Bowser's Castle", 'Rainbow Road']],
  ['Shell Cup', ['GCN Peach Beach', 'DS Yoshi Falls', 'SNES Ghost Valley 2', 'N64 Mario Raceway']],
  ['Banana Cup', ['N64 Sherbet Land', 'GBA Shy Guy Beach', 'DS Delfino Square', 'GCN Waluigi Stadium']],
  ['Leaf Cup', ['DS Desert Hills', 'GBA Bowser Castle 3', "N64 DK's Jungle Parkway", 'GCN Mario Circuit']],
  ['Lightning Cup', ['SNES Mario Circuit 3', 'DS Peach Gardens', 'GCN DK Mountain', "N64 Bowser's Castle"]],
];

// Mario Kart World: no console before the names of its returning tracks. Crown City is in two of its cups, and so is Peach
// Stadium, but each has only one time trial: listed in the first of the two. The last two groups are not cups: tracks added
// to the time trials by versions 1.8.0 (SNES) and 1.9.0 (other routes on tracks of the game), for free.
const CUPS_MKWORLD = [
  ['Mushroom Cup', ['Mario Bros. Circuit', 'Crown City', 'Whistlestop Summit', 'DK Spaceport']],
  ['Flower Cup', ['Desert Hills', 'Shy Guy Bazaar', 'Wario Stadium', 'Airship Fortress']],
  ['Star Cup', ['DK Pass', 'Starview Peak', 'Sky-High Sundae', 'Wario Shipyard']],
  ['Shell Cup', ['Koopa Troopa Beach', 'Faraway Oasis', 'Peach Stadium']],
  ['Banana Cup', ['Peach Beach', 'Salty Salty Speedway', 'Dino Dino Jungle', 'Great ? Block Ruins']],
  ['Leaf Cup', ['Cheep Cheep Falls', 'Dandelion Depths', 'Boo Cinema', 'Dry Bones Burnout']],
  ['Lightning Cup', ['Moo Moo Meadows', 'Choco Mountain', "Toad's Factory", "Bowser's Castle"]],
  ['Special Cup', ['Acorn Heights', 'Mario Circuit', 'Rainbow Road']],
  ['SNES Tracks', ['SNES Mario Circuit 1', 'SNES Mario Circuit 2', 'SNES Mario Circuit 3', 'SNES Ghost Valley 1', 'SNES Ghost Valley 2',
    'SNES Ghost Valley 3', 'SNES Choco Island 1', 'SNES Choco Island 2', 'SNES Koopa Beach 1', 'SNES Vanilla Lake 1']],
  ['New Routes', ['Mario Bros. Circuit 2', 'Desert Hills 2', 'Shy Guy Bazaar 2', 'Wario Stadium 2', 'Airship Fortress 2', 'DK Pass 2',
    'Koopa Troopa Beach 2', 'Salty Salty Speedway 2']],
];

// French names, as shown in the French version of the game (source: Super Mario Wiki, "names in other languages")
const FR = {
  "Mushroom Cup": "Coupe Champignon",
  "Flower Cup": "Coupe Fleur",
  "Star Cup": "Coupe Étoile",
  "Special Cup": "Coupe Spéciale",
  "Shell Cup": "Coupe Carapace",
  "Banana Cup": "Coupe Banane",
  "Leaf Cup": "Coupe Feuille",
  "Lightning Cup": "Coupe Éclair",
  "Egg Cup": "Coupe Œuf",
  "Triforce Cup": "Coupe Triforce",
  "Crossing Cup": "Coupe Crossing",
  "Bell Cup": "Coupe Clochette",
  "Golden Dash Cup": "Coupe turbo dorée",
  "Lucky Cat Cup": "Coupe maneki-neko",
  "Turnip Cup": "Coupe Navet",
  "Propeller Cup": "Coupe hélico",
  "Rock Cup": "Coupe Pierre",
  "Moon Cup": "Coupe Lune",
  "Fruit Cup": "Coupe Fruit",
  "Boomerang Cup": "Coupe Boomerang",
  "Feather Cup": "Coupe Plume",
  "Cherry Cup": "Coupe Cerises",
  "Acorn Cup": "Coupe gland",
  "Spiny Cup": "Coupe à épines",
  "Mario Kart Stadium": "Champidrome",
  "Water Park": "Parc Glougloop",
  "Sweet Sweet Canyon": "Piste aux délices",
  "Thwomp Ruins": "Temple Thwomp",
  "Mario Circuit": "Circuit Mario",
  "Toad Harbor": "Promenade Toad",
  "Twisted Mansion": "Manoir trempé",
  "Shy Guy Falls": "Cascades Maskass",
  "Sunshine Airport": "Aéroport Azur",
  "Dolphin Shoals": "Lagon Tourbillon",
  "Electrodrome": "Club Mario",
  "Mount Wario": "Descente givrée",
  "Cloudtop Cruise": "Voie céleste",
  "Bone-Dry Dunes": "Désert Toussec",
  "Bowser's Castle": "Château de Bowser",
  "Rainbow Road": "Route Arc-en-ciel",
  "Wii Moo Moo Meadows": "Wii Prairie Meuh Meuh",
  "GBA Mario Circuit": "GBA Circuit Mario",
  "DS Cheep Cheep Beach": "DS Plage Cheep Cheep",
  "N64 Toad's Turnpike": "N64 Autoroute Toad",
  "GCN Dry Dry Desert": "GCN Désert Sec Sec",
  "SNES Donut Plains 3": "SNES Plaine Donut 3",
  "N64 Royal Raceway": "N64 Autodrome royal",
  "3DS DK Jungle": "3DS Forêt tropicale DK",
  "DS Wario Stadium": "DS Stade Wario",
  "GCN Sherbet Land": "GCN Royaume Sorbet",
  "3DS Music Park": "3DS Piste musicale",
  "N64 Yoshi Valley": "N64 Vallée Yoshi",
  "DS Tick-Tock Clock": "DS Horloge Tic-Tac",
  "3DS Piranha Plant Slide": "3DS Égout Piranha",
  "Wii Grumble Volcano": "Wii Volcan grondant",
  "N64 Rainbow Road": "N64 Route Arc-en-ciel",
  "GCN Yoshi Circuit": "GCN Circuit Yoshi",
  "Excitebike Arena": "Arène d'Excitebike",
  "Dragon Driftway": "Route du dragon",
  "Mute City": "Mute City",
  "Wii Wario's Gold Mine": "Wii Mine Wario",
  "SNES Rainbow Road": "SNES Route Arc-en-ciel",
  "Ice Ice Outpost": "Station Glagla",
  "Hyrule Circuit": "Circuit d'Hyrule",
  "GCN Baby Park": "GCN Parc Baby",
  "GBA Cheese Land": "GBA Pays Fromage",
  "Wild Woods": "Passage Feuillage",
  "Animal Crossing": "Animal Crossing",
  "3DS Neo Bowser City": "3DS Koopapolis",
  "GBA Ribbon Road": "GBA Route Ruban",
  "Super Bell Subway": "Métro Turbo",
  "Big Blue": "Big Blue",
  "Tour Paris Promenade": "Tour Promenade à Paris",
  "3DS Toad Circuit": "3DS Circuit Toad",
  "N64 Choco Mountain": "N64 Montagne Choco",
  "Wii Coconut Mall": "Wii Supermarché Coco",
  "Tour Tokyo Blur": "Tour Traversée de Tokyo",
  "DS Shroom Ridge": "DS Corniche Champignon",
  "GBA Sky Garden": "GBA Jardin volant",
  "Ninja Hideaway": "Dojo ninja",
  "Tour New York Minute": "Tour Escapade new-yorkaise",
  "SNES Mario Circuit 3": "SNES Circuit Mario 3",
  "N64 Kalimari Desert": "N64 Désert Kalimari",
  "DS Waluigi Pinball": "DS Flipper Waluigi",
  "Tour Sydney Sprint": "Tour Sprint à Sydney",
  "GBA Snow Land": "GBA Pays Neigeux",
  "Wii Mushroom Gorge": "Wii Gorge Champignon",
  "Sky-High Sundae": "Cité sorbet",
  "Tour London Loop": "Tour Détour à Londres",
  "GBA Boo Lake": "GBA Lac Boo",
  "3DS Rock Rock Mountain": "3DS Mont Éboulis",
  "Wii Maple Treeway": "Wii Bois Vermeil",
  "Tour Berlin Byways": "Tour Balade berlinoise",
  "DS Peach Gardens": "DS Jardin Peach",
  "Merry Mountain": "Mont festif",
  "3DS Rainbow Road": "3DS Route Arc-en-ciel",
  "Tour Amsterdam Drift": "Tour Virée à Amsterdam",
  "GBA Riverside Park": "GBA Riverside Parc",
  "Wii DK Summit": "Wii Pic DK",
  "Yoshi's Island": "Île de Yoshi",
  "Tour Bangkok Rush": "Tour Bousculade à Bangkok",
  "DS Mario Circuit": "DS Circuit Mario",
  "GCN Waluigi Stadium": "GCN Stade Waluigi",
  "Tour Singapore Speedway": "Tour Poursuite à Singapour",
  "Tour Athens Dash": "Tour Athènes antique",
  "GCN Daisy Cruiser": "GCN Paquebot Daisy",
  "Wii Moonview Highway": "Wii Route Clair de Lune",
  "Squeaky Clean Sprint": "Course à la propreté",
  "Tour Los Angeles Laps": "Tour Road-trip à Los Angeles",
  "GBA Sunset Wilds": "GBA Pays Crépuscule",
  "Wii Koopa Cape": "Wii Cap Koopa",
  "Tour Vancouver Velocity": "Tour Virages à Vancouver",
  "Tour Rome Avanti": "Tour Roma romantica",
  "GCN DK Mountain": "GCN Montagne DK",
  "Wii Daisy Circuit": "Wii Circuit Daisy",
  "Piranha Plant Cove": "Ruines Plante Piranha",
  "Tour Madrid Drive": "Tour Méandres madrilènes",
  "3DS Rosalina's Ice World": "3DS Monde glacé d'Harmonie",
  "SNES Bowser Castle 3": "SNES Château de Bowser 3",
  "Wii Rainbow Road": "Wii Route Arc-en-ciel",
  // Mario Kart 7
  "Toad Circuit": "Circuit Toad",
  "Daisy Hills": "Vallée Daisy",
  "Cheep Cheep Lagoon": "Lagon Cheep Cheep",
  "Shy Guy Bazaar": "Souk Maskass",
  "Wuhu Loop": "Littoral Wuhu",
  "Music Park": "Piste musicale",
  "Rock Rock Mountain": "Mont Éboulis",
  "Piranha Plant Slide": "Égout Piranha",
  "Wario Shipyard": "Galion Wario",
  "Neo Bowser City": "Koopapolis",
  "Maka Wuhu": "Pic Wuhu",
  "DK Jungle": "Forêt tropicale DK",
  "Rosalina's Ice World": "Monde glacé d'Harmonie",
  "N64 Luigi Raceway": "N64 Autodrome Luigi",
  "GBA Bowser Castle 1": "GBA Château de Bowser 1",
  "DS Luigi's Mansion": "DS Manoir de Luigi",
  "N64 Koopa Beach": "N64 Plage Koopa",
  "SNES Mario Circuit 2": "SNES Circuit Mario 2",
  "DS DK Pass": "DS Alpes DK",
  "GCN Dino Dino Jungle": "GCN Jungle Dino Dino",
  "DS Airship Fortress": "DS Bateau volant",
  // Mario Kart DS
  "Figure-8 Circuit": "Circuit en 8",
  "Yoshi Falls": "Cascades Yoshi",
  "Cheep Cheep Beach": "Plage Cheep Cheep",
  "Luigi's Mansion": "Manoir de Luigi",
  "Desert Hills": "Désert du Soleil",
  "Delfino Square": "Quartier Delfino",
  "Waluigi Pinball": "Flipper Waluigi",
  "Shroom Ridge": "Corniche Champignon",
  "DK Pass": "Alpes DK",
  "Tick-Tock Clock": "Horloge Tic-Tac",
  "Airship Fortress": "Bateau volant",
  "Wario Stadium": "Stade Wario",
  "Peach Gardens": "Jardin Peach",
  "Bowser Castle": "Château de Bowser",
  "SNES Mario Circuit 1": "SNES Circuit Mario 1",
  "N64 Moo Moo Farm": "N64 Ferme Meuh Meuh",
  "GBA Peach Circuit": "GBA Circuit Peach",
  "GCN Luigi Circuit": "GCN Circuit Luigi",
  "SNES Donut Plains 1": "SNES Plaine Donut 1",
  "N64 Frappe Snowland": "N64 Route Glagla",
  "GBA Bowser Castle 2": "GBA Château de Bowser 2",
  "SNES Koopa Beach 2": "SNES Plage Koopa 2",
  "GBA Luigi Circuit": "GBA Circuit Luigi",
  "GCN Mushroom Bridge": "GCN Pont Champignon",
  "SNES Choco Island 2": "SNES Île Choco 2",
  "N64 Banshee Boardwalk": "N64 Ponton Lugubre",
  // Mario Kart Wii
  "Luigi Circuit": "Circuit Luigi",
  "Moo Moo Meadows": "Prairie Meuh Meuh",
  "Mushroom Gorge": "Gorge Champignon",
  "Toad's Factory": "Usine Toad",
  "Coconut Mall": "Supermarché Coco",
  "DK Summit": "Pic DK",
  "Wario's Gold Mine": "Mine Wario",
  "Daisy Circuit": "Circuit Daisy",
  "Koopa Cape": "Cap Koopa",
  "Maple Treeway": "Bois Vermeil",
  "Grumble Volcano": "Volcan grondant",
  "Dry Dry Ruins": "Ruines Sec Sec",
  "Moonview Highway": "Route Clair de Lune",
  "GCN Peach Beach": "GCN Plage Peach",
  "DS Yoshi Falls": "DS Cascades Yoshi",
  "SNES Ghost Valley 2": "SNES Vallée Fantôme 2",
  "N64 Mario Raceway": "N64 Autodrome Mario",
  "N64 Sherbet Land": "N64 Royaume Sorbet",
  "GBA Shy Guy Beach": "GBA Plage Maskass",
  "DS Delfino Square": "DS Quartier Delfino",
  "DS Desert Hills": "DS Désert du Soleil",
  "GBA Bowser Castle 3": "GBA Château de Bowser 3",
  "N64 DK's Jungle Parkway": "N64 Jungle DK",
  "GCN Mario Circuit": "GCN Circuit Mario",
  "N64 Bowser's Castle": "N64 Château de Bowser",
  // Mario Kart World
  "SNES Tracks": "Circuits SNES",
  "New Routes": "Nouveaux tracés",
  "Mario Bros. Circuit": "Circuit Mario Bros.",
  "Crown City": "Trophéopolis",
  "Whistlestop Summit": "Mont Tchou Tchou",
  "DK Spaceport": "Spatioport DK",
  "Starview Peak": "Pic de l'observatoire",
  "Koopa Troopa Beach": "Plage Koopa",
  "Faraway Oasis": "Savane sauvage",
  "Peach Stadium": "Stade Peach",
  "Peach Beach": "Plage Peach",
  "Salty Salty Speedway": "Cité Fleur-de-sel",
  "Dino Dino Jungle": "Jungle Dino Dino",
  "Great ? Block Ruins": "Bloc ? antique",
  "Cheep Cheep Falls": "Chutes Cheep Cheep",
  "Dandelion Depths": "Gouffre Pissenlit",
  "Boo Cinema": "Cinéma Boo",
  "Dry Bones Burnout": "Fournaise osseuse",
  "Choco Mountain": "Montagne Choco",
  "Acorn Heights": "Chemin du chêne",
  "SNES Ghost Valley 1": "SNES Vallée fantôme 1",
  "SNES Ghost Valley 3": "SNES Vallée fantôme 3",
  "SNES Choco Island 1": "SNES Île Choco 1",
  "SNES Koopa Beach 1": "SNES Plage Koopa 1",
  "SNES Vanilla Lake 1": "SNES Lac Vanille 1",
};
// Names that are not the same in the French version of Mario Kart World as in the older games
const FR_MKWORLD = {
  "Sky-High Sundae": "Cité Sorbet",
  "Wario Shipyard": "Galion de Wario",
  "SNES Ghost Valley 2": "SNES Vallée fantôme 2",
};
// "Desert Hills 2" (Mario Kart World) is the French name of Desert Hills, and 2
const frenchName = (game, name) => {
  const names = game === 'mkworld' ? { ...FR, ...FR_MKWORLD } : FR;
  const second = / 2$/.test(name) && names[name.slice(0, -2)];
  return names[name] || (second ? `${second} 2` : name);
};

const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

// Cups of each game, and the first one that is not in the base game
const GAME_CUPS = {
  mk8dx: { list: CUPS, dlcFrom: 12 }, mk8: { list: CUPS.slice(0, 12), dlcFrom: 8 }, mk7: { list: CUPS_MK7, dlcFrom: Infinity },
  mkds: { list: CUPS_MKDS, dlcFrom: Infinity }, mkwii: { list: CUPS_MKWII, dlcFrom: Infinity },
  mkworld: { list: CUPS_MKWORLD, dlcFrom: Infinity },
};
// Image used while a track has none of its own (src/images/trackImages.js): the same track in Mario Kart 8 Deluxe.
// "Rainbow Road" is another track in Mario Kart 7, DS and Wii: the one of 7 is "3DS Rainbow Road" in Deluxe.
const CONSOLE = /^(SNES|N64|GBA|GCN|DS|Wii) /;
// Mario Kart World rebuilt its tracks: only the SNES ones and Sky-High Sundae look like the ones of Deluxe.
const NEW_IN = { mk7: '3DS', mkds: 'DS', mkwii: 'Wii' };
const sharedImage = (game, name) => (game === 'mkworld' && !/^(SNES |Sky-High Sundae)/.test(name) ? null : slug(NEW_IN[game] && !CONSOLE.test(name) ? `${NEW_IN[game]} ${name}` : name));
// Laps shown on the time trial results screen (lap splits): 3, except on these tracks. The sections of the tracks made of
// one long lap (Mario Kart 7 and World) count as laps.
const LAPS_MKWORLD = { 'DK Spaceport': 6, 'Rainbow Road': 4, 'Koopa Troopa Beach': 5, 'Koopa Troopa Beach 2': 5, 'Airship Fortress 2': 5 };
const lapsOf = (game, name) => {
  if (name === 'GCN Baby Park') return game === 'mkds' ? 5 : 7;
  if (game === 'mkworld') return LAPS_MKWORLD[name] || (name.startsWith('SNES ') ? 5 : 3);
  return 3;
};

// { mk8dx: { tracks, cups, cupsFr }, mk8: ... }
const BY_GAME = Object.fromEntries(OPEN_GAMES.map((g) => {
  const { list, dlcFrom } = GAME_CUPS[g.id];
  const tracks = list.flatMap(([cup, names], cupIndex) => names.map((name) => ({
    id: g.trackPrefix + slug(name), slug: slug(name), game: g.id, name, nameFr: frenchName(g.id, name), cup, cupFr: FR[cup] || cup, cupIndex, sharedImage: sharedImage(g.id, name),
    dlc: cupIndex >= dlcFrom, laps: lapsOf(g.id, name),
  })));
  return [g.id, { tracks, cups: list.map(([c]) => c), cupsFr: list.map(([c]) => FR[c] || c) }];
}));

// TRACKS: Mario Kart 8 Deluxe only; ALL_TRACKS and TRACK_BY_ID: every game
const TRACKS = BY_GAME[DEFAULT_GAME].tracks;
const ALL_TRACKS = Object.values(BY_GAME).flatMap((g) => g.tracks);
const TRACK_BY_ID = Object.fromEntries(ALL_TRACKS.map((t) => [t.id, t]));

// Game of a track id: 'mk8dx', 'mk8', 'mk7', 'mkds', 'mkwii', 'mkworld' (the default game for an unknown track), and its full name
const gameOfTrack = (id) => TRACK_BY_ID[id]?.game || DEFAULT_GAME;
const gameName = (trackId) => GAME_BY_ID[gameOfTrack(trackId)].name;
// Address of a leaderboard: /track/water-park/150cc, /mk8/track/water-park/150cc
const trackPath = (id, cc) => `${gamePath(gameOfTrack(id))}/track/${TRACK_BY_ID[id]?.slug || id}/${cc}cc`;

// Engine classes of the game of a track: [150, 200], or [150]
const ccsOfTrack = (id) => ccsOf(gameOfTrack(id));

module.exports = { TRACKS, ALL_TRACKS, TRACK_BY_ID, BY_GAME, gameOfTrack, gameName, ccsOfTrack, trackPath };
