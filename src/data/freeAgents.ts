import { RosterPlayer } from '../types/game';

/**
 * Current 2026 NFL Free Agency pool (Madden NFL 27 ratings).
 * Zero overlap with active 32-team rosters; no retired players.
 * Players signed from Free Agency join live team rosters and dynamically update OVR / OFF / DEF / SPD.
 */
export const INITIAL_FREE_AGENTS: RosterPlayer[] = [
  // Wide Receivers
  { name: 'Tyreek Hill', position: 'WR', jersey: 10, ovr: 88, spd: 96 },
  { name: 'Amari Cooper', position: 'WR', jersey: 18, ovr: 84, spd: 90 },
  { name: 'DeAndre Hopkins', position: 'WR', jersey: 8, ovr: 83, spd: 87 },
  { name: 'Jauan Jennings', position: 'WR', jersey: 15, ovr: 82, spd: 89 },
  { name: 'Christian Kirk', position: 'WR', jersey: 13, ovr: 82, spd: 91 },
  { name: 'Darius Slayton', position: 'WR', jersey: 86, ovr: 81, spd: 93 },
  { name: 'Marquise Brown', position: 'WR', jersey: 5, ovr: 81, spd: 94 },
  { name: 'Tyler Lockett', position: 'WR', jersey: 16, ovr: 80, spd: 89 },

  // Cornerbacks & Safeties
  { name: 'Jaire Alexander', position: 'CB', jersey: 23, ovr: 87, spd: 93 },
  { name: 'Marshon Lattimore', position: 'CB', jersey: 23, ovr: 86, spd: 91 },
  { name: 'Justin Simmons', position: 'S', jersey: 31, ovr: 85, spd: 90 },
  { name: 'Stephon Gilmore', position: 'CB', jersey: 9, ovr: 83, spd: 89 },
  { name: 'Tyrann Mathieu', position: 'S', jersey: 32, ovr: 83, spd: 89 },
  { name: 'Rasul Douglas', position: 'CB', jersey: 31, ovr: 82, spd: 88 },
  { name: 'Mike Hilton', position: 'CB', jersey: 21, ovr: 82, spd: 89 },
  { name: "Tre'Davious White", position: 'CB', jersey: 27, ovr: 81, spd: 89 },
  { name: "Adoree' Jackson", position: 'CB', jersey: 22, ovr: 80, spd: 91 },

  // Pass Rushers & Defensive Tackles
  { name: 'Joey Bosa', position: 'EDGE', jersey: 97, ovr: 86, spd: 83 },
  { name: 'Haason Reddick', position: 'EDGE', jersey: 7, ovr: 84, spd: 88 },
  { name: 'Cameron Jordan', position: 'EDGE', jersey: 94, ovr: 83, spd: 79 },
  { name: 'Leonard Floyd', position: 'EDGE', jersey: 56, ovr: 82, spd: 85 },
  { name: 'Jadeveon Clowney', position: 'EDGE', jersey: 7, ovr: 82, spd: 85 },
  { name: 'Calais Campbell', position: 'DT', jersey: 93, ovr: 82, spd: 74 },
  { name: 'Linval Joseph', position: 'DT', jersey: 97, ovr: 79, spd: 72 },

  // Offensive Line
  { name: 'Taylor Decker', position: 'OL', jersey: 68, ovr: 86, spd: 71 },
  { name: 'Kevin Zeitler', position: 'OL', jersey: 70, ovr: 84, spd: 69 },
  { name: 'Cam Robinson', position: 'OL', jersey: 74, ovr: 83, spd: 72 },
  { name: 'Brandon Scherff', position: 'OL', jersey: 68, ovr: 82, spd: 70 },

  // Quarterbacks
  { name: 'Aaron Rodgers', position: 'QB', jersey: 8, ovr: 82, spd: 75 },
  { name: 'Kirk Cousins', position: 'QB', jersey: 8, ovr: 80, spd: 74 },
  { name: 'Jimmy Garoppolo', position: 'QB', jersey: 11, ovr: 79, spd: 77 },
  { name: 'Russell Wilson', position: 'QB', jersey: 3, ovr: 79, spd: 81 },
  { name: 'Justin Fields', position: 'QB', jersey: 1, ovr: 79, spd: 93 },
  { name: 'Daniel Jones', position: 'QB', jersey: 17, ovr: 78, spd: 87 },
  { name: 'Jameis Winston', position: 'QB', jersey: 2, ovr: 77, spd: 80 },

  // Running Backs
  { name: 'Joe Mixon', position: 'RB', jersey: 28, ovr: 84, spd: 89 },
  { name: 'Nick Chubb', position: 'RB', jersey: 24, ovr: 82, spd: 88 },
  { name: 'Najee Harris', position: 'RB', jersey: 22, ovr: 82, spd: 88 },
  { name: 'Rico Dowdle', position: 'RB', jersey: 5, ovr: 81, spd: 91 },

  // Linebackers
  { name: 'C.J. Mosley', position: 'LB', jersey: 57, ovr: 82, spd: 84 },
  { name: 'Eric Kendricks', position: 'LB', jersey: 54, ovr: 81, spd: 85 },
  { name: 'Kyzir White', position: 'LB', jersey: 7, ovr: 80, spd: 86 },

  // Tight Ends
  { name: 'Darren Waller', position: 'TE', jersey: 83, ovr: 81, spd: 87 },
  { name: 'Noah Fant', position: 'TE', jersey: 87, ovr: 80, spd: 88 },
  { name: 'Zach Ertz', position: 'TE', jersey: 86, ovr: 80, spd: 80 },
];
