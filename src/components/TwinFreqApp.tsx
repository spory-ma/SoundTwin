"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  Camera,
  CheckCircle2,
  ChevronDown,
  Coffee,
  Disc3,
  Globe2,
  Loader2,
  LogIn,
  Mail,
  MessageCircle,
  Plus,
  Radio,
  Share2,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  X,
} from "lucide-react";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase";
import { MatchCandidate, ParsedTwinCard, UserSubmission, ZODIAC_SIGNS } from "@/lib/types";
import { ShareCardModal } from "./ShareCardModal";
import { OtpAuthModal } from "./OtpAuthModal";
import { ChatDrawer } from "./ChatDrawer";
import { CountryCombobox } from "./CountryCombobox";

const DRAFT_STORAGE_KEY = "soundtwin_draft_v1";

const INITIAL_SUBMISSION: UserSubmission = {
  displayName: "",
  selfCity: "",
  selfCountry: "",
  selfAge: 0,
  selfZodiac: "",
  selfJoinYear: null,
  selfListeningTime: "",
  socialHandle: "",
  twinCity: "",
  twinCountry: "",
  twinAge: null,
  twinZodiac: "",
  twinJoinYear: null,
  twinListeningTime: "",
  coreArtist: "",
  standoutArtist: "",
  sharedArtistCount: null,
  topGenre: "",
  repeatTrack: "",
  repeatTrackArtist: "",
  repeatTrackPlays: null,
  recommendedTrack: "",
  recommendedTrackArtist: "",
  isAdultConfirmed: true,
  emailAlertsEnabled: true,
};

interface StagedSlide {
  id: string;
  file: File;
  previewUrl: string;
}

async function compressImageToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1024;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas unavailable"));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      const base64 = dataUrl.split(",")[1] ?? "";
      resolve({ base64, mimeType: "image/jpeg" });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read image file"));
    };
    img.src = url;
  });
}

export function TwinFreqApp() {
  const [stage, setStage] = useState<"upload" | "form" | "results">("upload");
  const [submission, setSubmission] = useState<UserSubmission>(INITIAL_SUBMISSION);
  const [ageInput, setAgeInput] = useState<string>("");
  const [alertEmail, setAlertEmail] = useState<string>("");
  const [showOptionalClues, setShowOptionalClues] = useState(false);

  // Slide staging & drag-and-drop
  const [stagedSlides, setStagedSlides] = useState<StagedSlide[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parseNotice, setParseNotice] = useState<string | null>(null);
  const [matching, setMatching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Results & auth state
  const [demoMode, setDemoMode] = useState(false);
  const [exactTwins, setExactTwins] = useState<MatchCandidate[]>([]);
  const [audioCousins, setAudioCousins] = useState<MatchCandidate[]>([]);
  const [exactTwinCount, setExactTwinCount] = useState(0);
  const [audioCousinCount, setAudioCousinCount] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string>("demo-me");
  const [userEmail, setUserEmail] = useState<string | null>(null);

  // Modals
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otpModalMode, setOtpModalMode] = useState<"unlock" | "signin">("unlock");
  const [showShareModal, setShowShareModal] = useState(false);
  const [activeChat, setActiveChat] = useState<MatchCandidate | null>(null);

  // Hydrate draft from localStorage (survives Magic Link opening a brand-new browser tab!)
  useEffect(() => {
    let hydratedSubmission: UserSubmission | null = null;
    let hydratedAge = "";
    let pendingAutoSave = false;

    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as {
          submission?: Partial<UserSubmission>;
          alertEmail?: string;
          ageInput?: string;
          pendingAutoSave?: boolean;
        };
        if (saved.submission) {
          hydratedSubmission = { ...INITIAL_SUBMISSION, ...saved.submission };
          setSubmission(hydratedSubmission);
        }
        if (typeof saved.alertEmail === "string") setAlertEmail(saved.alertEmail);
        if (typeof saved.ageInput === "string") {
          hydratedAge = saved.ageInput;
          setAgeInput(saved.ageInput);
        }
        pendingAutoSave = Boolean(saved.pendingAutoSave);
      }
    } catch {
      // Ignore storage errors in restricted webviews
    }

    if (!isSupabaseConfigured()) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const completeAuthRedirect = async (
      token: string,
      uid: string,
      email: string | null
    ) => {
      setAccessToken(token);
      setCurrentUserId(uid);
      setUserEmail(email);
      if (email) setAlertEmail(email);
      setUnlocked(true);
      setShowOtpModal(false);

      // If the user just clicked a Magic Link after filling out the form, auto-save & show matches!
      if (pendingAutoSave && hydratedSubmission && hydratedSubmission.coreArtist) {
        pendingAutoSave = false;
        try {
          const parsedAge = Number(hydratedAge) || hydratedSubmission.selfAge;
          const payloadSub: UserSubmission = { ...hydratedSubmission, selfAge: parsedAge };
          const res = await fetch("/api/match", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ submission: payloadSub, mode: "save" }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              exactTwins?: MatchCandidate[];
              audioCousins?: MatchCandidate[];
              exactTwinCount?: number;
              audioCousinCount?: number;
            };
            setExactTwins(data.exactTwins ?? []);
            setAudioCousins(data.audioCousins ?? []);
            setExactTwinCount(data.exactTwinCount ?? (data.exactTwins?.length ?? 0));
            setAudioCousinCount(data.audioCousinCount ?? (data.audioCousins?.length ?? 0));
            setStage("results");
            localStorage.setItem(
              DRAFT_STORAGE_KEY,
              JSON.stringify({
                submission: payloadSub,
                alertEmail: email ?? "",
                ageInput: String(parsedAge),
                pendingAutoSave: false,
              })
            );
          }
        } catch {
          // User can still submit manually
        }
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        completeAuthRedirect(
          data.session.access_token,
          data.session.user.id,
          data.session.user.email ?? null
        );
      }
    });

    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) {
        completeAuthRedirect(
          session.access_token,
          session.user.id,
          session.user.email ?? null
        );
      }
    });

    return () => {
      authSub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    try {
      const existingRaw = localStorage.getItem(DRAFT_STORAGE_KEY);
      const existing = existingRaw ? (JSON.parse(existingRaw) as { pendingAutoSave?: boolean }) : {};
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          submission,
          alertEmail,
          ageInput,
          pendingAutoSave: existing.pendingAutoSave ?? false,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [submission, alertEmail, ageInput]);

  const addSlides = (files: FileList | File[]) => {
    setError(null);
    const incoming = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (incoming.length === 0) return;

    setStagedSlides((prev) => {
      const remainingSlots = Math.max(0, 3 - prev.length);
      const toAdd = incoming.slice(0, remainingSlots).map((file) => ({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      return [...prev, ...toAdd];
    });
  };

  const removeSlide = (id: string) => {
    setStagedSlides((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((s) => s.id !== id);
    });
  };

  const handleScanStagedSlides = async () => {
    if (stagedSlides.length === 0) return;
    setError(null);
    setParseNotice(null);
    setParsing(true);
    try {
      const compressed = await Promise.all(
        stagedSlides.map(async (s) => {
          const { base64, mimeType } = await compressImageToBase64(s.file);
          return { imageBase64: base64, mimeType };
        })
      );

      const res = await fetch("/api/parse-screenshot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images: compressed }),
      });
      const data = (await res.json()) as {
        parsed?: ParsedTwinCard;
        demoMode?: boolean;
        error?: string;
      };
      if (!res.ok || !data.parsed) {
        throw new Error(data.error || "Could not parse screenshots.");
      }

      // Explicitly pick only whitelisted ParsedTwinCard keys
      const p = data.parsed;
      setSubmission((prev) => ({
        ...prev,
        twinCity: p.twinCity || prev.twinCity,
        twinCountry: p.twinCountry || prev.twinCountry,
        twinAge: p.twinAge ?? prev.twinAge,
        twinZodiac: p.twinZodiac || prev.twinZodiac,
        twinJoinYear: p.twinJoinYear ?? prev.twinJoinYear,
        twinListeningTime: p.twinListeningTime || prev.twinListeningTime,
        coreArtist: p.coreArtist || prev.coreArtist,
        standoutArtist: p.standoutArtist || prev.standoutArtist,
        sharedArtistCount: p.sharedArtistCount ?? prev.sharedArtistCount,
        topGenre: p.topGenre || prev.topGenre,
        repeatTrack: p.repeatTrack || prev.repeatTrack,
        repeatTrackArtist: p.repeatTrackArtist || prev.repeatTrackArtist,
        repeatTrackPlays: p.repeatTrackPlays ?? prev.repeatTrackPlays,
        recommendedTrack: p.recommendedTrack || prev.recommendedTrack,
        recommendedTrackArtist: p.recommendedTrackArtist || prev.recommendedTrackArtist,
      }));

      if (p.sharedArtistCount || p.repeatTrack || p.twinJoinYear || p.twinListeningTime) {
        setShowOptionalClues(true);
      }

      setParseNotice(
        data.demoMode
          ? `Demo mode: pre-filled from ${stagedSlides.length} slide${stagedSlides.length > 1 ? "s" : ""} using sample Wrapped Audio Twin data. Edit any field below!`
          : `Parsed ${stagedSlides.length} Audio Twin slide${stagedSlides.length > 1 ? "s" : ""}! Double-check the fields below and add your own details.`
      );
      setStage("form");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not read screenshots. Try again or enter your details manually."
      );
    } finally {
      setParsing(false);
    }
  };

  const handleLoadSample = () => {
    setError(null);
    setSubmission({
      displayName: "Alex",
      selfCity: "Seattle",
      selfCountry: "United States",
      selfAge: 26,
      selfZodiac: "Scorpio",
      selfJoinYear: 2018,
      selfListeningTime: "Evening",
      socialHandle: "@alex.spins",
      twinCity: "Vienna",
      twinCountry: "Austria",
      twinAge: 27,
      twinZodiac: "Capricorn",
      twinJoinYear: 2015,
      twinListeningTime: "Afternoon",
      coreArtist: "Evening Elephants",
      standoutArtist: "Ricky Nelson",
      sharedArtistCount: 17,
      topGenre: "Indie Rock",
      repeatTrack: "DAYLIGHT DOOM",
      repeatTrackArtist: "MOTO BANDIT",
      repeatTrackPlays: 16,
      recommendedTrack: "Someday We Will Dream About Today",
      recommendedTrackArtist: "The Sways",
      isAdultConfirmed: true,
      emailAlertsEnabled: true,
    });
    setAgeInput("26");
    setShowOptionalClues(true);
    setParseNotice("Loaded sample 3-slide Audio Twin fingerprint (matches Klara in Vienna in Demo Mode!).");
    setStage("form");
  };

  const runMatch = async (mode: "preview" | "save" | "load", token: string | null) => {
    setError(null);
    setMatching(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const parsedAge = Number(ageInput);
      const payloadSubmission: UserSubmission = {
        ...submission,
        selfAge: Number.isFinite(parsedAge) ? parsedAge : submission.selfAge,
      };

      const res = await fetch("/api/match", {
        method: "POST",
        headers,
        body: JSON.stringify(
          mode === "load" ? { mode: "load" } : { submission: payloadSubmission, mode }
        ),
      });
      const data = (await res.json()) as {
        demoMode?: boolean;
        previewOnly?: boolean;
        hasProfile?: boolean;
        exactTwinCount?: number;
        audioCousinCount?: number;
        exactTwins?: MatchCandidate[];
        audioCousins?: MatchCandidate[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Could not run match.");

      if (mode === "load" && data.hasProfile === false) {
        setStage("upload");
        return;
      }

      setDemoMode(Boolean(data.demoMode));
      setExactTwins(data.exactTwins ?? []);
      setAudioCousins(data.audioCousins ?? []);
      setExactTwinCount(data.exactTwinCount ?? (data.exactTwins?.length ?? 0));
      setAudioCousinCount(data.audioCousinCount ?? (data.audioCousins?.length ?? 0));
      setStage("results");

      if (mode === "save" || mode === "load" || data.demoMode) {
        setUnlocked(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Matching failed.");
    } finally {
      setMatching(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAge = Number(ageInput);
    if (!submission.isAdultConfirmed || !Number.isFinite(parsedAge) || parsedAge < 18 || parsedAge > 110) {
      setError("You must be 18+ to use SoundTwin (enter a valid age between 18 and 110).");
      return;
    }
    if (!submission.selfZodiac || !submission.twinZodiac) {
      setError("Please select both your star sign and your twin's star sign.");
      return;
    }
    if (submission.emailAlertsEnabled && alertEmail.trim() && !alertEmail.includes("@")) {
      setError("Please enter a valid email address for Twin alerts (or uncheck email alerts).");
      return;
    }

    setSubmission((prev) => ({ ...prev, selfAge: parsedAge }));
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          submission: { ...submission, selfAge: parsedAge },
          alertEmail,
          ageInput: String(parsedAge),
          pendingAutoSave: !unlocked,
        })
      );
    } catch {
      // Ignore storage errors
    }
    await runMatch(unlocked ? "save" : "preview", accessToken);
  };

  const handleAuthenticated = async (
    token: string | null,
    email: string,
    userId: string | null
  ) => {
    setAccessToken(token);
    setUserEmail(email);
    setAlertEmail(email);
    if (userId) setCurrentUserId(userId);
    setShowOtpModal(false);

    if (otpModalMode === "signin") {
      await runMatch("load", token);
    } else {
      await runMatch("save", token);
    }
  };

  const handleUpdateMatch = (updated: MatchCandidate) => {
    setActiveChat(updated);
    setExactTwins((prev) => prev.map((m) => (m.profileId === updated.profileId ? updated : m)));
    setAudioCousins((prev) => prev.map((m) => (m.profileId === updated.profileId ? updated : m)));
  };

  const openChatOrPromptAuth = (match: MatchCandidate) => {
    if (!unlocked && !demoMode) {
      setOtpModalMode("unlock");
      setShowOtpModal(true);
      return;
    }
    setActiveChat(match);
  };

  const hasCardData = Boolean(submission.coreArtist.trim() || submission.twinCountry.trim());
  const stepIndex = stage === "upload" ? 1 : stage === "form" ? 2 : 3;

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      {/* Subtle Ambient Gradients */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-lime-400/10 blur-3xl" />
        <div className="absolute -right-24 top-1/3 h-96 w-96 rounded-full bg-fuchsia-500/10 blur-3xl" />
      </div>

      {/* Nav */}
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
        <button
          onClick={() => setStage("upload")}
          className="flex items-center gap-2.5 text-left"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-lime-400 text-zinc-950 shadow-lg shadow-lime-400/20">
            <Radio className="h-5 w-5" />
          </span>
          <div>
            <span className="block font-[family-name:var(--font-display)] text-lg font-black tracking-tight text-white">
              SoundTwin
            </span>
            <span className="block text-[11px] font-medium text-zinc-400">
              Audio Twin Finder
            </span>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {stage === "results" && hasCardData && (
            <button
              onClick={() => setShowShareModal(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-lime-400 px-4 text-xs font-bold text-zinc-950 transition hover:bg-lime-300"
            >
              <Share2 className="h-3.5 w-3.5" />
              Story Card
            </button>
          )}
          {stage === "upload" && (
            <button
              onClick={() => setStage("form")}
              className="inline-flex h-10 items-center rounded-full border border-zinc-800 bg-zinc-900 px-4 text-xs font-semibold text-zinc-300 hover:border-zinc-700 hover:text-white"
            >
              Manual Entry
            </button>
          )}
          {stage === "results" && (
            <button
              onClick={() => setStage("form")}
              className="inline-flex h-10 items-center rounded-full border border-zinc-800 bg-zinc-900 px-4 text-xs font-semibold text-zinc-300 hover:border-zinc-700 hover:text-white"
            >
              Edit Card
            </button>
          )}
        </div>
      </header>

      {/* 3-Step Progress Bar */}
      <div className="mx-auto max-w-3xl px-5 pb-5">
        <div className="grid grid-cols-3 gap-2">
          {[
            { num: 1, label: "Upload Slides", target: "upload" as const },
            { num: 2, label: "Confirm Clues", target: "form" as const },
            { num: 3, label: "Matches", target: "results" as const },
          ].map((s) => {
            const active = stepIndex === s.num;
            const done = stepIndex > s.num;
            const clickable = s.num < stepIndex || (s.num === 2 && stage === "upload");
            return (
              <button
                key={s.num}
                type="button"
                disabled={!clickable}
                onClick={() => clickable && setStage(s.target)}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                  active
                    ? "border-lime-400/50 bg-lime-400/10 text-lime-200"
                    : done
                      ? "border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700"
                      : "border-zinc-900 bg-zinc-950/60 text-zinc-600"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    active
                      ? "bg-lime-400 text-zinc-950"
                      : done
                        ? "bg-zinc-800 text-lime-400"
                        : "bg-zinc-900 text-zinc-600"
                  }`}
                >
                  {done ? "✓" : s.num}
                </span>
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <main className="mx-auto max-w-3xl px-5 pb-20">
        {/* STAGE 1: HERO + MULTI-SLIDE UPLOAD */}
        {stage === "upload" && (
          <section className="space-y-7">
            <div className="text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-lime-400/30 bg-lime-400/10 px-3.5 py-1 text-xs font-bold text-lime-300">
                <Sparkles className="h-3.5 w-3.5" />
                2026 Wrapped Audio Twin Wave • 100% Free
              </span>
              <h1 className="mt-4 font-[family-name:var(--font-display)] text-4xl font-black tracking-tight text-white sm:text-5xl">
                Actually find your{" "}
                <span className="bg-gradient-to-r from-lime-300 via-cyan-300 to-fuchsia-400 bg-clip-text text-transparent">
                  Audio Twin
                </span>
              </h1>
              <p className="mx-auto mt-3 max-w-xl text-sm text-zinc-400 sm:text-base">
                Upload your 1–3 Wrapped Audio Twin slides. We match your 1-of-1 twin blindly across
                the globe—and instantly introduce you to{" "}
                <strong className="text-zinc-200">Audio Cousins</strong> looping the same artists
                while your twin arrives.
              </p>
            </div>

            {error && (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-300">
                {error}
              </div>
            )}

            {/* Dropzone + Slide Staging Tray */}
            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 shadow-2xl backdrop-blur sm:p-6">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files?.length) addSlides(e.dataTransfer.files);
                }}
                className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
                  isDragging
                    ? "border-lime-400 bg-lime-400/10"
                    : "border-zinc-700 bg-zinc-950/60 hover:border-lime-400/60"
                }`}
              >
                {stagedSlides.length === 0 ? (
                  <label className="group flex cursor-pointer flex-col items-center justify-center py-6">
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      disabled={parsing}
                      onChange={(e) => {
                        if (e.target.files?.length) addSlides(e.target.files);
                        e.target.value = "";
                      }}
                    />
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-lime-400/15 text-lime-300 transition group-hover:scale-105">
                      <Camera className="h-7 w-7" />
                    </div>
                    <p className="mt-4 text-base font-bold text-white">
                      Upload 1–3 Audio Twin Screenshots
                    </p>
                    <p className="mt-1 max-w-md text-xs text-zinc-400">
                      Pick your Location slide, &ldquo;How you&apos;re connected&rdquo; slide &amp;
                      Library slide together (or one at a time)
                    </p>
                    <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-lime-400 px-5 py-2.5 text-xs font-bold text-zinc-950">
                      <Upload className="h-3.5 w-3.5" />
                      Choose Screenshots
                    </span>
                  </label>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      {stagedSlides.map((slide, idx) => (
                        <div
                          key={slide.id}
                          className="relative h-28 w-20 overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 shadow"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={slide.previewUrl}
                            alt={`Slide ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => removeSlide(slide.id)}
                            aria-label="Remove screenshot"
                            className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/80 text-white hover:bg-rose-500"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}

                      {stagedSlides.length < 3 && (
                        <label className="flex h-28 w-20 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-700 bg-zinc-900/60 text-zinc-400 transition hover:border-lime-400 hover:text-lime-300">
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            disabled={parsing}
                            onChange={(e) => {
                              if (e.target.files?.length) addSlides(e.target.files);
                              e.target.value = "";
                            }}
                          />
                          <Plus className="h-5 w-5" />
                          <span className="mt-1 text-[11px] font-semibold">Add Slide</span>
                        </label>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={parsing}
                      onClick={handleScanStagedSlides}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-lime-400 px-5 py-3 text-sm font-black text-zinc-950 transition hover:bg-lime-300 disabled:opacity-60 sm:w-auto"
                    >
                      {parsing ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Scanning {stagedSlides.length} slide{stagedSlides.length > 1 ? "s" : ""}...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" />
                          Scan {stagedSlides.length} Slide{stagedSlides.length > 1 ? "s" : ""} with AI
                        </>
                      )}
                    </button>
                  </div>
                )}

                <p className="mt-3 text-[11px] text-zinc-500">
                  Resized in your browser (EXIF metadata stripped) and ephemerally extracted via
                  Gemini AI (<code className="text-zinc-400">store: false</code>) — screenshots are
                  never saved.
                </p>
              </div>

              <div className="mt-4 flex flex-col items-center justify-between gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setStage("form")}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-xs font-semibold text-zinc-300 hover:border-zinc-700 hover:text-white sm:w-auto"
                >
                  Enter details manually instead
                </button>
                <div className="flex w-full gap-2 sm:w-auto">
                  <button
                    type="button"
                    onClick={handleLoadSample}
                    className="flex-1 rounded-xl bg-fuchsia-500/15 px-4 py-2.5 text-xs font-bold text-fuchsia-300 hover:bg-fuchsia-500/25 sm:flex-initial"
                  >
                    Try Interactive Demo
                  </button>
                  {isSupabaseConfigured() && !unlocked && (
                    <button
                      type="button"
                      onClick={() => {
                        setOtpModalMode("signin");
                        setShowOtpModal(true);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs font-semibold text-zinc-300 hover:border-zinc-700 hover:text-white"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      Sign In
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Trust / How it works strip */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-4">
                <ShieldCheck className="h-5 w-5 text-lime-400" />
                <h3 className="mt-2 text-sm font-bold text-white">Blind &amp; Private</h3>
                <p className="mt-1 text-xs text-zinc-400">
                  No public directory. Emails stay private and handles only unlock on mutual opt-in.
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-4">
                <Users className="h-5 w-5 text-cyan-400" />
                <h3 className="mt-2 text-sm font-bold text-white">Instant Audio Cousins</h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Even if your 1-of-1 twin hasn&apos;t arrived yet, swap tracks with top taste matches now.
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-4">
                <Share2 className="h-5 w-5 text-fuchsia-400" />
                <h3 className="mt-2 text-sm font-bold text-white">9:16 Story Card</h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Share a ready-to-post TikTok/IG card with your twin clues to summon them.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* STAGE 2: CONFIRM TWIN CARD + YOUR DETAILS */}
        {stage === "form" && (
          <form onSubmit={handleFormSubmit} className="space-y-6">
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-2xl font-black text-white">
                Confirm Your Audio Twin Clues
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                We match your self-profile against someone else&apos;s twin card (and vice versa).
              </p>
            </div>

            {parseNotice && (
              <div className="rounded-2xl border border-lime-400/30 bg-lime-400/10 px-4 py-3 text-xs font-medium text-lime-200">
                {parseNotice}
              </div>
            )}

            {error && (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-300">
                {error}
              </div>
            )}

            {/* Section A: About Your Twin (from Wrapped slides) */}
            <div className="space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5">
              <div className="flex items-center gap-2">
                <Disc3 className="h-5 w-5 text-fuchsia-400" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
                  1. Your Audio Twin Slides
                </h3>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Twin's Country *">
                  <CountryCombobox
                    required
                    value={submission.twinCountry}
                    onChange={(val) => setSubmission({ ...submission, twinCountry: val })}
                    placeholder="Type to search (e.g. Austria, UK, USA)..."
                  />
                </Field>
                <Field label="Twin's City">
                  <input
                    value={submission.twinCity}
                    onChange={(e) => setSubmission({ ...submission, twinCity: e.target.value })}
                    placeholder="e.g. Vienna"
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="Twin's Age">
                  <input
                    type="number"
                    min={18}
                    max={110}
                    value={submission.twinAge ?? ""}
                    onChange={(e) =>
                      setSubmission({
                        ...submission,
                        twinAge: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    placeholder="e.g. 27"
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="Twin's Star Sign *">
                  <select
                    required
                    value={submission.twinZodiac}
                    onChange={(e) => setSubmission({ ...submission, twinZodiac: e.target.value })}
                    className={INPUT_CLS}
                  >
                    <option value="" disabled>
                      Select star sign...
                    </option>
                    {ZODIAC_SIGNS.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Shared Artist #1 *">
                  <input
                    required
                    value={submission.coreArtist}
                    onChange={(e) => setSubmission({ ...submission, coreArtist: e.target.value })}
                    placeholder="e.g. Evening Elephants"
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="Shared Artist #2">
                  <input
                    value={submission.standoutArtist}
                    onChange={(e) =>
                      setSubmission({ ...submission, standoutArtist: e.target.value })
                    }
                    placeholder="e.g. Ricky Nelson"
                    className={INPUT_CLS}
                  />
                </Field>
              </div>

              {/* Collapsible Optional Clues */}
              <div className="border-t border-zinc-800 pt-3">
                <button
                  type="button"
                  onClick={() => setShowOptionalClues((v) => !v)}
                  className="flex w-full items-center justify-between text-xs font-bold text-zinc-400 hover:text-zinc-200"
                >
                  <span>
                    Optional Slide 2 &amp; 3 Clues (Repeat Track, Play Count, Join Year — boosts accuracy)
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 transition ${showOptionalClues ? "rotate-180" : ""}`}
                  />
                </button>

                {showOptionalClues && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Field label="Shared Repeat Track">
                      <input
                        value={submission.repeatTrack}
                        onChange={(e) =>
                          setSubmission({ ...submission, repeatTrack: e.target.value })
                        }
                        placeholder="e.g. DAYLIGHT DOOM"
                        className={INPUT_CLS}
                      />
                    </Field>
                    <Field label="Repeat Track Artist">
                      <input
                        value={submission.repeatTrackArtist}
                        onChange={(e) =>
                          setSubmission({ ...submission, repeatTrackArtist: e.target.value })
                        }
                        placeholder="e.g. MOTO BANDIT"
                        className={INPUT_CLS}
                      />
                    </Field>
                    <Field label="Each Played (Times)">
                      <input
                        type="number"
                        min={1}
                        max={50000}
                        value={submission.repeatTrackPlays ?? ""}
                        onChange={(e) =>
                          setSubmission({
                            ...submission,
                            repeatTrackPlays: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        placeholder="e.g. 16"
                        className={INPUT_CLS}
                      />
                    </Field>
                    <Field label="Shared Top Artists Count">
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={submission.sharedArtistCount ?? ""}
                        onChange={(e) =>
                          setSubmission({
                            ...submission,
                            sharedArtistCount: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        placeholder="e.g. 17"
                        className={INPUT_CLS}
                      />
                    </Field>
                    <Field label="Twin's Join Year (Optional)">
                      <input
                        type="number"
                        min={2006}
                        max={2026}
                        value={submission.twinJoinYear ?? ""}
                        onChange={(e) =>
                          setSubmission({
                            ...submission,
                            twinJoinYear: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        placeholder="e.g. 2015 (okay if blank)"
                        className={INPUT_CLS}
                      />
                    </Field>
                    <Field label="Twin's Listening Time">
                      <input
                        value={submission.twinListeningTime}
                        onChange={(e) =>
                          setSubmission({ ...submission, twinListeningTime: e.target.value })
                        }
                        placeholder="e.g. Afternoon"
                        className={INPUT_CLS}
                      />
                    </Field>
                  </div>
                )}
              </div>
            </div>

            {/* Section B: About You */}
            <div className="space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5">
              <div className="flex items-center gap-2">
                <Globe2 className="h-5 w-5 text-lime-400" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
                  2. About You (So Your Twin Can Match You)
                </h3>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="First Name / Nickname *">
                  <input
                    required
                    value={submission.displayName}
                    onChange={(e) => setSubmission({ ...submission, displayName: e.target.value })}
                    placeholder="e.g. Alex"
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="Your Country *">
                  <CountryCombobox
                    required
                    value={submission.selfCountry}
                    onChange={(val) => setSubmission({ ...submission, selfCountry: val })}
                    placeholder="Type to search (e.g. United States, UK)..."
                  />
                </Field>
                <Field label="Your City *">
                  <input
                    required
                    value={submission.selfCity}
                    onChange={(e) => setSubmission({ ...submission, selfCity: e.target.value })}
                    placeholder="e.g. Seattle"
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="Your Age (18+) *">
                  <input
                    type="number"
                    inputMode="numeric"
                    required
                    min={18}
                    max={110}
                    value={ageInput}
                    onChange={(e) => setAgeInput(e.target.value)}
                    placeholder="e.g. 26"
                    className={INPUT_CLS}
                  />
                </Field>
                <Field label="Your Star Sign *">
                  <select
                    required
                    value={submission.selfZodiac}
                    onChange={(e) => setSubmission({ ...submission, selfZodiac: e.target.value })}
                    className={INPUT_CLS}
                  >
                    <option value="" disabled>
                      Select star sign...
                    </option>
                    {ZODIAC_SIGNS.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label="Year You Joined Spotify (Optional)"
                  hint="Totally okay if you don't know — leave it blank and we'll still match you!"
                >
                  <input
                    type="number"
                    inputMode="numeric"
                    min={2006}
                    max={2026}
                    value={submission.selfJoinYear ?? ""}
                    onChange={(e) =>
                      setSubmission({
                        ...submission,
                        selfJoinYear: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    placeholder="Leave blank if you're not sure"
                    className={INPUT_CLS}
                  />
                </Field>
              </div>

              <Field label="Optional Instagram / Spotify Handle (hidden until mutual opt-in)">
                <input
                  value={submission.socialHandle}
                  onChange={(e) => setSubmission({ ...submission, socialHandle: e.target.value })}
                  placeholder="@yourhandle"
                  className={INPUT_CLS}
                />
              </Field>

              <div className="space-y-3 pt-1">
                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={submission.isAdultConfirmed}
                    onChange={(e) =>
                      setSubmission({ ...submission, isAdultConfirmed: e.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 rounded accent-lime-400"
                  />
                  <span>I confirm I am 18 years or older.</span>
                </label>

                <div className="space-y-2 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-3.5">
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs text-zinc-200">
                    <input
                      type="checkbox"
                      checked={submission.emailAlertsEnabled}
                      onChange={(e) =>
                        setSubmission({ ...submission, emailAlertsEnabled: e.target.checked })
                      }
                      className="mt-0.5 h-4 w-4 rounded accent-lime-400"
                    />
                    <span className="font-semibold">
                      Email me the instant my exact 1-of-1 Audio Twin joins SoundTwin
                    </span>
                  </label>

                  {submission.emailAlertsEnabled && (
                    <div className="pl-6">
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-500" />
                        <input
                          type="email"
                          autoComplete="email"
                          value={alertEmail}
                          onChange={(e) => setAlertEmail(e.target.value)}
                          placeholder="you@example.com (private — never shown to matches)"
                          className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 pl-9 pr-3.5 text-base text-white placeholder-zinc-500 focus:border-lime-400 focus:outline-none sm:text-sm"
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        Used to send your Twin alert &amp; pre-fill your 6-digit sign-in code. Never
                        shared publicly.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {error && (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={matching}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-lime-400 py-4 text-base font-black text-zinc-950 shadow-lg shadow-lime-400/20 transition hover:bg-lime-300 disabled:opacity-50"
            >
              {matching ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" /> Scanning for your Twin &amp; Cousins...
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5" /> Find My Audio Twin &amp; Cousins
                </>
              )}
            </button>
          </form>
        )}

        {/* STAGE 3: MATCH DASHBOARD */}
        {stage === "results" && (
          <section className="space-y-8">
            {demoMode && (
              <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs text-amber-200">
                <strong>Interactive Demo Mode:</strong> Supabase keys aren&apos;t connected yet, so
                you&apos;re matching against sample global listeners. Chat, mutual handle reveal,
                and 9:16 PNG Story Cards all work live!
              </div>
            )}

            {!unlocked && !demoMode && (
              <div className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-lime-400/40 bg-lime-400/10 p-5 sm:flex-row sm:items-center">
                <div>
                  <h3 className="font-bold text-white">Preview Mode — Unlock Full Matches &amp; Chat</h3>
                  <p className="mt-0.5 text-xs text-zinc-300">
                    Verify your email with a quick 6-digit code to reveal profiles, start chatting,
                    and activate Exact Twin email alerts.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setOtpModalMode("unlock");
                    setShowOtpModal(true);
                  }}
                  className="shrink-0 rounded-xl bg-lime-400 px-4 py-2.5 text-xs font-black text-zinc-950 hover:bg-lime-300"
                >
                  Unlock with Email Code
                </button>
              </div>
            )}

            {/* Exact Audio Twin Block */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-black text-white">
                  <Sparkles className="h-5 w-5 text-lime-400" />
                  Your Exact 1-of-1 Audio Twin
                </h2>
                {(userEmail || (demoMode && alertEmail)) && submission.emailAlertsEnabled && (
                  <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                    <Bell className="h-3.5 w-3.5 text-lime-400" /> Alerts active
                  </span>
                )}
              </div>

              {exactTwins.length > 0 ? (
                <div className="space-y-3">
                  {exactTwins.map((twin) => (
                    <div
                      key={twin.profileId}
                      className="rounded-3xl border border-lime-400/50 bg-gradient-to-br from-lime-400/15 via-zinc-900 to-fuchsia-500/10 p-5 shadow-xl"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xl font-black text-white">
                              {twin.displayName}
                            </span>
                            <span className="rounded-full bg-lime-400 px-2.5 py-0.5 text-xs font-black text-zinc-950">
                              {twin.isConfirmedTwin ? "Verified Audio Twin" : twin.confidenceLabel}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-zinc-300">
                            {twin.city}, {twin.country}
                            {twin.age ? ` • ${twin.age}` : ""}
                            {twin.zodiac && twin.zodiac !== "Locked" ? ` • ${twin.zodiac}` : ""}
                            {twin.joinYear ? ` • Joined ${twin.joinYear}` : ""}
                          </p>
                        </div>
                        <button
                          onClick={() => openChatOrPromptAuth(twin)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-lime-400 px-4 py-2.5 text-xs font-black text-zinc-950 transition hover:bg-lime-300"
                        >
                          <MessageCircle className="h-4 w-4" />
                          {unlocked || demoMode ? "Chat & Verify Twin" : "Unlock to Chat"}
                        </button>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {twin.sharedReasons.map((reason) => (
                          <span
                            key={reason}
                            className="inline-flex items-center gap-1 rounded-full border border-lime-400/30 bg-zinc-950/60 px-2.5 py-1 text-[11px] font-semibold text-lime-200"
                          >
                            <CheckCircle2 className="h-3 w-3 text-lime-400" />
                            {reason}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-6 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-fuchsia-500/15 text-fuchsia-300">
                    <Radio className="h-6 w-6" />
                  </div>
                  <h3 className="mt-3 text-base font-bold text-white">
                    Twin Radar Active — Your Exact Twin Hasn&apos;t Landed Yet
                  </h3>
                  <p className="mx-auto mt-1.5 max-w-md text-xs text-zinc-400">
                    We&apos;re watching for your{" "}
                    {submission.twinAge ? `${submission.twinAge}yo ` : ""}
                    {submission.twinZodiac} in{" "}
                    {[submission.twinCity, submission.twinCountry].filter(Boolean).join(", ")}. Post
                    your 9:16 Story Card to TikTok or IG Stories to summon them!
                  </p>
                  <button
                    onClick={() => setShowShareModal(true)}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-fuchsia-500 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-fuchsia-400"
                  >
                    <Share2 className="h-4 w-4" />
                    Generate &ldquo;Find My Twin&rdquo; Story Card
                  </button>
                </div>
              )}
            </div>

            {/* Audio Cousins Block */}
            <div className="space-y-3">
              <div>
                <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-black text-white">
                  <Users className="h-5 w-5 text-cyan-400" />
                  Your Top Audio Cousins ({audioCousinCount})
                </h2>
                <p className="text-xs text-zinc-400">
                  Real listeners already here who overlap on your core artists, standout picks, or
                  repeat tracks.
                </p>
              </div>

              {audioCousins.length === 0 ? (
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 text-center text-xs text-zinc-400">
                  No Audio Cousins matched yet—share your Story Card to bring more listeners with
                  your taste!
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {audioCousins.map((cousin) => (
                    <div
                      key={cousin.profileId}
                      className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 transition hover:border-zinc-700"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-bold text-white">{cousin.displayName}</h3>
                            <p className="text-xs text-zinc-400">
                              {cousin.city}, {cousin.country}
                              {cousin.age ? ` • ${cousin.age}` : ""}
                              {cousin.zodiac && cousin.zodiac !== "Locked"
                                ? ` • ${cousin.zodiac}`
                                : ""}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-bold text-cyan-300">
                            {cousin.confidenceLabel}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {cousin.sharedReasons.map((r) => (
                            <span
                              key={r}
                              className="rounded-full border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-zinc-300"
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                      </div>

                      <button
                        onClick={() => openChatOrPromptAuth(cousin)}
                        className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 py-2.5 text-xs font-bold text-zinc-100 transition hover:border-lime-400 hover:text-lime-300"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        {unlocked || demoMode ? "Swap Tracks & Chat" : "Unlock to Chat"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-900 py-8 text-center text-xs text-zinc-500">
        <div className="mx-auto flex max-w-3xl flex-col items-center justify-between gap-3 px-5 sm:flex-row">
          <p>
            SoundTwin is an unofficial, fan-made project. Not affiliated with Spotify AB. 18+ only.
          </p>
          {hasCardData && (
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-zinc-300 hover:text-lime-300"
            >
              <Coffee className="h-3.5 w-3.5 text-lime-400" />
              100% Free • Share Your Card
            </button>
          )}
        </div>
      </footer>

      {/* Modals */}
      {showShareModal && (
        <ShareCardModal submission={submission} onClose={() => setShowShareModal(false)} />
      )}

      {showOtpModal && (
        <OtpAuthModal
          initialEmail={alertEmail}
          exactTwinCount={exactTwinCount}
          audioCousinCount={audioCousinCount}
          title={otpModalMode === "signin" ? "Sign Back In" : "Unlock Your Matches"}
          subtitle={
            otpModalMode === "signin"
              ? "Enter your email to receive a 6-digit code and load your saved Twin matches & chats."
              : undefined
          }
          onAuthenticated={handleAuthenticated}
          onClose={() => setShowOtpModal(false)}
        />
      )}

      {activeChat && (
        <ChatDrawer
          match={activeChat}
          currentUserId={currentUserId}
          currentUserName={submission.displayName || "You"}
          onUpdateMatch={handleUpdateMatch}
          onClose={() => setActiveChat(null)}
        />
      )}
    </div>
  );
}

const INPUT_CLS =
  "w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-base text-white placeholder-zinc-500 focus:border-lime-400 focus:outline-none sm:text-sm";

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="block">
      <span className="mb-1 block text-xs font-semibold text-zinc-400">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-zinc-500">{hint}</span>}
    </div>
  );
}
