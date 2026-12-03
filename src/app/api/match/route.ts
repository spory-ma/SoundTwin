import { NextRequest, NextResponse } from "next/server";
import {
  DEMO_PROFILES,
  normalizeCountry,
  normalizeZodiac,
  rankMatches,
  submissionToProfileRecord,
} from "@/lib/matching";
import { getSupabaseAdminClient } from "@/lib/supabase";
import { ProfileRecord, UserSubmission, ZODIAC_SIGNS } from "@/lib/types";

// Lightweight per-instance IP rate limit on /api/match (15 reqs per 5 min)
const MATCH_RATE_WINDOW_MS = 5 * 60 * 1000;
const MATCH_RATE_MAX = 15;
const matchHits = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  if (matchHits.size > 5000) {
    for (const [k, times] of matchHits.entries()) {
      const fresh = times.filter((t) => now - t < MATCH_RATE_WINDOW_MS);
      if (fresh.length === 0) matchHits.delete(k);
      else matchHits.set(k, fresh);
    }
  }
  const timestamps = (matchHits.get(ip) ?? []).filter((t) => now - t < MATCH_RATE_WINDOW_MS);
  if (timestamps.length >= MATCH_RATE_MAX) {
    matchHits.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  matchHits.set(ip, timestamps);
  return false;
}

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  return val.replace(/[\r\n\t]+/g, " ").trim().slice(0, maxLen);
}

function cleanInt(val: unknown, min: number, max: number): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n);
  return rounded >= min && rounded <= max ? rounded : null;
}

function validateSubmission(raw: unknown): { ok: true; data: UserSubmission } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Invalid submission payload." };
  }
  const s = raw as Record<string, unknown>;
  const selfAge = cleanInt(s.selfAge, 18, 110);
  if (s.isAdultConfirmed !== true || selfAge === null) {
    return { ok: false, error: "SoundTwin is 18+ only (age must be between 18 and 110)." };
  }

  const selfCountry = cleanStr(s.selfCountry, 80);
  const selfCity = cleanStr(s.selfCity, 80);
  const twinCountry = cleanStr(s.twinCountry, 80);
  const coreArtist = cleanStr(s.coreArtist, 100);
  const selfZodiac =
    ZODIAC_SIGNS.find((z) => z.toLowerCase() === cleanStr(s.selfZodiac, 20).toLowerCase()) ?? "";
  const twinZodiac =
    ZODIAC_SIGNS.find((z) => z.toLowerCase() === cleanStr(s.twinZodiac, 20).toLowerCase()) ?? "";

  if (!selfCountry || !selfCity || !twinCountry || !coreArtist || !selfZodiac || !twinZodiac) {
    return {
      ok: false,
      error: "Please fill in your city, country, star sign, your twin's country & star sign, and your first shared artist.",
    };
  }

  return {
    ok: true,
    data: {
      displayName: cleanStr(s.displayName, 60) || "Music Lover",
      selfCity,
      selfCountry,
      selfAge,
      selfZodiac,
      selfJoinYear: cleanInt(s.selfJoinYear, 2006, 2030),
      selfListeningTime: cleanStr(s.selfListeningTime, 60),
      socialHandle: cleanStr(s.socialHandle, 80),
      twinCity: cleanStr(s.twinCity, 80),
      twinCountry,
      twinAge: cleanInt(s.twinAge, 18, 110),
      twinZodiac,
      twinJoinYear: cleanInt(s.twinJoinYear, 2006, 2030),
      twinListeningTime: cleanStr(s.twinListeningTime, 60),
      coreArtist,
      standoutArtist: cleanStr(s.standoutArtist, 100),
      sharedArtistCount: cleanInt(s.sharedArtistCount, 1, 500),
      topGenre: cleanStr(s.topGenre, 80),
      repeatTrack: cleanStr(s.repeatTrack, 120),
      repeatTrackArtist: cleanStr(s.repeatTrackArtist, 100),
      repeatTrackPlays: cleanInt(s.repeatTrackPlays, 1, 50000),
      recommendedTrack: cleanStr(s.recommendedTrack, 120),
      recommendedTrackArtist: cleanStr(s.recommendedTrackArtist, 100),
      isAdultConfirmed: true,
      emailAlertsEnabled: Boolean(s.emailAlertsEnabled),
    },
  };
}

export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("cf-connecting-ip")?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "local";

    if (isRateLimited(ip)) {
      return NextResponse.json(
        { error: "Too many match requests. Please wait a minute and try again." },
        { status: 429 }
      );
    }

    const body = (await request.json()) as {
      submission?: unknown;
      mode?: "preview" | "save" | "load";
    };

    const admin = getSupabaseAdminClient();

    // Demo Mode when Supabase is not configured
    if (!admin) {
      const validated = validateSubmission(body.submission);
      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      const me = submissionToProfileRecord("demo-me", validated.data);
      const { exactTwins, audioCousins } = rankMatches(me, DEMO_PROFILES, 10);
      return NextResponse.json({
        demoMode: true,
        exactTwinCount: exactTwins.length,
        audioCousinCount: audioCousins.length,
        exactTwins,
        audioCousins,
        totalPool: DEMO_PROFILES.length,
      });
    }

    // Verify Supabase Bearer token if present
    let authedUserId: string | null = null;
    let authedEmail: string | null = null;
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const { data: userData } = await admin.auth.getUser(token);
      if (userData.user) {
        authedUserId = userData.user.id;
        authedEmail = userData.user.email ?? null;
      }
    }

    let meProfile: ProfileRecord | null = null;

    if (body.mode === "load" && authedUserId) {
      const { data: savedRow } = await admin
        .from("profiles")
        .select(
          "id, display_name, self_city, self_country, self_country_norm, self_age, self_zodiac, self_zodiac_norm, self_join_year, self_listening_time, twin_city, twin_country, twin_country_norm, twin_age, twin_zodiac, twin_zodiac_norm, twin_join_year, twin_listening_time, core_artist, standout_artist, shared_artist_count, top_genre, repeat_track, repeat_track_artist, repeat_track_plays, recommended_track, recommended_track_artist"
        )
        .eq("id", authedUserId)
        .maybeSingle();

      if (!savedRow) {
        return NextResponse.json({ hasProfile: false, exactTwins: [], audioCousins: [] });
      }
      meProfile = savedRow as ProfileRecord;
    } else {
      const validated = validateSubmission(body.submission);
      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      const submission = validated.data;

      if (authedUserId) {
        // Authenticated requests always persist and match against the caller's saved profile
        const upsertRow = {
          id: authedUserId,
          email: authedEmail,
          display_name: submission.displayName,
          self_city: submission.selfCity,
          self_country: submission.selfCountry,
          self_country_norm: normalizeCountry(submission.selfCountry),
          self_age: submission.selfAge,
          self_zodiac: submission.selfZodiac,
          self_zodiac_norm: normalizeZodiac(submission.selfZodiac),
          self_join_year: submission.selfJoinYear,
          self_listening_time: submission.selfListeningTime || null,
          social_handle: submission.socialHandle || null,
          twin_city: submission.twinCity || null,
          twin_country: submission.twinCountry,
          twin_country_norm: normalizeCountry(submission.twinCountry),
          twin_age: submission.twinAge,
          twin_zodiac: submission.twinZodiac,
          twin_zodiac_norm: normalizeZodiac(submission.twinZodiac),
          twin_join_year: submission.twinJoinYear,
          twin_listening_time: submission.twinListeningTime || null,
          core_artist: submission.coreArtist,
          standout_artist: submission.standoutArtist || null,
          shared_artist_count: submission.sharedArtistCount,
          top_genre: submission.topGenre || null,
          repeat_track: submission.repeatTrack || null,
          repeat_track_artist: submission.repeatTrackArtist || null,
          repeat_track_plays: submission.repeatTrackPlays,
          recommended_track: submission.recommendedTrack || null,
          recommended_track_artist: submission.recommendedTrackArtist || null,
          is_adult_confirmed: true,
          email_alerts_enabled: submission.emailAlertsEnabled,
          updated_at: new Date().toISOString(),
        };

        const { error: upsertError } = await admin.from("profiles").upsert(upsertRow, {
          onConflict: "id",
        });

        if (upsertError) {
          console.error("Profile upsert error:", upsertError.message);
          return NextResponse.json({ error: "Failed to save your profile." }, { status: 500 });
        }

        meProfile = submissionToProfileRecord(authedUserId, submission);
      } else {
        meProfile = submissionToProfileRecord("preview-user", submission);
      }
    }

    // Fetch candidate pool (never selecting private social_handle or email!)
    const { data: rows, error: fetchError } = await admin
      .from("profiles")
      .select(
        "id, display_name, self_city, self_country, self_country_norm, self_age, self_zodiac, self_zodiac_norm, self_join_year, self_listening_time, twin_city, twin_country, twin_country_norm, twin_age, twin_zodiac, twin_zodiac_norm, twin_join_year, twin_listening_time, core_artist, standout_artist, shared_artist_count, top_genre, repeat_track, repeat_track_artist, repeat_track_plays, recommended_track, recommended_track_artist"
      )
      .limit(1500);

    if (fetchError) {
      console.error("Profile pool fetch error:", fetchError.message);
      return NextResponse.json({ error: "Could not search matches right now." }, { status: 500 });
    }

    const pool = (rows ?? []) as ProfileRecord[];
    const { exactTwins, audioCousins } = rankMatches(meProfile, pool, 10);

    // Unauthenticated preview: NEVER leak real profile UUIDs, cities, ages, zodiacs, or display names!
    if (!authedUserId) {
      return NextResponse.json({
        demoMode: false,
        previewOnly: true,
        exactTwinCount: exactTwins.length,
        audioCousinCount: audioCousins.length,
        exactTwins: exactTwins.map((m, idx) => ({
          ...m,
          matchId: `locked-twin-${idx}`,
          profileId: `locked-twin-${idx}`,
          displayName: "Locked Audio Twin",
          city: "Sign in to reveal",
          age: 0,
          zodiac: "Locked",
          joinYear: null,
          listeningTime: null,
          sharedReasons: ["Verify your email to reveal & confirm your Twin"],
        })),
        audioCousins: audioCousins.slice(0, 3).map((m, idx) => ({
          ...m,
          matchId: `locked-cousin-${idx}`,
          profileId: `locked-cousin-${idx}`,
          displayName: "Audio Cousin",
          city: "Sign in to reveal",
          age: 0,
          zodiac: "Locked",
          joinYear: null,
          listeningTime: null,
          sharedReasons: m.sharedReasons.filter((r) => !r.toLowerCase().startsWith("city match")),
        })),
        totalPool: pool.length,
      });
    }

    // Authenticated: ensure match rows exist in `matches` so Realtime chat works immediately
    const allMatches = [...exactTwins, ...audioCousins];
    for (const m of allMatches) {
      const [userA, userB] = [authedUserId, m.profileId].sort();
      const { data: existing } = await admin
        .from("matches")
        .select("*")
        .eq("user_a", userA)
        .eq("user_b", userB)
        .maybeSingle();

      if (existing) {
        m.matchId = existing.id;
        const iAmA = authedUserId === userA;
        m.myTwinConfirmed = iAmA ? existing.user_a_confirmed_twin : existing.user_b_confirmed_twin;
        m.otherTwinConfirmed = iAmA ? existing.user_b_confirmed_twin : existing.user_a_confirmed_twin;
        m.isConfirmedTwin = existing.user_a_confirmed_twin && existing.user_b_confirmed_twin;
        m.myHandleRevealed = iAmA ? existing.user_a_reveal_handle : existing.user_b_reveal_handle;
        m.otherHandleRevealed = iAmA ? existing.user_b_reveal_handle : existing.user_a_reveal_handle;

        if (existing.user_a_reveal_handle && existing.user_b_reveal_handle) {
          const { data: otherProfile } = await admin
            .from("profiles")
            .select("social_handle")
            .eq("id", m.profileId)
            .maybeSingle();
          m.revealedHandle = otherProfile?.social_handle ?? null;
        }
      } else {
        const { data: inserted } = await admin
          .from("matches")
          .insert({
            user_a: userA,
            user_b: userB,
            match_type: m.matchType,
            score: m.score,
            shared_reasons: m.sharedReasons,
          })
          .select("id")
          .single();

        if (inserted) {
          m.matchId = inserted.id;
        }
      }
    }

    return NextResponse.json({
      demoMode: false,
      previewOnly: false,
      hasProfile: true,
      exactTwinCount: exactTwins.length,
      audioCousinCount: audioCousins.length,
      exactTwins,
      audioCousins,
      totalPool: pool.length,
    });
  } catch (error) {
    console.error("Match API error:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Something went wrong while matching." }, { status: 500 });
  }
}
