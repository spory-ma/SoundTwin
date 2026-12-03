import { MatchCandidate, ProfileRecord, UserSubmission } from "./types";

const COUNTRY_ALIASES: Record<string, string> = {
  us: "united states",
  usa: "united states",
  "u.s.": "united states",
  "u.s.a.": "united states",
  "united states of america": "united states",
  america: "united states",
  uk: "united kingdom",
  "u.k.": "united kingdom",
  britain: "united kingdom",
  "great britain": "united kingdom",
  england: "united kingdom",
  "south korea": "south korea",
  korea: "south korea",
  "republic of korea": "south korea",
  deutschland: "germany",
  brasil: "brazil",
  espana: "spain",
  nippon: "japan",
  uae: "united arab emirates",
  nz: "new zealand",
  aus: "australia",
  can: "canada",
  mex: "mexico",
};

export function normalizeText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeCountry(value: string | null | undefined): string {
  const clean = normalizeText(value);
  return COUNTRY_ALIASES[clean] ?? clean;
}

export function normalizeZodiac(value: string | null | undefined): string {
  return normalizeText(value);
}

function artistOrTrackMatches(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  // Guard length ratio so a long crafted string cannot substring-match arbitrary artists
  const shorter = Math.min(na.length, nb.length);
  const longer = Math.max(na.length, nb.length);
  return shorter >= 4 && longer <= shorter * 2 && (na.includes(nb) || nb.includes(na));
}

function getArtistSet(p: Pick<ProfileRecord, "core_artist" | "standout_artist">): string[] {
  return [p.core_artist, p.standout_artist].filter((x): x is string => Boolean(x && x.trim()));
}

function getTrackSet(p: Pick<ProfileRecord, "repeat_track" | "recommended_track">): string[] {
  return [p.repeat_track, p.recommended_track].filter((x): x is string => Boolean(x && x.trim()));
}

export function submissionToProfileRecord(id: string, sub: UserSubmission): ProfileRecord {
  return {
    id,
    display_name: sub.displayName.trim() || "Music Lover",
    self_city: sub.selfCity.trim(),
    self_country: sub.selfCountry.trim(),
    self_country_norm: normalizeCountry(sub.selfCountry),
    self_age: sub.selfAge,
    self_zodiac: sub.selfZodiac.trim(),
    self_zodiac_norm: normalizeZodiac(sub.selfZodiac),
    self_join_year: sub.selfJoinYear,
    self_listening_time: sub.selfListeningTime.trim() || null,
    social_handle: sub.socialHandle.trim() || null,
    twin_city: sub.twinCity.trim() || null,
    twin_country: sub.twinCountry.trim(),
    twin_country_norm: normalizeCountry(sub.twinCountry),
    twin_age: sub.twinAge,
    twin_zodiac: sub.twinZodiac.trim(),
    twin_zodiac_norm: normalizeZodiac(sub.twinZodiac),
    twin_join_year: sub.twinJoinYear,
    twin_listening_time: sub.twinListeningTime.trim() || null,
    core_artist: sub.coreArtist.trim(),
    standout_artist: sub.standoutArtist.trim() || null,
    shared_artist_count: sub.sharedArtistCount,
    top_genre: sub.topGenre.trim() || null,
    repeat_track: sub.repeatTrack.trim() || null,
    repeat_track_artist: sub.repeatTrackArtist.trim() || null,
    repeat_track_plays: sub.repeatTrackPlays,
    recommended_track: sub.recommendedTrack.trim() || null,
    recommended_track_artist: sub.recommendedTrackArtist.trim() || null,
  };
}

function scoreOneWayIdentity(
  seeker: ProfileRecord,
  candidate: ProfileRecord
): {
  countryMatches: boolean;
  zodiacMatches: boolean;
  ageMatches: boolean;
  points: number;
  reasons: string[];
} {
  const countryMatches = Boolean(
    seeker.twin_country_norm &&
      candidate.self_country_norm &&
      seeker.twin_country_norm === candidate.self_country_norm
  );
  if (!countryMatches) {
    return { countryMatches: false, zodiacMatches: false, ageMatches: false, points: 0, reasons: [] };
  }

  let points = 15;
  const reasons: string[] = [];

  // Star sign (additive bonus — never a hard dealbreaker for cusps/typos)
  const zodiacMatches = Boolean(
    seeker.twin_zodiac_norm &&
      candidate.self_zodiac_norm &&
      seeker.twin_zodiac_norm === candidate.self_zodiac_norm
  );
  if (zodiacMatches) {
    points += 10;
    reasons.push(`Star sign: ${candidate.self_zodiac}`);
  }

  // Age (additive bonus — never hard-rejects fake Spotify birth years!)
  let ageMatches = false;
  if (seeker.twin_age !== null) {
    const diff = Math.abs(seeker.twin_age - candidate.self_age);
    if (diff === 0) {
      ageMatches = true;
      points += 10;
    } else if (diff <= 2) {
      ageMatches = true;
      points += 6;
    }
  }

  // Join year (optional bonus — never hard-rejects)
  if (seeker.twin_join_year !== null && candidate.self_join_year !== null) {
    const yearDiff = Math.abs(seeker.twin_join_year - candidate.self_join_year);
    if (yearDiff === 0) {
      points += 8;
      reasons.push(`Joined ${candidate.self_join_year}`);
    } else if (yearDiff === 1) {
      points += 4;
    }
  }

  // City bonus if both present
  if (
    seeker.twin_city &&
    candidate.self_city &&
    artistOrTrackMatches(seeker.twin_city, candidate.self_city)
  ) {
    points += 8;
    reasons.push(`City match: ${candidate.self_city}`);
  }

  return { countryMatches: true, zodiacMatches, ageMatches, points, reasons };
}

export function evaluateMatch(
  me: ProfileRecord,
  other: ProfileRecord
): { matchType: "exact_twin" | "audio_cousin"; score: number; sharedReasons: string[] } | null {
  if (me.id === other.id) return null;

  const sharedReasons: string[] = [];
  let musicScore = 0;

  const myArtists = getArtistSet(me);
  const otherArtists = getArtistSet(other);
  const matchedArtists = new Set<string>();

  for (const a of myArtists) {
    for (const b of otherArtists) {
      if (artistOrTrackMatches(a, b)) {
        const key = normalizeText(a);
        if (!matchedArtists.has(key)) {
          matchedArtists.add(key);
          const isStandout =
            artistOrTrackMatches(a, me.standout_artist) ||
            artistOrTrackMatches(b, other.standout_artist);
          musicScore += isStandout ? 30 : 25;
          sharedReasons.push(`Shared artist: ${a}`);
        }
      }
    }
  }

  const myTracks = getTrackSet(me);
  const otherTracks = getTrackSet(other);
  let exactRepeatTrackMatch = false;
  for (const t1 of myTracks) {
    for (const t2 of otherTracks) {
      if (artistOrTrackMatches(t1, t2)) {
        musicScore += 35;
        sharedReasons.push(`Shared track: ${t1}`);
        if (
          me.repeat_track &&
          other.repeat_track &&
          artistOrTrackMatches(me.repeat_track, other.repeat_track)
        ) {
          exactRepeatTrackMatch = true;
          if (
            me.repeat_track_plays !== null &&
            other.repeat_track_plays !== null &&
            me.repeat_track_plays === other.repeat_track_plays
          ) {
            musicScore += 20;
            sharedReasons.push(`Both played ${me.repeat_track} ${me.repeat_track_plays}×`);
          }
        }
        break;
      }
    }
  }

  const exactSharedCountMatch = Boolean(
    me.shared_artist_count !== null &&
      other.shared_artist_count !== null &&
      me.shared_artist_count === other.shared_artist_count &&
      matchedArtists.size > 0
  );
  if (exactSharedCountMatch) {
    musicScore += 15;
    sharedReasons.push(`${me.shared_artist_count} shared top artists`);
  }

  if (me.top_genre && other.top_genre && artistOrTrackMatches(me.top_genre, other.top_genre)) {
    musicScore += 10;
    sharedReasons.push(`Shared genre: ${me.top_genre}`);
  }

  if (me.self_country_norm && other.self_country_norm && me.self_country_norm !== other.self_country_norm) {
    musicScore += 5;
  }

  // Soft-scored two-way Twin matching (Exact Twin 90-100%, Likely Twin 70-89%)
  const aToB = scoreOneWayIdentity(me, other);
  const bToA = scoreOneWayIdentity(other, me);
  const countriesMirror = aToB.countryMatches && bToA.countryMatches;

  const hasStrongMusicAnchor =
    matchedArtists.size >= 2 ||
    exactRepeatTrackMatch ||
    (matchedArtists.size >= 1 && exactSharedCountMatch);

  const hasIdentityPlusArtistAnchor =
    matchedArtists.size >= 1 &&
    (aToB.zodiacMatches || bToA.zodiacMatches || aToB.ageMatches || bToA.ageMatches);

  if (countriesMirror && (hasStrongMusicAnchor || hasIdentityPlusArtistAnchor)) {
    // Combine symmetric music score + two-way identity points (clamped 70..100)
    const rawTwinScore = Math.round((aToB.points + bToA.points) * 0.7 + Math.min(55, musicScore));
    const totalScore = Math.min(100, Math.max(70, rawTwinScore));
    const twinReasons = Array.from(
      new Set([
        `Two-way country mirror (${other.self_country})`,
        ...aToB.reasons,
        ...sharedReasons,
      ])
    );
    return {
      matchType: "exact_twin",
      score: totalScore,
      sharedReasons: twinReasons,
    };
  }

  // Fallback: Audio Cousin (requires at least some music overlap)
  if (musicScore >= 10) {
    return {
      matchType: "audio_cousin",
      score: Math.min(69, musicScore),
      sharedReasons,
    };
  }

  return null;
}

export function rankMatches(
  me: ProfileRecord,
  pool: ProfileRecord[],
  maxCousins = 10
): { exactTwins: MatchCandidate[]; audioCousins: MatchCandidate[] } {
  const exactTwins: MatchCandidate[] = [];
  const audioCousins: MatchCandidate[] = [];

  for (const other of pool) {
    const result = evaluateMatch(me, other);
    if (!result) continue;

    const card: MatchCandidate = {
      matchId: `preview-${other.id}`,
      profileId: other.id,
      matchType: result.matchType,
      score: result.score,
      confidenceLabel:
        result.matchType === "exact_twin"
          ? result.score >= 90
            ? `${result.score}% Exact Twin`
            : `${result.score}% Likely Twin`
          : `${result.score}% Taste Overlap`,
      displayName: other.display_name,
      city: other.self_city,
      country: other.self_country,
      age: other.self_age,
      zodiac: other.self_zodiac,
      joinYear: other.self_join_year,
      listeningTime: other.self_listening_time,
      coreArtist: other.core_artist,
      standoutArtist: other.standout_artist,
      topGenre: other.top_genre,
      repeatTrack: other.repeat_track,
      sharedReasons: result.sharedReasons,
      isConfirmedTwin: false,
      myTwinConfirmed: false,
      otherTwinConfirmed: false,
      myHandleRevealed: false,
      otherHandleRevealed: false,
      revealedHandle: null,
    };

    if (result.matchType === "exact_twin") {
      exactTwins.push(card);
    } else {
      audioCousins.push(card);
    }
  }

  exactTwins.sort((a, b) => b.score - a.score);
  audioCousins.sort((a, b) => b.score - a.score);

  return {
    exactTwins,
    audioCousins: audioCousins.slice(0, maxCousins),
  };
}

/**
 * Pre-seeded demo profiles used when Supabase isn't configured yet,
 * so anyone testing TwinFreq immediately sees Audio Cousins & can test chat.
 */
export const DEMO_PROFILES: ProfileRecord[] = [
  {
    id: "demo-vienna-klara",
    display_name: "Klara",
    self_city: "Vienna",
    self_country: "Austria",
    self_country_norm: "austria",
    self_age: 27,
    self_zodiac: "Capricorn",
    self_zodiac_norm: "capricorn",
    self_join_year: 2015,
    self_listening_time: "Afternoon",
    social_handle: "@klara.vienna.fm",
    twin_city: "Seattle",
    twin_country: "United States",
    twin_country_norm: "united states",
    twin_age: 26,
    twin_zodiac: "Scorpio",
    twin_zodiac_norm: "scorpio",
    twin_join_year: 2018,
    twin_listening_time: "Evening",
    core_artist: "Evening Elephants",
    standout_artist: "Ricky Nelson",
    shared_artist_count: 17,
    top_genre: "Indie Rock",
    repeat_track: "DAYLIGHT DOOM",
    repeat_track_artist: "MOTO BANDIT",
    repeat_track_plays: 16,
    recommended_track: "Someday We Will Dream About Today",
    recommended_track_artist: "The Sways",
  },
  {
    id: "demo-berlin-lukas",
    display_name: "Lukas",
    self_city: "Berlin",
    self_country: "Germany",
    self_country_norm: "germany",
    self_age: 27,
    self_zodiac: "Aquarius",
    self_zodiac_norm: "aquarius",
    self_join_year: 2017,
    self_listening_time: "After-midnight",
    social_handle: "@lukas.ber.fm",
    twin_city: "Toronto",
    twin_country: "Canada",
    twin_country_norm: "canada",
    twin_age: 25,
    twin_zodiac: "Gemini",
    twin_zodiac_norm: "gemini",
    twin_join_year: 2019,
    twin_listening_time: "Morning",
    core_artist: "Evening Elephants",
    standout_artist: "Fred again..",
    shared_artist_count: 12,
    top_genre: "Indie Rock",
    repeat_track: "Let It Happen",
    repeat_track_artist: "Tame Impala",
    repeat_track_plays: 14,
    recommended_track: "Breathe Deeper",
    recommended_track_artist: "Tame Impala",
  },
  {
    id: "demo-london-maya",
    display_name: "Maya",
    self_city: "London",
    self_country: "United Kingdom",
    self_country_norm: "united kingdom",
    self_age: 23,
    self_zodiac: "Libra",
    self_zodiac_norm: "libra",
    self_join_year: 2020,
    self_listening_time: "Afternoon",
    social_handle: "@maya.ldn.tapes",
    twin_city: "Melbourne",
    twin_country: "Australia",
    twin_country_norm: "australia",
    twin_age: 24,
    twin_zodiac: "Pisces",
    twin_zodiac_norm: "pisces",
    twin_join_year: 2018,
    twin_listening_time: "Late-night",
    core_artist: "MOTO BANDIT",
    standout_artist: "The Sways",
    shared_artist_count: 9,
    top_genre: "Indie Rock",
    repeat_track: "DAYLIGHT DOOM",
    repeat_track_artist: "MOTO BANDIT",
    repeat_track_plays: 11,
    recommended_track: "Good Days",
    recommended_track_artist: "SZA",
  },
  {
    id: "demo-seoul-minji",
    display_name: "Minji",
    self_city: "Seoul",
    self_country: "South Korea",
    self_country_norm: "south korea",
    self_age: 22,
    self_zodiac: "Virgo",
    self_zodiac_norm: "virgo",
    self_join_year: 2021,
    self_listening_time: "Evening",
    social_handle: "@minji.sound",
    twin_city: "Austin",
    twin_country: "United States",
    twin_country_norm: "united states",
    twin_age: 25,
    twin_zodiac: "Aries",
    twin_zodiac_norm: "aries",
    twin_join_year: 2019,
    twin_listening_time: "Late-night",
    core_artist: "Charli xcx",
    standout_artist: "Magdalena Bay",
    shared_artist_count: 14,
    top_genre: "Hyperpop",
    repeat_track: "360",
    repeat_track_artist: "Charli xcx",
    repeat_track_plays: 22,
    recommended_track: "Image",
    recommended_track_artist: "Magdalena Bay",
  },
  {
    id: "demo-madrid-diego",
    display_name: "Diego",
    self_city: "Madrid",
    self_country: "Spain",
    self_country_norm: "spain",
    self_age: 29,
    self_zodiac: "Taurus",
    self_zodiac_norm: "taurus",
    self_join_year: 2016,
    self_listening_time: "Morning",
    social_handle: "@diego.mad.spins",
    twin_city: "Buenos Aires",
    twin_country: "Argentina",
    twin_country_norm: "argentina",
    twin_age: 28,
    twin_zodiac: "Capricorn",
    twin_zodiac_norm: "capricorn",
    twin_join_year: 2017,
    twin_listening_time: "Evening",
    core_artist: "Radiohead",
    standout_artist: "Ricky Nelson",
    shared_artist_count: 8,
    top_genre: "Alternative Rock",
    repeat_track: "Weird Fishes/ Arpeggi",
    repeat_track_artist: "Radiohead",
    repeat_track_plays: 19,
    recommended_track: "Evan Finds the Third Room",
    recommended_track_artist: "Khruangbin",
  },
];
