import type { Anchor, Core, Crystal, Enemy, Gate, Mine, Player, Point, Species } from './types'

export const WIDTH = 2400
export const HEIGHT = 1600

export function reef(...pairs: [number, number][]): Point[] {
  return pairs.map(([x, y]) => ({ x, y }))
}

// Four interlocking borders enclose the entire arena, including the corners.
// Interior ridges leave both an upper reconnaissance lane and a deeper shortcut.
export function buildRocks(): Point[][] {
  return [
    reef(
      [0, 0],
      [2400, 0],
      [2275, 115],
      [2190, 128],
      [2130, 111],
      [2068, 138],
      [1990, 108],
      [1940, 101],
      [1895, 118],
      [1834, 154],
      [1736, 162],
      [1680, 135],
      [1612, 150],
      [1536, 128],
      [1470, 85],
      [1398, 70],
      [1285, 95],
      [1248, 143],
      [1215, 206],
      [1160, 238],
      [1106, 220],
      [1082, 169],
      [1050, 148],
      [992, 145],
      [925, 102],
      [818, 120],
      [746, 88],
      [692, 77],
      [609, 95],
      [540, 86],
      [462, 59],
      [388, 68],
      [305, 95],
      [249, 130],
      [181, 148],
      [116, 108],
    ),
    reef(
      [0, 0],
      [116, 108],
      [127, 182],
      [93, 226],
      [102, 328],
      [144, 371],
      [153, 398],
      [118, 443],
      [101, 491],
      [128, 552],
      [193, 580],
      [254, 563],
      [327, 584],
      [350, 636],
      [398, 682],
      [369, 733],
      [283, 756],
      [237, 800],
      [183, 841],
      [124, 869],
      [98, 948],
      [144, 1016],
      [115, 1093],
      [127, 1140],
      [176, 1206],
      [139, 1245],
      [96, 1292],
      [103, 1382],
      [152, 1478],
      [0, 1600],
    ),
    reef(
      [0, 1600],
      [152, 1478],
      [236, 1461],
      [288, 1423],
      [348, 1429],
      [423, 1385],
      [491, 1391],
      [564, 1358],
      [604, 1310],
      [647, 1282],
      [696, 1302],
      [732, 1367],
      [794, 1385],
      [845, 1448],
      [938, 1488],
      [1000, 1478],
      [1094, 1504],
      [1158, 1474],
      [1226, 1412],
      [1292, 1400],
      [1360, 1446],
      [1437, 1461],
      [1523, 1450],
      [1638, 1486],
      [1710, 1441],
      [1753, 1388],
      [1821, 1382],
      [1893, 1440],
      [1980, 1486],
      [2090, 1482],
      [2156, 1445],
      [2246, 1462],
      [2400, 1600],
    ),
    reef(
      [2400, 1600],
      [2246, 1462],
      [2267, 1383],
      [2245, 1328],
      [2203, 1296],
      [2241, 1211],
      [2297, 1155],
      [2263, 1088],
      [2183, 1040],
      [2165, 964],
      [2229, 920],
      [2248, 849],
      [2198, 762],
      [2109, 744],
      [2073, 692],
      [2042, 649],
      [2063, 570],
      [2125, 552],
      [2182, 494],
      [2227, 491],
      [2260, 445],
      [2224, 388],
      [2229, 314],
      [2305, 228],
      [2275, 115],
      [2400, 0],
    ),
    // The leaning ledge below the starting basin.
    reef(
      [580, 700],
      [595, 625],
      [644, 601],
      [679, 555],
      [737, 540],
      [771, 565],
      [845, 562],
      [881, 623],
      [943, 658],
      [950, 692],
      [916, 759],
      [921, 812],
      [860, 836],
      [790, 821],
      [749, 854],
      [682, 825],
      [651, 780],
      [617, 764],
    ),
    // Sunken arch and saddle, framing the eastern grotto.
    reef(
      [1210, 565],
      [1235, 506],
      [1306, 494],
      [1342, 435],
      [1417, 415],
      [1450, 462],
      [1495, 455],
      [1563, 502],
      [1578, 564],
      [1535, 624],
      [1444, 657],
      [1408, 705],
      [1345, 704],
      [1314, 648],
      [1259, 628],
    ),
    reef(
      [1538, 966],
      [1582, 896],
      [1647, 879],
      [1717, 801],
      [1760, 807],
      [1809, 757],
      [1874, 746],
      [1906, 808],
      [1894, 884],
      [1928, 952],
      [1872, 1030],
      [1805, 1017],
      [1765, 1065],
      [1726, 1051],
      [1686, 1081],
      [1644, 1051],
      [1582, 1042],
    ),
    // A spur separates the mine field from the final sprint to the lock.
    reef(
      [960, 1104],
      [974, 1038],
      [1036, 1028],
      [1060, 981],
      [1113, 947],
      [1172, 974],
      [1197, 1016],
      [1268, 1036],
      [1286, 1091],
      [1245, 1161],
      [1186, 1144],
      [1150, 1197],
      [1088, 1190],
      [1054, 1142],
      [994, 1148],
    ),
  ]
}

export function buildPlayer(): Player {
  return {
    x: 410,
    y: 325,
    vx: 0,
    vy: 0,
    radius: 18,
    angle: 0.27,
    hp: 100,
    maxHp: 100,
    pressure: 100,
    noise: 0,
    thrust: 0,
    invulnerable: 0,
    boost: 0,
    dashTime: 0,
    dashCooldown: 0,
    pingCooldown: 0,
    pingInterval: 0.65,
    charge: 0,
    charging: false,
    hookCooldown: 0,
    decoys: 2,
    maxDecoys: 2,
    decoyCooldown: 0,
    ghostReady: false,
  }
}

export function sites(kind: string, coords: [number, number][]) {
  return coords.map(([x, y], i) => ({ id: kind + (i + 1), x, y, glow: 0 }))
}

export function buildAnchors(): Anchor[] {
  return sites('anchor', [
    [560, 161],
    [490, 575],
    [925, 435],
    [1104, 788],
    [1348, 326],
    [1746, 520],
    [2032, 853],
    [2080, 1162],
    [1524, 1220],
    [889, 1214],
    [317, 1050],
    [738, 942],
    [1482, 792],
  ]).map((site) => ({ ...site, kind: 'anchor' }))
}

export function buildCores(): Core[] {
  return sites('core', [
    [695, 405],
    [1980, 355],
    [585, 1140],
  ]).map((site) => ({ ...site, kind: 'core', collected: false }))
}

export function buildCrystals(): Crystal[] {
  return sites('crystal', [
    [223, 511],
    [845, 516],
    [1082, 285],
    [1493, 396],
    [2157, 454],
    [1936, 709],
    [1838, 1092],
    [1270, 1340],
    [799, 1316],
    [368, 818],
    [1198, 934],
  ]).map((site) => ({ ...site, kind: 'crystal', broken: false }))
}

export function buildMines(): Mine[] {
  return sites('mine', [
    [995, 337],
    [507, 867],
    [1158, 679],
    [1674, 331],
    [1900, 547],
    [1382, 965],
    [793, 1080],
    [1134, 1296],
    [1878, 1224],
  ]).map((site) => ({
    ...site,
    kind: 'mine',
    battery: false,
    vx: 0,
    vy: 0,
    radius: 16,
    alive: true,
    flight: 0,
  }))
}

export function buildEnemies(): Enemy[] {
  return sites('dart', [
    [785, 255],
    [1110, 493],
    [333, 923],
    [430, 1250],
    [897, 986],
    [1535, 280],
    [1850, 390],
    [1768, 633],
    [1410, 1144],
    [2069, 1020],
  ]).map((site, i) => spawn('dart', site.x, site.y, i))
}

const speciesStats = {
  dart: { radius: 14, hp: 42 },
  crab: { radius: 24, hp: 85 },
  angler: { radius: 29, hp: 120 },
  eel: { radius: 16, hp: 68 },
}

export function spawn(species: Species, x: number, y: number, index: number): Enemy {
  const angle = index % 2 === 0 ? Math.PI : 0
  return {
    id: species + (index + 1),
    x,
    y,
    glow: 0,
    species,
    armor: species === 'crab',
    harmonic: 0,
    segments: Array.from({ length: species === 'eel' ? 9 : 0 }, (_, i) => ({
      x: x - Math.cos(angle) * 10 * (i + 1),
      y,
    })),
    kind: 'enemy',
    vx: 0,
    vy: 0,
    ...speciesStats[species],
    alive: true,
    flight: 0,
    state: 'patrol',
    angle,
    home: { x, y },
    alert: 0,
    stun: 0,
    weak: 0,
    timer: 0,
    targetId: null,
  }
}

export function buildGate(): Gate {
  return { x: 2030, y: 1360, radius: 73, open: false }
}
