export const ZODIAC_SIGNS = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
] as const;

export type ZodiacSign = (typeof ZODIAC_SIGNS)[number];

export interface ParsedTwinCard {
  twinCity: string;
  twinCountry: string;
  twinAge: number | null;
  twinZodiac: string;
  twinJoinYear: number | null;
  twinListeningTime: string;
  coreArtist: string;
  standoutArtist: string;
  sharedArtistCount: number | null;
  topGenre: string;
  repeatTrack: string;
  repeatTrackArtist: string;
  repeatTrackPlays: number | null;
  recommendedTrack: string;
  recommendedTrackArtist: string;
}

export interface UserSubmission extends ParsedTwinCard {
  displayName: string;
  selfCity: string;
  selfCountry: string;
  selfAge: number;
  selfZodiac: string;
  selfJoinYear: number | null;
  selfListeningTime: string;
  socialHandle: string;
  isAdultConfirmed: boolean;
  emailAlertsEnabled: boolean;
}

export interface ProfileRecord {
  id: string;
  display_name: string;
  self_city: string;
  self_country: string;
  self_country_norm: string;
  self_age: number;
  self_zodiac: string;
  self_zodiac_norm: string;
  self_join_year: number | null;
  self_listening_time: string | null;
  social_handle?: string | null;
  twin_city: string | null;
  twin_country: string;
  twin_country_norm: string;
  twin_age: number | null;
  twin_zodiac: string;
  twin_zodiac_norm: string;
  twin_join_year: number | null;
  twin_listening_time: string | null;
  core_artist: string;
  standout_artist: string | null;
  shared_artist_count: number | null;
  top_genre: string | null;
  repeat_track: string | null;
  repeat_track_artist: string | null;
  repeat_track_plays: number | null;
  recommended_track: string | null;
  recommended_track_artist: string | null;
}

export interface MatchCandidate {
  matchId: string;
  profileId: string;
  matchType: "exact_twin" | "audio_cousin";
  score: number;
  confidenceLabel: string;
  displayName: string;
  city: string;
  country: string;
  age: number;
  zodiac: string;
  joinYear: number | null;
  listeningTime: string | null;
  coreArtist: string;
  standoutArtist: string | null;
  topGenre: string | null;
  repeatTrack: string | null;
  sharedReasons: string[];
  isConfirmedTwin: boolean;
  myTwinConfirmed: boolean;
  otherTwinConfirmed: boolean;
  myHandleRevealed: boolean;
  otherHandleRevealed: boolean;
  revealedHandle: string | null;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  senderId: string;
  senderName: string;
  body: string;
  trackUrl?: string | null;
  trackTitle?: string | null;
  createdAt: string;
  isMe: boolean;
}
