/** A league the app knows how to browse. `sport` + `key` map directly onto ESPN URL segments. */
export interface League {
  key: string;
  sport: string;
  name: string;
  short: string;
}

export interface TeamRef {
  id: string;
  name: string;
  abbreviation?: string;
  logo?: string;
  /** Hex colour without the leading '#'. */
  color?: string;
  /** ESPN's alternate team colour (hex, no '#'), used when two teams' colours look alike. */
  altColor?: string;
  /** College: poll rank (AP Top 25) when ranked. */
  rank?: number;
}

/** Enough to uniquely identify a player at ESPN. */
export interface PlayerRef {
  id: string;
  sport: string;
  league: string;
}

export interface PlayerSummary extends PlayerRef {
  name: string;
  shortName?: string;
  headshot?: string;
  position?: string;
  jersey?: string;
  team?: TeamRef;
  active?: boolean;
}

export interface StatHighlight {
  label: string;
  name: string;
  displayName: string;
  value: string;
  rank?: string;
  /** The league ranks this stat and has a top-25 list for it (`api.leaders`). */
  leaders?: boolean;
}

/** One row of a stat leaderboard: a player, their value and their league rank ("Tied-7th"). */
export interface LeaderRow {
  rank: number;
  /** "9th", "Tied-7th": ESPN's wording on the player card. */
  rankLabel: string;
  value: string;
  player: PlayerSummary;
}

/** The league's top players for one season stat (the stat tiles on a player card). */
export interface Leaderboard {
  /** ESPN stat name, e.g. "passingYards". */
  stat: string;
  label: string;
  displayName: string;
  /** "2026 Regular Season" */
  season?: string;
  /** How many players qualify for the ranking. */
  total: number;
  /** The top 25, in rank order. */
  rows: LeaderRow[];
  /** The requested player when they rank outside `rows`. */
  player?: LeaderRow;
}

/** A stat table: column metadata plus one row per split (season, career, last 5, ...). */
export interface StatTable {
  labels: string[];
  names: string[];
  displayNames: string[];
  rows: { name: string; values: string[] }[];
}

export interface GameCompetitor {
  id?: string;
  abbreviation?: string;
  name?: string;
  logo?: string;
  score?: string;
  winner?: boolean;
  homeAway?: 'home' | 'away';
}

export interface GameInfo {
  id: string;
  date: string;
  name: string;
  shortName?: string;
  /** 'pre' | 'in' | 'post' */
  state?: string;
  statusText?: string;
  competitors: GameCompetitor[];
  url?: string;
}

/** Current injury / availability report. */
export interface InjuryReport {
  /** As ESPN reports it: "Out", "Day-To-Day", "Questionable", "Doubtful", "Injured Reserve"… */
  status: string;
  /** `out` = won't play (red), `questionable` = game-time decision (yellow). */
  severity: 'out' | 'questionable';
  /** e.g. "Hand" */
  type?: string;
  side?: string;
  note?: string;
  returnDate?: string;
  date?: string;
}

export interface PlayerDetail extends PlayerSummary {
  age?: number;
  height?: string;
  weight?: string;
  birthPlace?: string;
  birthDate?: string;
  experience?: string;
  draft?: string;
  /** College the player went to (ESPN `college`), e.g. "Kentucky". */
  college?: string;
  /** First season in the league (ESPN `debutYear`, the start year for seasons that span two years). */
  debutYear?: number;
  /** Year drafted, from the draft line. */
  draftYear?: number;
  status?: string;
  injury?: InjuryReport;
  highlightsTitle?: string;
  highlights: StatHighlight[];
  stats?: StatTable;
  /** Either the upcoming game or, if none is scheduled, the most recent one. */
  game?: GameInfo;
  gameLabel?: string;
  espnUrl?: string;
}

export interface GameLogEntry {
  eventId: string;
  date: string;
  atVs?: string;
  result?: string;
  score?: string;
  opponent?: TeamRef;
  values: string[];
}

export interface GameLog {
  season?: string;
  labels: string[];
  names: string[];
  displayNames: string[];
  games: GameLogEntry[];
}

export interface WatchlistEntry extends PlayerSummary {
  addedAt: string;
}

export interface FeedCard {
  player: PlayerSummary;
  injury?: InjuryReport;
  highlights: StatHighlight[];
  game?: GameInfo;
  gameLabel?: string;
  lastGame?: GameLogEntry;
  lastGameLabels?: string[];
  error?: string;
}

export interface RosterGroup {
  name: string;
  players: PlayerSummary[];
}

export interface Roster {
  team: TeamRef;
  groups: RosterGroup[];
}

export interface ApiError {
  error: string;
}

// ---------------------------------------------------------------- auth

export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

/** Returned after a correct password (or sign-up / reset request): a code was emailed. */
export interface AuthChallenge {
  challengeId: string;
  /** Masked address the code went to, e.g. "m•••@gmail.com". */
  sentTo: string;
  expiresAt: string;
  purpose: 'login' | 'signup' | 'reset';
}

export interface AuthSession {
  token: string;
  user: User;
}

// ---------------------------------------------------------------- timeline

export interface TimelineEvent {
  id: string;
  date: string;
  player: PlayerSummary;
  /** The player's current injury report (Out, Questionable…), when there is one. */
  injury?: InjuryReport;
  game: GameLogEntry;
  /** Column labels for `game.values`. */
  labels: string[];
}

// ---------------------------------------------------------------- today / live

/** One box-score category for a player in a single game (NFL/MLB split stats by category). */
export interface TodayStatLine {
  category?: string;
  labels: string[];
  values: string[];
}

/** Sportsbook lines for a game (DraftKings via ESPN), when available. */
export interface GameOdds {
  provider?: string;
  /** e.g. "SA -8.5" */
  spreadText?: string;
  /** Points the favorite gives (positive). */
  spread?: number;
  /** Abbreviation of the favorite. */
  favorite?: string;
  overUnder?: number;
  overOdds?: number;
  underOdds?: number;
  awayMoneyline?: number;
  homeMoneyline?: number;
}

/** A tracked player's game today: live, finished or still to come. */
export interface TodayGame {
  id: string;
  eventId: string;
  player: PlayerSummary;
  /** 'pre' | 'in' | 'post' */
  state: 'pre' | 'in' | 'post';
  date: string;
  /** "6:27 - 4th", "Final", "7:30 PM ET"… */
  statusText: string;
  competitors: GameCompetitor[];
  /** The player's team id, to tell which competitor is theirs. */
  teamId?: string;
  stats: TodayStatLine[];
  didNotPlay?: boolean;
  odds?: GameOdds;
  /** The player is on ESPN's injury report for this game (Out, Questionable…) or got hurt during it. */
  injury?: {
    status: string;
    /** Where (e.g. "Right Ankle"), or when it happened for an in-game injury (e.g. "Q2 11:13"). */
    detail?: string;
    severity: 'out' | 'warn';
    inGame?: boolean;
  };
  url?: string;
}

/** One team in a scoreboard game. */
export interface ScoreboardTeam extends GameCompetitor {
  shortName?: string;
  /** Season record, e.g. "8-1". */
  record?: string;
  /** Poll rank (college), 1-25. */
  rank?: number;
  color?: string;
  /** College: the team's conference (ESPN group id), for the league page's conference filter. */
  conferenceId?: string;
}

/** Any game on a league's scoreboard for a day (the Games page), tracked players or not. */
export interface ScoreboardGame {
  /** `${league}:${eventId}` */
  id: string;
  eventId: string;
  sport: string;
  league: string;
  date: string;
  state: 'pre' | 'in' | 'post';
  /** "6:27 - 4th", "Final", "7:30 PM ET"… */
  statusText: string;
  competitors: ScoreboardTeam[];
  /** Networks, e.g. "ESPN, ABC". */
  broadcast?: string;
  /** True when a network airs it nationally (used to pick "top games"). */
  national?: boolean;
  venue?: string;
  /** Event note such as a tournament or bowl name. */
  note?: string;
  odds?: GameOdds;
  /** A postseason game. */
  postseason?: boolean;
  /** Playoff series standing: "BOS leads series 2-1", with each team's wins. */
  series?: { summary?: string; completed?: boolean; wins: Record<string, number> };
}

/** One player's injury report, for the strip above each league on the Games page. */
export interface InjuryItem {
  id: string;
  league: string;
  player: PlayerSummary;
  injury: InjuryReport;
}

// ---------------------------------------------------------------- box score

export interface BoxScoreAthlete {
  id: string;
  name: string;
  shortName?: string;
  headshot?: string;
  position?: string;
  jersey?: string;
  starter?: boolean;
  didNotPlay?: boolean;
  /** e.g. "COACH'S DECISION" */
  reason?: string;
  stats: string[];
}

export interface BoxScoreCategory {
  /** "Passing", "Batting"… (absent when a sport has a single table, like basketball). */
  name?: string;
  labels: string[];
  descriptions?: string[];
  athletes: BoxScoreAthlete[];
  totals?: string[];
}

export interface BoxScoreTeam {
  team: TeamRef;
  homeAway?: 'home' | 'away';
  score?: string;
  winner?: boolean;
  record?: string;
  /** Points per period / quarter / inning / half. */
  linescores: string[];
  categories: BoxScoreCategory[];
}

/** One team's side of a match preview (before kickoff / tip-off). */
export interface PreviewTeam {
  teamId: string;
  /** ESPN's matchup predictor, 0-100. */
  winChance?: number;
  /** Home or road record, e.g. "6-4". */
  splitRecord?: string;
  /** Season leaders: points, assists, rebounds / passing, rushing… */
  leaders: { label: string; value: string; player: PlayerSummary }[];
  injuries: { player: PlayerSummary; status: string; detail?: string }[];
  /** Most recent first. */
  lastFive: { result?: string; score?: string; opponent?: string; atVs?: string; date?: string }[];
}

/** Pre-game extras on a box score: shown as the match preview until the game starts. */
export interface GamePreview {
  headline?: string;
  description?: string;
  /** e.g. "DET leads series 1-0" */
  series?: string;
  broadcast?: string;
  /** Away first, then home (same order as BoxScore.teams). */
  teams: PreviewTeam[];
}

/** One score in a game (touchdowns, field goals, goals, runs…), oldest first. */
export interface ScoringPlay {
  id: string;
  period: number;
  /** Game clock when it happened, e.g. "7:56" (absent in baseball). */
  clock?: string;
  teamId?: string;
  /** Short kind, e.g. "TD", "FG", "Goal". */
  type?: string;
  text: string;
  awayScore?: number;
  homeScore?: number;
  /** Athletes ESPN lists on the play, to pick out a player's own scores. */
  athleteIds: string[];
  /** Football: the drive that ended in this score, plays in order. */
  drive?: ScoringDrive;
}

export interface ScoringDrive {
  /** e.g. "8 plays, 65 yards, 4:00". */
  summary?: string;
  plays: { id: string; period: number; clock?: string; text: string }[];
}

/** One play in the play-by-play (newest first in BoxScore.plays). */
export interface GamePlay {
  id: string;
  period: number;
  /** Game clock, e.g. "7:56" or "10.7" (absent in baseball / soccer commentary). */
  clock?: string;
  teamId?: string;
  text: string;
  awayScore?: number;
  homeScore?: number;
  /** The play changed the score. */
  scoring?: boolean;
  athleteIds: string[];
}

/** Live football: where the ball is and what the offense faces (from the latest play). */
export interface FootballSituation {
  /** Team id of the offense. */
  possession?: string;
  down?: number;
  distance?: number;
  /** Yards the offense needs to reach the end zone (0-100). */
  yardsToEndzone?: number;
  /** e.g. "3rd & 7 at KC 35" */
  downDistanceText?: string;
  /** e.g. "KC 35" */
  possessionText?: string;
  isRedZone?: boolean;
  lastPlay?: string;
  /** Current drive, e.g. "6 plays, 41 yards, 3:12". */
  drive?: string;
}

export interface BoxScore {
  eventId: string;
  sport: string;
  league: string;
  /** 'pre' | 'in' | 'post' */
  state: 'pre' | 'in' | 'post';
  statusText: string;
  date: string;
  venue?: string;
  /** Where to watch, e.g. "ESPN, NBA League Pass". */
  broadcast?: string;
  /** Away team first, then home. */
  teams: BoxScoreTeam[];
  odds?: GameOdds;
  url?: string;
  /** Only before the game starts. */
  preview?: GamePreview;
  /** Every score so far, oldest first (sports where ESPN lists them). */
  scoringPlays?: ScoringPlay[];
  /** The latest plays, newest first (capped; sports where ESPN has play-by-play). */
  plays?: GamePlay[];
  /** Football, while the game is on. */
  situation?: FootballSituation;
  /** Basketball: every shot from the floor with its spot on the court (free throws left out). */
  shots?: CourtShot[];
}

/**
 * A basketball shot. x: 0–50 ft across the court; y: feet out from the basket's baseline end (rim ≈ y 1),
 * both as ESPN gives them for a half court.
 */
export interface CourtShot {
  id: string;
  x: number;
  y: number;
  teamId?: string;
  made: boolean;
  /** 2 or 3. */
  value: number;
  period: number;
}

/** A scheduled game for a player's team (the Upcoming tab). */
export interface UpcomingGame {
  eventId: string;
  date: string;
  /** False when ESPN only knows the day, not the start time. */
  timeValid: boolean;
  teamId?: string;
  competitors: GameCompetitor[];
  venue?: string;
  broadcast?: string;
  /** "Regular Season", "Postseason"… */
  seasonType?: string;
  odds?: GameOdds;
}

/** An upcoming game on the combined schedule of the tracked players (Games page "Up next"). */
export interface ScheduleGame extends UpcomingGame {
  sport: string;
  league: string;
  /** Tracked players taking part (both teams). */
  players: PlayerSummary[];
}

/** Closing lines + final score for a past game (Previous tab rows). */
export interface GameLines {
  eventId: string;
  state: 'pre' | 'in' | 'post';
  competitors: GameCompetitor[];
  odds?: GameOdds;
}

/** One of a trending player's key stats for the week, e.g. { label: 'PPG', value: '31.3' }. */
export interface TrendingStat {
  label: string;
  value: string;
}

/** A player on the Trending list (`api.trending`). */
export interface TrendingPlayer {
  rank: number;
  player: PlayerSummary;
  /** Trend score, 0-100 (see TRENDING_FORMULA). */
  score: number;
  /** Games played in the window. */
  games: number;
  /** Up to four key stats for the week. */
  stats: TrendingStat[];
  /** ESPN news stories about the player in the window. */
  news: number;
}

// ---------------------------------------------------------------- league: standings, brackets, schedule

export interface StandingsColumn {
  key: string;
  label: string;
}

export interface StandingsRow {
  team: TeamRef;
  seed?: number;
  /** ESPN clinch mark: x, y, z, e … */
  clinch?: string;
  /** Column key → display value. */
  stats: Record<string, string>;
}

/** League standings: one table per conference / division / table. */
export interface Standings {
  league: string;
  season?: string;
  columns: StandingsColumn[];
  /** conferenceId: the top-level conference a table belongs to (college), for the conference filter. */
  groups: { name: string; conferenceId?: string; rows: StandingsRow[] }[];
  /** NFL: the same teams by division (AFC East …), place in the division as `seed`. */
  divisions?: { name: string; rows: StandingsRow[] }[];
  /** College: every conference, for the filter chips (short = "SEC", "Big Ten"). */
  conferences?: { id: string; name: string; short: string }[];
  /** College: the AP Top 25 (or the first poll ESPN lists). */
  poll?: { name: string; rows: PollRow[] };
}

export interface PollRow {
  rank: number;
  previous?: number;
  team: ScoreboardTeam;
  record?: string;
  points?: number;
  firstPlaceVotes?: number;
}

/** Two teams in a bracket: one game, or a playoff series. */
export interface BracketMatchup {
  id: string;
  /** What the game is, when the round alone doesn't say: a bowl, a conference title game. */
  label?: string;
  teams: ScoreboardTeam[];
  /** Series wins by team id (playoffs). */
  wins?: Record<string, number>;
  summary?: string;
  winnerId?: string;
  games: ScoreboardGame[];
}

export interface BracketRound {
  name: string;
  matchups: BracketMatchup[];
}

/** A knockout: NBA Cup, playoffs, March Madness … grouped by conference / region where there is one. */
export interface Bracket {
  name: string;
  /** College: conferences of the teams in it, and whether any is ranked (for the filters). */
  conferenceIds?: string[];
  ranked?: boolean;
  groups: { name?: string; rounds: BracketRound[] }[];
}

/** One game on a team's season schedule (`api.teamSchedule`). */
export interface TeamScheduleGame {
  eventId: string;
  date: string;
  /** False when the start time is still TBD. */
  timeValid: boolean;
  state: 'pre' | 'in' | 'post';
  statusText?: string;
  home: boolean;
  opponent: TeamRef;
  teamScore?: string;
  oppScore?: string;
  result?: 'W' | 'L' | 'T';
  /** The team's record after this game. */
  record?: string;
  broadcast?: string;
  /** e.g. "Regular Season", "Postseason". */
  seasonType?: string;
}

/** A team's season: record, standing and every game. */
export interface TeamSchedule {
  team: TeamRef;
  record?: string;
  standing?: string;
  /** e.g. "2026-27". */
  season?: string;
  games: TeamScheduleGame[];
}

/** One team's players ranked by the week's trend score (`api.teamTrending`). */
export interface TeamTrending {
  teamId: string;
  players: TrendingPlayer[];
}

/** The week's top 25 trending players, for one league or all of them. */
export interface TrendingBoard {
  /** League key, or undefined for all leagues. */
  league?: string;
  /** First and last day of the window (YYYY-MM-DD, US Eastern). */
  from: string;
  to: string;
  /** When the server last rebuilt it (ISO). */
  updated: string;
  players: TrendingPlayer[];
}

/** One career stat category (Averages, Passing, Batting…): a row per season, newest first, then "Career". */
export interface CareerCategory {
  /** ESPN category name, e.g. "averages" */
  name: string;
  /** "Regular Season Averages", "Passing" */
  title: string;
  /** First column is the team; row names are the seasons ("2025-26") and "Career". */
  table: StatTable;
}

/** Season-by-season career stats (`api.career`). Empty when ESPN has none (e.g. soccer). */
export interface CareerStats {
  categories: CareerCategory[];
}

/** "StatLine Player Insight": a short read on where a player is headed (`api.insight`). */
export interface PlayerInsight {
  trend: 'up' | 'down' | 'steady';
  /** "Trending up", "Cooling off", "Holding steady" */
  label: string;
  /** A few plain sentences: form, profile, buzz (and draft outlook for college players). */
  text: string;
  updated: string;
}
