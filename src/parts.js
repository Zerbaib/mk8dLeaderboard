// Mario Kart 8 Deluxe combo parts (time trials: colour variants of a character share the same stats, so only one entry each).
// file = image name on the Super Mario Wiki (mariowiki.com), used by scripts/download-part-images.js. Images © Nintendo.
const list = (kind, rows) => rows.map(([name, file]) => ({
  id: `${kind}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`, name, file,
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

const PARTS = { character: characters, body: bodies, tires, glider: gliders };
const ALL = [...characters, ...bodies, ...tires, ...gliders];
const byId = Object.fromEntries(ALL.map((p) => [p.id, p]));
module.exports = { PARTS, ALL, byId };
