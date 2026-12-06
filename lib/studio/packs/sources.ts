import "server-only";

export { packLookHint } from "./index";

// Built-in procedural generators (ids from lib/studio/clips/procedural.ts, a client module, so mirrored here).
export type ProceduralCollection = "night-drive" | "grain-film" | "neon" | "ocean" | "smoke" | "concrete";

export type PackSource = {
  pexels: string[]; // Pexels Videos search queries (needs PEXELS_API_KEY)
  commons: string[]; // Wikimedia Commons file search queries (keyless, CC/PD licensed)
  procedural: ProceduralCollection[]; // offline fallback, always works
};

const s = (pexels: string[], commons: string[], procedural: ProceduralCollection[]): PackSource => ({ pexels, commons, procedural });

export const PACK_SOURCES: Record<string, PackSource> = {
  // Curated looks
  abstract: s(["abstract art motion", "ink in water", "abstract liquid colors"], ["ink water", "abstract animation"], ["neon", "smoke"]),
  camcorder: s(["home video friends", "handheld candid people", "vintage camcorder"], ["home movie", "amateur video friends"], ["grain-film", "concrete"]),
  daydream: s(["dreamy light", "soft focus sunlight", "curtains wind sunlight"], ["clouds timelapse", "sunlight trees"], ["grain-film", "ocean"]),
  "night-life": s(["nightclub party", "night city lights", "party glitter"], ["nightlife", "night street lights"], ["night-drive", "neon"]),
  synthetic: s(["hypnotic loop", "3d abstract render", "kaleidoscope"], ["kaleidoscope", "fractal animation"], ["neon", "smoke"]),
  cinema: s(["cinematic film grain", "film projector", "melancholy window rain"], ["film projector", "rain window"], ["grain-film", "ocean"]),
  "vhs-dirt": s(["vhs footage", "old tape footage", "retro tv static"], ["vhs", "analog video"], ["grain-film", "night-drive"]),
  static: s(["tv static noise", "glitch distortion", "broken screen"], ["television static", "video noise"], ["smoke", "concrete"]),
  liminal: s(["empty hallway", "empty pool", "empty parking lot night"], ["empty corridor", "empty building"], ["concrete", "smoke"]),
  meadow: s(["meadow flowers wind", "grass field sunlight", "wildflowers"], ["meadow", "wildflowers"], ["grain-film", "ocean"]),
  glitter: s(["glitter sparkle", "disco ball", "sparkles bokeh"], ["glitter", "disco ball"], ["neon", "grain-film"]),
  cyberspace: s(["retro computer screen", "synthwave grid", "digital code"], ["computer animation", "screensaver"], ["neon"]),
  "digital-earth": s(["earth from space", "data visualization globe", "futuristic city"], ["earth from space", "ISS timelapse"], ["ocean", "neon"]),
  "digital-memories": s(["old home video", "digital camera footage", "family memories"], ["home video", "family film"], ["grain-film", "neon"]),
  skate: s(["skateboarding street", "skateboard tricks", "skate park"], ["skateboarding", "skatepark"], ["concrete", "night-drive"]),
  "whip-game": s(["sports car drifting", "car racing night", "fast car road"], ["car racing", "drifting car"], ["night-drive"]),
  bloom: s(["flowers blooming", "flower close up", "blossom timelapse"], ["flower timelapse", "blooming flower"], ["grain-film", "smoke"]),
  fashion: s(["fashion runway", "model walking", "fashion photoshoot"], ["fashion show", "catwalk"], ["concrete", "neon"]),
  nocturne: s(["gothic cathedral", "dark forest night", "candles dark"], ["cathedral interior", "candles"], ["smoke", "night-drive"]),
  "drift-smoke": s(["car burnout smoke", "drift car smoke", "tire smoke"], ["burnout", "drifting"], ["smoke", "night-drive"]),
  "tape-rewind": s(["retro 80s footage", "cassette tape", "vintage tv"], ["cassette", "1980s"], ["grain-film", "neon"]),
  "sd-card": s(["grainy camera footage", "point and shoot camera", "friends night flash"], ["amateur film", "digital camera"], ["grain-film", "concrete"]),
  // Stock footage
  "night-aesthetic": s(["night aesthetic city", "neon rain night", "noir street night"], ["city at night", "night rain street"], ["night-drive", "neon"]),
  driving: s(["night driving", "driving pov night", "highway night lights"], ["driving at night", "highway night"], ["night-drive"]),
  "dj-club": s(["dj mixing", "club lights crowd", "rave party"], ["disc jockey", "concert lights"], ["neon", "smoke"]),
  "abstract-light": s(["light leaks", "light rays abstract", "bokeh lights"], ["light rays", "bokeh"], ["neon", "smoke"]),
  "new-york-city": s(["new york city night", "times square", "manhattan streets"], ["New York City", "Times Square"], ["night-drive", "concrete"]),
  snow: s(["snow falling", "snowy forest", "winter snow slow motion"], ["snowfall", "snow forest"], ["smoke", "ocean"]),
  skies: s(["clouds timelapse", "sky clouds sunset", "blue sky clouds"], ["clouds timelapse", "sky"], ["ocean", "smoke"]),
  luxury: s(["luxury lifestyle", "champagne", "luxury car interior"], ["chandelier", "luxury hotel"], ["grain-film", "concrete"]),
  hometown: s(["small town street", "suburban neighborhood", "old town sunset"], ["small town", "village street"], ["grain-film", "concrete"]),
  tokyo: s(["tokyo night", "shibuya crossing", "tokyo neon streets"], ["Tokyo night", "Shibuya"], ["neon", "night-drive"]),
  flight: s(["airplane window view", "flying above clouds", "drone flight mountains"], ["aerial view", "flight clouds"], ["ocean", "smoke"]),
  studio: s(["recording studio", "analog synthesizer", "mixing console"], ["recording studio", "synthesizer"], ["grain-film", "smoke"]),
  space: s(["space nebula", "stars galaxy", "planet space"], ["nebula", "galaxy animation"], ["neon", "smoke"]),
  fields: s(["golden hour field", "wheat field sunset", "golden grass"], ["wheat field", "sunset field"], ["grain-film", "ocean"]),
  ocean: s(["ocean waves", "sea aerial", "underwater ocean"], ["ocean waves", "sea"], ["ocean"]),
  tropical: s(["tropical beach palm", "tropical jungle", "palm trees sunset"], ["tropical beach", "palm trees"], ["ocean", "grain-film"]),
  forest: s(["forest trees", "forest sunlight", "misty forest"], ["forest", "woods"], ["grain-film", "smoke"]),
};

export function packSource(id: string): PackSource {
  return PACK_SOURCES[id] ?? s([], [], ["night-drive"]);
}
