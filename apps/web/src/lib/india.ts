/**
 * India as a tile map: one square per state or union territory, placed roughly where it is. Equal
 * squares keep Delhi and Goa as readable as Rajasthan. Codes are the ones on number plates.
 */
export interface StateTile {
  code: string;
  name: string;
  /** 1-based grid position. */
  col: number;
  row: number;
}

const GRID = [
  ". JK LA . . . . .",
  "PB CH HP UK . . . AR",
  "RJ HR DL UP BR SK AS NL",
  "GJ MP CG JH WB . ML MN",
  "DD MH TG OD . . TR MZ",
  "GA KA AP . . . . .",
  ". KL TN PY . . . .",
  "LD . . . . AN . .",
];

const NAMES: Record<string, string> = {
  AN: "Andaman and Nicobar Islands",
  AP: "Andhra Pradesh",
  AR: "Arunachal Pradesh",
  AS: "Assam",
  BR: "Bihar",
  CG: "Chhattisgarh",
  CH: "Chandigarh",
  DD: "Dadra and Nagar Haveli and Daman and Diu",
  DL: "Delhi",
  GA: "Goa",
  GJ: "Gujarat",
  HP: "Himachal Pradesh",
  HR: "Haryana",
  JH: "Jharkhand",
  JK: "Jammu and Kashmir",
  KA: "Karnataka",
  KL: "Kerala",
  LA: "Ladakh",
  LD: "Lakshadweep",
  MH: "Maharashtra",
  ML: "Meghalaya",
  MN: "Manipur",
  MP: "Madhya Pradesh",
  MZ: "Mizoram",
  NL: "Nagaland",
  OD: "Odisha",
  PB: "Punjab",
  PY: "Puducherry",
  RJ: "Rajasthan",
  SK: "Sikkim",
  TG: "Telangana",
  TN: "Tamil Nadu",
  TR: "Tripura",
  UK: "Uttarakhand",
  UP: "Uttar Pradesh",
  WB: "West Bengal",
};

/** Other spellings that customers and stores use. */
const ALIASES: Record<string, string> = {
  "nct of delhi": "DL",
  "new delhi": "DL",
  orissa: "OD",
  pondicherry: "PY",
  uttaranchal: "UK",
  "daman and diu": "DD",
  "dadra and nagar haveli": "DD",
  "jammu kashmir": "JK",
};

export const STATE_TILES: StateTile[] = GRID.flatMap((line, row) =>
  line
    .split(" ")
    .map((code, col) => ({ code, name: NAMES[code] ?? "", col: col + 1, row: row + 1 }))
    .filter((t) => t.code !== "."),
);

const BY_NAME = new Map(STATE_TILES.map((t) => [t.name.toLowerCase(), t.code]));

/** The state code for a name as typed in an address, or null when it is not recognised. */
export function stateCode(name: string): string | null {
  const key = name.trim().toLowerCase().replaceAll("&", "and").replace(/\s+/g, " ");
  return BY_NAME.get(key) ?? ALIASES[key] ?? null;
}
