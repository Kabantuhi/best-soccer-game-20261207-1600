// Field, teams, timing and tuning for Nusantara Night League — Garuda vs Komodo.
// All units are pixels and seconds on a 1280x720 canvas. Nothing here touches the network.
export const VIEW = { width: 1280, height: 720 };

// The pitch: a night-stadium bowl surrounds it on all four sides.
export const PITCH = { left: 96, right: 1184, top: 104, bottom: 616 };
export const GOAL = { mouthTop: 296, mouthBottom: 424, depth: 22, post: 6 };

export const STEP = 1 / 60;

// A half is 60 real seconds and shows as 45 match minutes (1 match minute = 4/3 real seconds).
export const HALF_SECONDS = 60;
export const MATCH_MINUTES_PER_HALF = 45;

export const BALL = { radius: 7, friction: 1.55, shotSpeed: 570, passSpeed: 400, maxSpeed: 620 };
export const PLAYER = { radius: 13, speed: 168, withBall: 142, keeperSpeed: 158, accel: 1400 };
export const TACKLE = { reach: 20, holdSeconds: 0.55, pickupRadius: 19, pickupCooldown: 0.3 };
export const KEEPER = { lineX: 26, trackClamp: 52, rushRadius: 130, diveSpeed: 260, catchRadius: 18 };

// Phase timers (seconds).
export const TIMERS = { kickoff: 1.2, goal: 2.8, deadBall: 1.0, half: 6.0 };

export const TEAMS = {
  GAR: {
    key: 'GAR',
    name: 'GARUDA',
    fullName: 'Garuda Nusantara',
    shirt: '#d92626',
    shirtDark: '#8f1414',
    shorts: '#f5f2e8',
    trim: '#ffffff',
    attack: 1, // attacks the right goal in the first half
  },
  KOM: {
    key: 'KOM',
    name: 'KOMODO',
    fullName: 'Komodo Selatan',
    shirt: '#0f7a4d',
    shirtDark: '#075232',
    shorts: '#101418',
    trim: '#ffd23e',
    attack: -1,
  },
};

// Roles: goalkeeper, defender, two midfielders, forward. Homes are fractions of the pitch
// measured from the team's own goal line toward the opponent's (u: 0 = own line, 1 = opp line;
// v: 0 = top touchline, 1 = bottom touchline). The controlled player is GARUDA's #9.
export const ROLES = [
  { role: 'GK', num: 1, name: 'AGUS', u: 0.045, v: 0.5 },
  { role: 'DF', num: 4, name: 'DEWA', u: 0.24, v: 0.5 },
  { role: 'MF', num: 7, name: 'RIZKY', u: 0.44, v: 0.28 },
  { role: 'MF', num: 8, name: 'FAJAR', u: 0.44, v: 0.72 },
  { role: 'FW', num: 9, name: 'BIMA', u: 0.62, v: 0.5 },
];

export const BEST_KEY = 'nusantara-night-league-best';
export const TITLE = 'NUSANTARA NIGHT LEAGUE';
export const SUBTITLE = 'Garuda vs Komodo — a five-a-side night match';
