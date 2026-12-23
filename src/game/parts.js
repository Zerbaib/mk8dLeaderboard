// Combo parts of Mario Kart 8 Deluxe, and which of them Mario Kart 8 (Wii U) has (NOT_IN_MK8) (time trials: colour variants of a character share the same stats, so only one entry each).
// file = image name on the Super Mario Wiki (mariowiki.com), used by scripts/assets/download-part-images.js. Images © Nintendo.
// Mario Kart 7, Mario Kart DS, Mario Kart Wii and Mario Kart World have their own lists (other parts, icons and French names): ids like c-mk7-mario.
const { GAME_BY_ID } = require('./games');

const list = (kind, rows, game = '') => rows.map(([name, file, nameFr, size]) => ({
  id: `${kind}-${game ? `${game}-` : ''}${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`, name, file, ...(nameFr ? { nameFr } : {}), ...(size ? { size } : {}),
}));

const characters = list('c', [
  ['Mario', 'MK8 Mario Icon.png'], ['Luigi', 'MK8 Luigi Icon.png'], ['Peach', 'MK8 Peach Icon.png'], ['Daisy', 'MK8 Daisy Icon.png'],
  ['Rosalina', 'MK8 Rosalina Icon.png'], ['Tanooki Mario', 'MK8 Tanooki Mario Icon.png'], ['Cat Peach', 'MK8 Cat Peach Icon.png'],
  ['Birdo', 'MK8D Birdo Icon.png'], ['Yoshi', 'MK8 Yoshi Icon.png'], ['Toad', 'MK8 Toad Icon.png'], ['Koopa Troopa', 'MK8 Koopa Icon.png'],
  ['Shy Guy', 'MK8 ShyGuy Icon.png'], ['Lakitu', 'MK8 Lakitu Icon.png'], ['Toadette', 'MK8 Toadette Icon.png'],
  ['King Boo', 'MK8DX King Boo Icon.png'], ['Petey Piranha', 'MK8DX Petey Piranha Icon.png'],
  ['Baby Mario', 'MK8 BabyMario Icon.png'], ['Baby Luigi', 'MK8 BabyLuigi Icon.png'], ['Baby Peach', 'MK8 BabyPeach Icon.png'],
  ['Baby Daisy', 'MK8 BabyDaisy Icon.png'], ['Baby Rosalina', 'MK8 BabyRosalina Icon.png'], ['Metal Mario', 'MK8 MMario Icon.png'],
  ['Gold Mario', 'MK8DX Gold Mario Icon.png'], ['Pink Gold Peach', 'MK8 PGPeach Icon.png'], ['Peachette', 'MK8DX Peachette Icon.png'],
  ['Wario', 'MK8 Wario Icon.png'], ['Waluigi', 'MK8 Waluigi Icon.png'], ['Donkey Kong', 'MK8 DKong Icon.png'], ['Bowser', 'MK8 Bowser Icon.png'],
  ['Dry Bones', 'MK8DX Dry Bones Icon.png'], ['Bowser Jr.', 'MK8 Bowser Jr Icon.png'], ['Dry Bowser', 'MK8 Dry Bowser Icon.png'],
  ['Kamek', 'MK8DX Kamek Icon.png'], ['Lemmy', 'MK8 Lemmy Icon.png'], ['Larry', 'MK8 Larry Icon.png'], ['Wendy', 'MK8 Wendy Icon.png'],
  ['Ludwig', 'MK8 Ludwig Icon.png'], ['Iggy', 'MK8 Iggy Icon.png'], ['Roy', 'MK8 Roy Icon.png'], ['Morton', 'MK8 Morton Icon.png'],
  ['Inkling Girl', 'MK8DX Female Inkling Icon.png'], ['Inkling Boy', 'MK8DX Male Inkling Icon.png'], ['Link', 'MK8D BotW Link Icon.png'],
  ['Villager (boy)', 'VillagerMale-Icon-MK8.png'], ['Villager (girl)', 'VillagerFemale-Icon-MK8.png'], ['Isabelle', 'MK8 Isabelle Icon.png'],
  ['Pauline', 'MK8DX Pauline Icon.png'], ['Diddy Kong', 'MK8DX Diddy Kong Icon.png'], ['Funky Kong', 'MK8DX Funky Kong Icon.png'],
  ['Wiggler', 'MK8DX Wiggler Icon.png'], ['Mii', 'Mii MK8.png'],
]);

const bodies = list('b', [
  ['Standard Kart', 'StandardKartBodyMK8.png'], ['Pipe Frame', 'PipeFrameBodyMK8.png'], ['Mach 8', 'Mach8BodyMK8.png'],
  ['Steel Driver', 'Steel Driver.png'], ['Cat Cruiser', 'CatCruiserBodyMK8.png'], ['Circuit Special', 'CircuitSpecialBodyMK8.png'],
  ['Tri-Speeder', 'TrispeederBodyMK8.png'], ['Badwagon', 'BadwagonBodyMK8.png'], ['Prancer', 'PrancerBodyMK8.png'],
  ['Biddybuggy', 'BiddybuggyBodyMK8.png'], ['Landship', 'LandshipBodyMK8.png'], ['Sneeker', 'SneakerBodyMK8.png'],
  ['Sports Coupe', 'SportsCoupeMK8.png'], ['Gold Standard', 'Gold Standard.png'], ['GLA', 'GLA-MK8.png'],
  ['W 25 Silver Arrow', 'W25SilverArrow-MK8.png'], ['300 SL Roadster', '300SLRoadster MK8.png'], ['Blue Falcon', 'MK8BlueFalcon.png'],
  ['Tanooki Kart', 'MK8 Tanooki Buggy Sprite.png'], ['B Dasher', 'ZeldaMK8Bdasher.png'], ['Streetle', 'MK8Streetle.png'],
  ['P-Wing', 'MK8PWing.png'], ['Koopa Clown', 'MK8DX Koopa Clown.png'], ['Standard Bike', 'StandardBikeBodyMK8.png'],
  ['Comet', 'CometBodyMK8.png'], ['Sport Bike', 'SportBikeBodyMK8.png'], ['The Duke', 'TheDukeBodyMK8.png'],
  ['Flame Rider', 'FlameRiderBodyMK8.png'], ['Varmint', 'VarmintBodyMK8.png'], ['Mr. Scooty', 'MrScootyBodyMK8.png'],
  ['Jet Bike', 'JetBikeBodyMK8.png'], ['Yoshi Bike', 'YoshiBikeBodyMK8.png'], ['Master Cycle', 'MK8MasterCycle.png'],
  ['Master Cycle Zero', 'MK8D Master Cycle Zero.png'], ['City Tripper', 'MK8 Light-Green City Tripper.png'],
  ['Standard ATV', 'StandardATVBodyMK8.png'], ['Wild Wiggler', 'WildWigglerBodyMK8.png'], ['Teddy Buggy', 'TeddyBuggyBodyMK8.png'],
  ['Bone Rattler', 'MK8BoneRattler.png'], ['Splat Buggy', 'MK8DX Splat Buggy.png'], ['Inkstriker', 'MK8DX Inkstriker.png'],
]);

const tires = list('t', [
  ['Standard', 'StandardTiresMK8.png'], ['Monster', 'MonsterTiresMK8.png'], ['Roller', 'RollerTiresMK8.png'], ['Slim', 'SlimTiresMK8.png'],
  ['Slick', 'SlickTiresMK8.png'], ['Metal', 'MetalTiresMK8.png'], ['Button', 'ButtonTiresMK8.png'], ['Off-Road', 'Off-Road.png'],
  ['Sponge', 'SpongeTiresMK8.png'], ['Wood', 'WoodTiresMK8.png'], ['Cushion', 'CushionTiresMK8.png'], ['Blue Standard', 'Blue Standard.png'],
  ['Hot Monster', 'HotMonsterTiresMK8.png'], ['Azure Roller', 'AzureRollerTiresMK8.png'], ['Crimson Slim', 'CrimsonSlimTiresMK8.png'],
  ['Cyber Slick', 'CyberSlickTiresMK8.png'], ['Retro Off-Road', 'Retro Off-Road.png'], ['Gold Tires', 'Gold Tires MK8.png'],
  ['GLA Tires', 'GLATires-MK8.png'], ['Triforce Tires', 'MK8-TriforceTires.png'], ['Ancient Tires', 'MK8D Ancient Tires.png'],
  ['Leaf Tires', 'Leaf Tires MK8.png'],
]);

const gliders = list('g', [
  ['Super Glider', 'SuperGliderMK8.png'], ['Cloud Glider', 'Cloud Glider.png'], ['Wario Wing', 'WarioWingMK8.png'],
  ['Waddle Wing', 'WaddleWingMK8.png'], ['Peach Parasol', 'PeachParasolGliderMK8.png'], ['Parachute', 'ParachuteGliderMK8.png'],
  ['Parafoil', 'ParafoilGliderMK8.png'], ['Flower Glider', 'FlowerGliderMK8.png'], ['Bowser Kite', 'BowserKiteMK8.png'],
  ['Plane Glider', 'PlaneGliderMK8.png'], ['MKTV Parafoil', 'MKTVParafoilGliderMK8.png'], ['Gold Glider', 'GoldGliderMK8.png'],
  ['Hylian Kite', 'MK8-HylianKite.png'], ['Paraglider', 'MK8D Paraglider.png'], ['Paper Glider', 'PaperGliderIcon-MK8.png'],
]);

// French names, as shown in the French version of the game (source: Super Mario Wiki, "names in other languages").
// Parts missing here have the same name in French.
const FR = {
  'b-standard-kart': "Kart standard",
  'b-pipe-frame': "Rétro",
  'b-mach-8': "Proto 8",
  'b-steel-driver': "Nautomobile",
  'b-cat-cruiser': "Chabriolet",
  'b-circuit-special': "Mach-célère",
  'b-tri-speeder': "Tubul R3",
  'b-badwagon': "Beat-bolide",
  'b-prancer': "Cavalkart",
  'b-biddybuggy': "Paracoccinelly",
  'b-landship': "Caravéloce",
  'b-sneeker': "Sneakart",
  'b-sports-coupe': "Propulsar",
  'b-gold-standard': "Kart d'or",
  'b-gla': "GLA",
  'b-w-25-silver-arrow': "W25 Flèche d'argent",
  'b-300-sl-roadster': "300 SL Roadster",
  'b-blue-falcon': "Blue Falcon",
  'b-tanooki-kart': "Buggy tanuki",
  'b-b-dasher': "Intrépide",
  'b-streetle': "Autorhino",
  'b-p-wing': "Aile magique",
  'b-koopa-clown': "Koopa-mobile",
  'b-standard-bike': "Moto standard",
  'b-comet': "Météore",
  'b-sport-bike': "Sport GP",
  'b-the-duke': "Cybertrombe",
  'b-flame-rider': "Flamboyante",
  'b-varmint': "Mécabécane",
  'b-mr-scooty': "Scootinette",
  'b-jet-bike': "Épervier",
  'b-yoshi-bike': "Yoshimoto",
  'b-master-cycle': "Destrier de légende",
  'b-master-cycle-zero': "Destrier de légende 0.1",
  'b-city-tripper': "Scooter AC",
  'b-standard-atv': "Quad standard",
  'b-wild-wiggler': "Quad Wiggler",
  'b-teddy-buggy': "Quad nounours",
  'b-bone-rattler': "Malécycle",
  'b-splat-buggy': "Kartoon",
  'b-inkstriker': "Missile tornade",
  't-standard': "Standard",
  't-monster': "Mastodonte",
  't-roller': "Roller",
  't-slim': "Classique",
  't-slick': "Lisse",
  't-metal': "Métal",
  't-button': "Bouton",
  't-off-road': "Hors-piste",
  't-sponge': "Éponge",
  't-wood': "Bois",
  't-cushion': "Coussin",
  't-blue-standard': "Standard bleu",
  't-hot-monster': "Masto-flamme",
  't-azure-roller': "Roller azur",
  't-crimson-slim': "Classique rouge",
  't-cyber-slick': "Cyber-lisse",
  't-retro-off-road': "Hors-piste rétro",
  't-gold-tires': "Or",
  't-gla-tires': "GLA",
  't-triforce-tires': "Triforce",
  't-ancient-tires': "Archéonique",
  't-leaf-tires': "Feuille",
  'g-super-glider': "Standard",
  'g-cloud-glider': "Aile nuages",
  'g-wario-wing': "Aile Wario",
  'g-waddle-wing': "Dendinaile",
  'g-peach-parasol': "Ombrelle Peach",
  'g-parachute': "Parachute",
  'g-parafoil': "Parapente",
  'g-flower-glider': "Aile fleurie",
  'g-bowser-kite': "Bowser-volant",
  'g-plane-glider': "Planeur",
  'g-mktv-parafoil': "Parapente MKTV",
  'g-gold-glider': "Or",
  'g-hylian-kite': "Aile hylienne",
  'g-paraglider': "Paravoile",
  'g-paper-glider': "Aile en papier",
  'c-rosalina': "Harmonie",
  'c-tanooki-mario': "Mario tanuki",
  'c-cat-peach': "Peach chat",
  'c-koopa-troopa': "Koopa",
  'c-shy-guy': "Maskass",
  'c-king-boo': "Roi Boo",
  'c-petey-piranha': "Flora Piranha",
  'c-baby-mario': "Bébé Mario",
  'c-baby-luigi': "Bébé Luigi",
  'c-baby-peach': "Bébé Peach",
  'c-baby-daisy': "Bébé Daisy",
  'c-baby-rosalina': "Bébé Harmonie",
  'c-metal-mario': "Mario de métal",
  'c-gold-mario': "Mario d'or",
  'c-pink-gold-peach': "Peach d'or rose",
  'c-dry-bones': "Skelerex",
  'c-dry-bowser': "Bowser Skelet",
  'c-inkling-girl': "Fille Inkling",
  'c-inkling-boy': "Garçon Inkling",
  'c-villager-boy': "Villageois",
  'c-villager-girl': "Villageoise",
  'c-isabelle': "Marie",
};

// Added by Mario Kart 8 Deluxe or its Booster Course Pass: not in Mario Kart 8 on Wii U
const NOT_IN_MK8 = new Set([
  'c-birdo', 'c-king-boo', 'c-petey-piranha', 'c-gold-mario', 'c-peachette', 'c-dry-bones', 'c-bowser-jr', 'c-kamek',
  'c-inkling-girl', 'c-inkling-boy', 'c-pauline', 'c-diddy-kong', 'c-funky-kong', 'c-wiggler',
  'b-koopa-clown', 'b-master-cycle-zero', 'b-splat-buggy', 'b-inkstriker', 't-ancient-tires', 'g-paraglider',
]);

const PARTS = { character: characters, body: bodies, tires, glider: gliders };
Object.values(PARTS).forEach((l) => l.forEach((p) => { p.nameFr = FR[p.id] || p.name; }));

// Mario Kart 7: name, image, French name of the game when it is not the same. No paid content in this game.
const PARTS_MK7 = {
  character: list('c', [
    ['Mario', 'MK7 Icon character select Mario.png'], ['Luigi', 'MK7 Icon character select Luigi.png'],
    ['Peach', 'MK7 Icon character select Peach.png'], ['Yoshi', 'MK7 Icon character select Yoshi.png'],
    ['Bowser', 'MK7 Icon character select Bowser.png'], ['Donkey Kong', 'MK7 Icon character select Donkey Kong.png'],
    ['Toad', 'MK7 Icon character select Toad.png'], ['Koopa Troopa', 'MK7 Icon character select Koopa Troopa.png', 'Koopa'],
    ['Daisy', 'MK7 Icon character select Daisy.png'], ['Wario', 'MK7 Icon character select Wario.png'],
    ['Rosalina', 'MK7 Icon character select Rosalina.png', 'Harmonie'], ['Metal Mario', 'MetalMarioIcon-MK7.png', 'Mario de métal'],
    ['Shy Guy', 'ShyGuyIcon-MK7.png', 'Maskass'], ['Honey Queen', 'QueenBeeIcon-MK7.png', 'Reine des abeilles'],
    ['Wiggler', 'WigglerIcon-MK7.png'], ['Lakitu', 'LakituIcon-MK7.png'], ['Mii', 'MK7 Icon character select Mii.png'],
  ], 'mk7'),
  body: list('b', [
    ['Standard Kart', 'MK7MarioStandardKart.png', 'Kart standard'], ['Bolt Buggy', 'MK7Bolt Buggy.png', 'Buggy Banane'],
    ['Birthday Girl', 'MK7Birthday Girl.png', 'Turboruban'], ['Egg 1', 'MK7Egg 1.png', 'Œuf 1'], ['B Dasher', 'MK7B Dasher.png', 'Intrépide'],
    ['Zucchini', 'MK7Zucchini.png', 'Cornichon'], ['Koopa Clown', 'MK7Koopa Clown.png', 'Koopa-mobile'],
    ['Tiny Tug', 'MK7Tiny Tug.png', 'Remorqueur'], ['Bumble V', 'MK7Bumble V.png', 'Butineuse'], ['Cact-X', 'MK7Cact-X.png', 'Karctus'],
    ['Bruiser', 'MK7Bruiser.png', 'Automovile'], ['Pipe Frame', 'MK7RedPipeFrame.png', 'Rétro'],
    ['Barrel Train', 'MK7Barrel Train.png', 'Loco Tonneau'], ['Cloud 9', 'MK7Cloud 9.png', 'Kartocumulus'],
    ['Blue Seven', 'MK7Blue Seven.png', 'Bombe bleue'], ['Soda Jet', 'MK7Soda Jet.png', 'Jet 7'], ['Gold Standard', 'MK7Gold Standard.png', 'Or'],
  ], 'mk7'),
  tires: list('t', [
    ['Standard', 'MK7Standardicon.png'], ['Monster', 'MK7Monstericon.png', 'Mastodonte'], ['Roller', 'MK7Rollericon.png'],
    ['Slim', 'MK7Slimicon.png', 'Flanc blanc'], ['Slick', 'MK7Slickicon.png', 'Lisse'], ['Red Monster', 'MK7Red Monstericon.png', 'Écrabouilleur'],
    ['Mushroom', 'MK7Mushroomicon.png', 'Champignon'], ['Sponge', 'MK7Spongeicon.png', 'Éponge'], ['Wood', 'MK7Woodicon.png', 'Bois'],
    ['Gold Tires', 'MK7Gold Standardicon.png', 'Or'],
  ], 'mk7'),
  glider: list('g', [
    ['Super Glider', 'MK7MarioSuperGlider.png', 'Standard'], ['Paraglider', 'MK7Paraglider.png', 'Parapente'],
    ['Peach Parasol', 'MK7Peach Parasol.png', 'Ombrelle Peach'], ['Flower Glider', 'MK7Flower Glider.png', 'Aile fleurie'],
    ['Swooper', 'MK7Swooper.png'], ['Beast Glider', 'MK7Beast Glider.png', 'Aile bestiale'], ['Gold Glider', 'MK7Gold Glider.png', 'Or'],
  ], 'mk7'),
};
// Mario Kart DS: a kart is one piece, without tires nor glider to choose. Every character can drive the 36 karts once
// they are unlocked (listed here by owner). Shy Guy is left out: multiplayer only (DS Download Play), no time trials.
const PARTS_MKDS = {
  character: list('c', [
    ['Mario', 'Mario MKDS record icon.png'], ['Luigi', 'Luigi MKDS record icon.png'],
    ['Peach', 'Peach MKDS record icon.png'], ['Yoshi', 'Yoshi MKDS record icon.png'],
    ['Toad', 'Toad MKDS record icon.png'], ['Donkey Kong', 'DK MKDS record icon.png'],
    ['Wario', 'Wario MKDS record icon.png'], ['Bowser', 'Bowser MKDS record icon.png'],
    ['Daisy', 'Daisy MKDS record icon.png'], ['Dry Bones', 'Dry Bones MKDS record icon.png', 'Skelerex'],
    ['Waluigi', 'Waluigi MKDS record icon.png'], ['R.O.B.', 'ROB MKDS record icon.png'],
  ], 'mkds'),
  body: list('b', [
    ['Standard MR', 'MKDS Standard Kart MR Model.png', 'MR Standard'], ['B Dasher', 'MKDS B Dasher Model.png', 'Intrépide'],
    ['Shooting Star', 'MKDS Shooting Star Model.png', 'Étoile Filante'], ['Standard LG', 'MKDS Standard Kart LG Model.png', 'LG Standard'],
    ['Poltergust 4000', 'MKDS Poltergust 4000 Model.png', 'Ectoblast 4000'], ['Streamliner', 'MKDS Streamliner Model.png', 'Bolide'],
    ['Standard PC', 'MKDS Standard Kart PC Model.png', 'PC Standard'], ['Royale', 'MKDS Royale Model.png'],
    ['Light Tripper', 'MKDS Light Tripper Model.png', 'Élégante'], ['Standard YS', 'MKDS Standard Kart YS Model.png', 'YS Standard'],
    ['Egg 1', 'MKDS Egg 1 Model.png', 'Œuf 1'], ['Cucumber', 'MKDS Cucumber Model.png', 'Végétale'],
    ['Standard TD', 'MKDS Standard Kart TD Model.png', 'TD Standard'], ['Mushmellow', 'MKDS Mushmellow Model.png', 'Champmignon'],
    ['4-Wheel Cradle', 'MKDS 4-Wheel Cradle Model.png', '4 x 4'], ['Standard DK', 'MKDS Standard Kart DK Model.png', 'DK Standard'],
    ['Rambi Rider', 'MKDS Rambi Rider Model.png', 'Rambi mobile'], ['Wildlife', 'MKDS Wildlife Model.png', 'Explorateur'],
    ['Standard WR', 'MKDS Standard Kart WR Model.png', 'WR Standard'], ['Brute', 'MKDS Brute Model.png'],
    ['Dragonfly', 'MKDS Dragonfly Model.png', 'Dragonito'], ['Standard BW', 'MKDS Standard Kart BW Model.png', 'BW Standard'],
    ['Tyrant', 'MKDS Tyrant Model.png', 'Tyran'], ['Hurricane', 'MKDS Hurricane Model.png', 'Ouragan'],
    ['Standard DS', 'MKDS Standard Kart DS Model.png', 'DS Standard'], ['Power Flower', 'MKDS Power Flower Model.png', 'Hippy'],
    ['Light Dancer', 'MKDS Light Dancer Model.png', 'Discomobile'], ['Standard DB', 'MKDS Standard Kart DB Model.png', 'SR Standard'],
    ['Banisher', 'MKDS Banisher Model.png', 'Outre Trombe'], ['Dry Bomber', 'MKDS Dry Bomber Model.png', 'Tank'],
    ['Standard WL', 'MKDS Standard Kart WL Model.png', 'WL Standard'], ['Gold Mantis', 'MKDS Gold Mantis Model.png', 'Mante Pelleteuse'],
    ['Zipper', 'MKDS Zipper Model.png', 'Chopper'], ['Standard RB', 'MKDS Standard Kart RB Model.png', 'RB Standard'],
    ['ROB-BLS', 'MKDS ROB-BLS Model.png', 'R.O.B. Mobile'], ['ROB-LGS', 'MKDS ROB-LGS Model.png', 'Mecha R.O.B.'],
  ], 'mkds'),
};
// Mario Kart Wii: a vehicle (kart or bike) is one piece too. Characters and vehicles have a size (S, M, L): a character
// only drives the 12 vehicles of its size (6 karts, then 6 bikes). A Mii is of the size of the player's Mii: any vehicle.
// Its outfits A and B have the same stats: one entry.
const PARTS_MKWII = {
  character: list('c', [
    ['Baby Mario', 'BabyMarioMKW.png', 'Bébé Mario', 'S'], ['Baby Luigi', 'BabyLuigiMKW.png', 'Bébé Luigi', 'S'],
    ['Baby Peach', 'BabyPeachMKW.png', 'Bébé Peach', 'S'], ['Baby Daisy', 'BabyDaisyMKW.png', 'Bébé Daisy', 'S'],
    ['Toad', 'ToadMKW.png', null, 'S'], ['Toadette', 'ToadetteMKWIIMug.png', null, 'S'],
    ['Koopa Troopa', 'KoopaTroopa-MKWii-Icon.png', 'Koopa', 'S'], ['Dry Bones', 'MK Wii Dry Bones icon.png', 'Skelerex', 'S'],
    ['Mario', 'MarioMKW.png', null, 'M'], ['Luigi', 'LuigiMKW.png', null, 'M'],
    ['Peach', 'PeachMKW.png', null, 'M'], ['Daisy', 'DaisyMKW.png', null, 'M'],
    ['Yoshi', 'MKW Yoshi Icon.png', null, 'M'], ['Birdo', 'BirdoMKW.png', null, 'M'],
    ['Diddy Kong', 'DiddyKongMKW.png', null, 'M'], ['Bowser Jr.', 'Bowser Jr MK Wii icon.png', null, 'M'],
    ['Wario', 'WarioMKW.png', null, 'L'], ['Waluigi', 'WaluigiMKW.png', null, 'L'],
    ['Donkey Kong', 'DonkeyKongMKW.png', null, 'L'], ['Bowser', 'BowserMKW.png', null, 'L'],
    ['King Boo', 'KingBooMKW.png', 'Roi Boo', 'L'], ['Rosalina', 'RosalinaMKW.png', 'Harmonie', 'L'],
    ['Funky Kong', 'MK Wii Funky Kong icon.png', null, 'L'], ['Dry Bowser', 'MK Wii Dry Bowser.png', 'Bowser Skelet', 'L'],
    ['Mii', 'MKW Mii Outfit A select icon.png'],
  ], 'mkwii'),
  body: list('b', [
    ['Standard Kart S', 'Standard Kart S (Toad) Model.png', 'Kart Léger', 'S'], ['Booster Seat', 'Booster Seat (Baby Mario) Model.png', 'Auto-pousse', 'S'],
    ['Mini Beast', 'Mini Beast (Baby Mario) Model.png', 'Doryphare', 'S'], ['Cheep Charger', 'Cheep Charger (Baby Mario) Model.png', 'Cheepmobile', 'S'],
    ['Tiny Titan', 'Tiny Titan (Baby Mario) Model.png', 'Mini-monstre', 'S'], ['Blue Falcon', 'Blue Falcon (Baby Mario) Model.png', null, 'S'],
    ['Standard Bike S', 'Standard Bike S (Toad) Model.png', 'Moto Léger', 'S'], ['Bullet Bike', 'Bullet Bike (Baby Mario) Model.png', 'Bill Bécane', 'S'],
    ['Bit Bike', 'Bit Bike (Baby Mario) Model.png', 'Mini-mob', 'S'], ['Quacker', 'Quacker (Baby Mario) Model.png', 'Coin-coin', 'S'],
    ['Magikruiser', 'Magikruiser (Baby Mario) Model.png', 'Kamekroiseur', 'S'], ['Jet Bubble', 'Jet Bubble (Baby Mario) Model.png', 'Jet Capsule', 'S'],
    ['Standard Kart M', 'Standard Kart M (Mario) Model.png', 'Kart Moyen', 'M'], ['Classic Dragster', 'Classic Dragster (Mario) Model.png', 'Nostalgia', 'M'],
    ['Wild Wing', 'Wild Wing (Mario) Model.png', 'Cabriolaile', 'M'], ['Super Blooper', 'Super Blooper (Mario) Model.png', 'Super Bloups', 'M'],
    ['Daytripper', 'Daytripper (Peach) Model.png', 'Carrosse Royal', 'M'], ['Sprinter', 'Sprinter (Mario) Model.png', 'Intrépide II', 'M'],
    ['Standard Bike M', 'Standard Bike M (Mario) Model.png', 'Moto Moyen', 'M'], ['Mach Bike', 'Mach Bike (Mario) Model.png', 'Moto Mach', 'M'],
    ['Sugarscoot', 'Sugarscoot (Peach) Model.png', 'Étincelle', 'M'], ['Zip Zip', 'Zip Zip (Mario) Model.png', 'Cyclo Vroum', 'M'],
    ['Sneakster', 'Sneakster (Mario) Model.png', 'Nitrocyclette', 'M'], ['Dolphin Dasher', 'Dolphin Dasher (Mario) Model.png', 'Dauphine', 'M'],
    ['Standard Kart L', 'Standard Kart L (Bowser) Model.png', 'Kart Lourd', 'L'], ['Offroader', 'Offroader (Bowser) Model.png', 'Buggy Brute', 'L'],
    ['Flame Flyer', 'Flame Flyer (Bowser) Model.png', 'Crache-feu', 'L'], ['Piranha Prowler', 'Piranha Prowler (Bowser) Model.png', 'Kart Piranha', 'L'],
    ['Jetsetter', 'Jetsetter (Wario) Model.png', 'Bolide Stellaire', 'L'], ['Honeycoupe', 'Honeycoupe (Donkey Kong) Model.png', 'Turbo Flash', 'L'],
    ['Standard Bike L', 'Standard Bike L (Wario) Model.png', 'Moto Lourd', 'L'], ['Flame Runner', 'Flame Runner (Bowser) Model.png', 'Bécane Bowser', 'L'],
    ['Wario Bike', 'Wario Bike (Wario) Model.png', 'Wario Custom', 'L'], ['Shooting Star', 'Shooting Star (Waluigi) Model.png', 'Scoot Comète', 'L'],
    ['Spear', 'Spear (Waluigi) Model.png', 'Torpille', 'L'], ['Phantom', 'Phantom (Waluigi) Model.png', 'Propulsor', 'L'],
  ], 'mkwii'),
};
// Mario Kart World: a vehicle (kart, bike, trike or snow vehicle) is one piece too, and any character drives any of them. The
// outfits of a character have the same stats: one entry.
const PARTS_MKWORLD = {
  character: list('c', [
    ['Mario', 'Mario (MKWorld mugshot).png'], ['Luigi', 'Luigi (MKWorld mugshot).png'],
    ['Peach', 'Princess Peach (MKWorld mugshot).png'], ['Yoshi', 'Yoshi (MKWorld mugshot).png'], ['Toad', 'Toad (MKWorld mugshot).png'],
    ['Koopa Troopa', 'Koopa Troopa (MKWorld mugshot).png', 'Koopa'], ['Bowser', 'Bowser (MKWorld mugshot).png'],
    ['Wario', 'Wario (MKWorld mugshot).png'], ['Waluigi', 'Waluigi (MKWorld mugshot).png'],
    ['Pauline', 'Pauline (MKWorld mugshot).png'], ['Baby Mario', 'Baby Mario (MKWorld mugshot).png', 'Bébé Mario'],
    ['Baby Luigi', 'Baby Luigi (MKWorld mugshot).png', 'Bébé Luigi'], ['Baby Peach', 'Baby Peach (MKWorld mugshot).png', 'Bébé Peach'],
    ['Baby Daisy', 'Baby Daisy (MKWorld mugshot).png', 'Bébé Daisy'], ['Toadette', 'Toadette (MKWorld mugshot).png'],
    ['Baby Rosalina', 'Baby Rosalina (MKWorld mugshot).png', 'Bébé Harmonie'], ['Shy Guy', 'Shy Guy (MKWorld mugshot).png', 'Maskass'],
    ['Nabbit', 'Nabbit (MKWorld mugshot).png', 'Carottin'], ['Piranha Plant', 'Piranha Plant (MKWorld mugshot).png', 'Plante Piranha'],
    ['Hammer Bro', 'Hammer Bro (MKWorld mugshot).png', 'Frère Marto'], ['Monty Mole', 'Monty Mole (MKWorld mugshot).png', 'Topi Taupe'],
    ['Goomba', 'Goomba (MKWorld mugshot).png'], ['Sidestepper', 'Sidestepper (MKWorld mugshot).png', 'Zarbipas'],
    ['Cheep Cheep', 'Cheep Cheep (MKWorld mugshot).png'], ['Dry Bones', 'Dry Bones (MKWorld mugshot).png', 'Skelerex'],
    ['Wiggler', 'Wiggler (MKWorld mugshot).png'], ['Pokey', 'Pokey (MKWorld mugshot).png'],
    ['Cow', 'Cow (MKWorld mugshot).png', 'Vache'], ['Stingby', 'Stingby (MKWorld mugshot).png', 'Butitine'],
    ['Snowman', 'Snowman (MKWorld mugshot).png', 'Bonhomme de neige'], ['Penguin', 'Penguin (MKWorld mugshot).png', 'Pingouin'],
    ['Para-Biddybud', 'Para-Biddybud (MKWorld mugshot).png', 'Paracoccinelly'], ['Daisy', 'Daisy (MKWorld mugshot).png'],
    ['Rosalina', 'Rosalina (MKWorld mugshot).png', 'Harmonie'], ['Lakitu', 'Lakitu (MKWorld mugshot).png'],
    ['Bowser Jr.', 'Bowser Jr (MKWorld mugshot).png'], ['Birdo', 'Birdo (MKWorld mugshot).png'],
    ['King Boo', 'King Boo (MKWorld mugshot).png', 'Roi Boo'], ['Donkey Kong', 'Donkey Kong (MKWorld mugshot).png'],
    ['Spike', 'Spike (MKWorld mugshot).png'], ['Cataquack', 'Cataquack (MKWorld mugshot).png', 'Catacouac'],
    ['Pianta', 'Pianta (MKWorld mugshot).png'], ['Rocky Wrench', 'Rocky Wrench (MKWorld mugshot).png', 'Torti Taupe'],
    ['Conkdor', 'Conkdor (MKWorld mugshot).png', 'Pico Condor'], ['Peepa', 'Peepa (MKWorld mugshot).png', 'Paltrak'],
    ['Swoop', 'Swoop (MKWorld mugshot).png', 'Swooper'], ['Fish Bone', 'Fish Bone (MKWorld mugshot).png', 'Ossec'],
    ['Coin Coffer', 'Coin Coffer (MKWorld mugshot).png', 'Crapognon'], ['Dolphin', 'Dolphin (MKWorld mugshot).png', 'Dauphin'],
    ["Chargin' Chuck", 'Chargin Chuck (MKWorld mugshot).png', 'Bill Dozer'],
  ], 'mkworld'),
  body: list('b', [
    ['Standard Kart', 'MKWorld Kart Standard Kart.png', 'Kart standard'], ['Rally Kart', 'MKWorld Kart Rally Kart.png', 'Kart rallye'],
    ['Plushbuggy', 'MKWorld Kart Plushbuggy.png', 'Rétro-ruban'], ['Baby Blooper', 'MKWorld Kart Baby Blooper.png', "P'tit Bloups"],
    ['Zoom Buggy', 'MKWorld Kart Zoom Buggy.png', 'Cara-buggy'], ["Chargin' Truck", 'MKWorld Kart Chargin Truck.png', 'Buggy Dozer'],
    ['Hot Rod', 'MKWorld Kart Hot Rod.png', 'Coupé fleur'], ['Ribbit Revster', 'MKWorld Kart Ribbit Revster.png', 'Turbo-rainette'],
    ['Roadster Royale', 'MKWorld Kart Roadster Royale.png', 'Cabriolet royal'], ['B Dasher', 'MKWorld Kart B Dasher.png', 'Intrépide'],
    ['Biddybuggy', 'MKWorld Kart Biddybuggy.png', 'Paracoccinelly'],
    ['Bowser Bruiser', 'MKWorld Kart Bowser Bruiser.png', 'Buggy Bowser'],
    ['Tiny Titan', 'MKWorld Kart Tiny Titan.png', 'Mini-monstre'], ['Reel Racer', 'MKWorld Kart Reel Racer.png', 'Festivalière'],
    ['Bumble V', 'MKWorld Kart Bumble V.png', 'Butineuse'], ['Carpet Flyer', 'MKWorld Kart Carpet Flyer.png', 'Tapis filant'],
    ['Cloud 9', 'MKWorld Kart Cloud 9.png', 'Kartocumulus'], ['Big Horn', 'MKWorld Kart Big Horn.png', 'Turbison'],
    ["Li'l Dumpy", "MKWorld Kart Li'l Dumpy.png", 'Récréabenne'], ['Pipe Frame', 'MKWorld Kart Pipe Frame.png', 'Rétro'],
    ['Billdozer', 'MKWorld Kart Billdozer.png', 'Bolide Bill'], ['Standard Bike', 'MKWorld Bike Standard Bike.png', 'Moto standard'],
    ['Rally Bike', 'MKWorld Bike Rally Bike.png', 'Moto rallye'], ['Cute Scoot', 'MKWorld Bike Cute Scoot.png', 'Scooter pop'],
    ['Mach Rocket', 'MKWorld Bike Mach Rocket.png', 'Supersonique'], ['Hyper Pipe', 'MKWorld Bike Hyper Pipe.png', 'Cyclotuyau'],
    ['Tune Thumper', 'MKWorld Bike Tune Thumper.png', 'Moto-K7'], ['W-Twin Chopper', 'MKWorld Bike W-Twin Chopper.png', 'Chopper W'],
    ['Fin Twin', 'MKWorld Bike Fin Twin.png', 'Koïnobolide'], ['R.O.B. H.O.G.', 'MKWorld Bike ROB HOG Famicom.png', 'Moto R.O.B.'],
    ['Dolphin Dasher', 'MKWorld Bike Dolphin Dasher.png', 'Dauphine'], ['Loco Moto', 'MKWorld Bike Loco Moto.png', 'Cyclovapeur'],
    ['Funky Dorrie', 'MKWorld Trike Funky Dorrie.png', 'Amphi-Dorrie'],
    ['Junkyard Hog', 'MKWorld Trike Junkyard Hog.png', 'Explomotrice'],
    ['Lobster Roller', 'MKWorld Trike Lobster Roller.png', "Langous'trike"],
    ['Blastronaut III', 'MKWorld Trike Blastronaut III.png', 'Torpitrike'],
    ['Mecha Trike', 'MKWorld Trike Mecha Trike.png', 'Automatrike'], ['Rallygator', 'MKWorld Trike Rallygator.png', 'Crocotrike'],
    ['Dread Sled', 'MKWorld Mobile Dread Sled.png', 'Pyroglisseur'],
    ['Stellar Sled', 'MKWorld Mobile Stellar Sled.png', 'Astroglisseur'],
  ], 'mkworld'),
};
const OWN_PARTS = { mk7: PARTS_MK7, mkds: PARTS_MKDS, mkwii: PARTS_MKWII, mkworld: PARTS_MKWORLD }; // games with their own lists; the others use the ones of Deluxe
// Icon used while a part of these games has none of its own: the same part in Mario Kart 8 Deluxe
// (the Paraglider of Mario Kart 7 is another one, from Zelda)
for (const [kind, parts] of Object.values(OWN_PARTS).flatMap(Object.entries)) {
  for (const p of parts) {
    p.nameFr ||= p.name;
    const same = PARTS[kind].find((x) => x.name === p.name);
    if (same && same.id !== 'g-paraglider') p.sharedImage = same.id;
  }
}

const ALL = [PARTS, ...Object.values(OWN_PARTS)].flatMap((parts) => Object.values(parts).flat());
const ownerOf = Object.fromEntries(Object.entries(OWN_PARTS).flatMap(([game, parts]) => Object.values(parts).flat().map((p) => [p.id, game])));
const byId = Object.fromEntries(ALL.map((p) => [p.id, p]));
// A known part, that this game has
const inGame = (id, game) => Boolean(byId[id]) && (ownerOf[id] || null) === (OWN_PARTS[game] ? game : null) && !(game === 'mk8' && NOT_IN_MK8.has(id));
const partsOf = (game) => Object.fromEntries(Object.entries(OWN_PARTS[game] || PARTS).map(([kind, list]) => [kind, list.filter((p) => inGame(p.id, game))]));
// Kinds of parts of a full combo in a game: ['character', 'body', 'tires', 'glider'], or ['character', 'body'] (Mario Kart DS, Wii and World)
const kindsOf = (game) => Object.keys(OWN_PARTS[game] || PARTS);
// The same in words, for the error messages
const comboText = (game) => (kindsOf(game).length === 4 ? 'character, body, tires and glider' : `character and ${GAME_BY_ID[game]?.bikes ? 'vehicle' : 'kart'}`);
// Mario Kart Wii: why this character cannot drive this vehicle (another size), or null
const sizeError = ({ character, body }) => {
  const [c, b] = [byId[character], byId[body]];
  return c?.size && b?.size && c.size !== b.size ? `${c.name} cannot drive this vehicle: ${b.name}.` : null;
};
module.exports = { PARTS, OWN_PARTS, ALL, byId, inGame, partsOf, kindsOf, comboText, sizeError };
