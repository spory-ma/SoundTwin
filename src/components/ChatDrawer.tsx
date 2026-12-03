"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Lock,
  Music2,
  Send,
  Sparkles,
  Unlock,
  X,
} from "lucide-react";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase";
import { ChatMessage, MatchCandidate } from "@/lib/types";

interface ChatDrawerProps {
  match: MatchCandidate;
  currentUserId: string;
  currentUserName: string;
  onUpdateMatch: (updated: MatchCandidate) => void;
  onClose: () => void;
}

/** Strict HTTPS-only URL sanitizer to prevent javascript:/data: XSS via trackUrl */
function getSafeHttpsUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function ChatDrawer({
  match,
  currentUserId,
  currentUserName,
  onUpdateMatch,
  onClose,
}: ChatDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [showTrackBox, setShowTrackBox] = useState(false);
  const [trackTitle, setTrackTitle] = useState("");
  const [trackUrl, setTrackUrl] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const supabaseReady =
    isSupabaseConfigured() &&
    !match.matchId.startsWith("preview-") &&
    !match.matchId.startsWith("locked-");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!supabaseReady) {
      setMessages([
        {
          id: "welcome-1",
          matchId: match.matchId,
          senderId: match.profileId,
          senderName: match.displayName,
          body:
            match.matchType === "exact_twin"
              ? `Wait no way—are we actually each other's Audio Twin?! You listen to ${match.coreArtist} too??`
              : `Hey! Saw we both overlap on ${match.coreArtist}. Drop a track you've had on repeat lately!`,
          trackTitle: match.repeatTrack ? `${match.repeatTrack} — ${match.coreArtist}` : null,
          trackUrl: match.repeatTrack
            ? `https://open.spotify.com/search/${encodeURIComponent(`${match.repeatTrack} ${match.coreArtist}`)}`
            : null,
          createdAt: new Date().toISOString(),
          isMe: false,
        },
      ]);
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    let active = true;
    const loadMessages = async () => {
      const { data } = await supabase
        .from("messages")
        .select("id, match_id, sender_id, body, track_url, track_title, created_at")
        .eq("match_id", match.matchId)
        .order("created_at", { ascending: true });

      if (active && data) {
        setMessages(
          data.map((m) => ({
            id: m.id,
            matchId: m.match_id,
            senderId: m.sender_id,
            senderName: m.sender_id === currentUserId ? currentUserName : match.displayName,
            body: m.body,
            trackUrl: getSafeHttpsUrl(m.track_url),
            trackTitle: m.track_title,
            createdAt: m.created_at,
            isMe: m.sender_id === currentUserId,
          }))
        );
      }
    };

    loadMessages();

    const channel = supabase
      .channel(`match-chat-${match.matchId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `match_id=eq.${match.matchId}`,
        },
        (payload) => {
          const row = payload.new as {
            id: string;
            match_id: string;
            sender_id: string;
            body: string;
            track_url: string | null;
            track_title: string | null;
            created_at: string;
          };
          setMessages((prev) => {
            if (prev.some((m) => m.id === row.id)) return prev;
            return [
              ...prev,
              {
                id: row.id,
                matchId: row.match_id,
                senderId: row.sender_id,
                senderName: row.sender_id === currentUserId ? currentUserName : match.displayName,
                body: row.body,
                trackUrl: getSafeHttpsUrl(row.track_url),
                trackTitle: row.track_title,
                createdAt: row.created_at,
                isMe: row.sender_id === currentUserId,
              },
            ];
          });
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [
    match.matchId,
    match.profileId,
    match.displayName,
    match.coreArtist,
    match.repeatTrack,
    match.matchType,
    currentUserId,
    currentUserName,
    supabaseReady,
  ]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setChatError(null);
    const cleanBody =
      inputText.trim() || (trackTitle.trim() ? `Check out this track: ${trackTitle.trim()}` : "");
    if (!cleanBody) return;

    let safeUrl: string | null = null;
    if (trackUrl.trim()) {
      safeUrl = getSafeHttpsUrl(trackUrl);
      if (!safeUrl) {
        setChatError("Track link must start with https://");
        return;
      }
    }

    const cleanTitle = trackTitle.trim().slice(0, 200) || (safeUrl ? "Shared Track / Playlist" : null);

    setSending(true);
    try {
      if (!supabaseReady) {
        const myMsg: ChatMessage = {
          id: `local-${Date.now()}`,
          matchId: match.matchId,
          senderId: currentUserId,
          senderName: currentUserName,
          body: cleanBody,
          trackUrl: safeUrl,
          trackTitle: cleanTitle,
          createdAt: new Date().toISOString(),
          isMe: true,
        };
        setMessages((prev) => [...prev, myMsg]);
        setInputText("");
        setTrackTitle("");
        setTrackUrl("");
        setShowTrackBox(false);
        return;
      }

      const supabase = getSupabaseBrowserClient()!;
      const { error: insertError } = await supabase.from("messages").insert({
        match_id: match.matchId,
        sender_id: currentUserId,
        body: cleanBody.slice(0, 1000),
        track_url: safeUrl,
        track_title: cleanTitle,
      });

      if (insertError) {
        setChatError("Could not send message. Please try again.");
        return;
      }

      setInputText("");
      setTrackTitle("");
      setTrackUrl("");
      setShowTrackBox(false);
    } finally {
      setSending(false);
    }
  };

  const handleToggleReveal = async () => {
    setChatError(null);
    const nextVal = !match.myHandleRevealed;
    if (!supabaseReady) {
      onUpdateMatch({
        ...match,
        myHandleRevealed: nextVal,
        otherHandleRevealed: nextVal,
        revealedHandle: nextVal ? `@${match.displayName.toLowerCase()}.music` : null,
      });
      return;
    }

    const supabase = getSupabaseBrowserClient()!;
    const { data, error } = await supabase.rpc("set_match_reveal_handle", {
      p_match_id: match.matchId,
      p_reveal: nextVal,
    });
    if (error || !data) {
      setChatError("Could not update handle preference.");
      return;
    }
    const res = data as {
      my_revealed: boolean;
      other_revealed: boolean;
      revealed_handle: string | null;
    };
    onUpdateMatch({
      ...match,
      myHandleRevealed: res.my_revealed,
      otherHandleRevealed: res.other_revealed,
      revealedHandle: res.revealed_handle,
    });
  };

  const handleConfirmTwin = async () => {
    setChatError(null);
    if (!supabaseReady) {
      onUpdateMatch({
        ...match,
        myTwinConfirmed: true,
        otherTwinConfirmed: true,
        isConfirmedTwin: true,
      });
      return;
    }

    const supabase = getSupabaseBrowserClient()!;
    const { data, error } = await supabase.rpc("confirm_match_twin", {
      p_match_id: match.matchId,
    });
    if (error || !data) {
      setChatError("Could not confirm twin match.");
      return;
    }
    const res = data as {
      my_confirmed: boolean;
      other_confirmed: boolean;
      is_confirmed_twin: boolean;
    };
    onUpdateMatch({
      ...match,
      myTwinConfirmed: res.my_confirmed,
      otherTwinConfirmed: res.other_confirmed,
      isConfirmedTwin: res.is_confirmed_twin,
    });
  };

  const icebreakers = [
    `No way we both listen to ${match.coreArtist}! What's your #1 track by them?`,
    match.repeatTrack
      ? `Still can't believe we both looped ${match.repeatTrack}!`
      : `Drop a song from your rotation I need to hear right now!`,
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Chat with ${match.displayName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="flex h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-zinc-800 bg-zinc-950 shadow-2xl sm:h-[82dvh] sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-white">{match.displayName}</h3>
              {match.isConfirmedTwin ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-lime-400/20 px-2.5 py-0.5 text-[11px] font-bold text-lime-300">
                  <CheckCircle2 className="h-3 w-3" /> Verified Audio Twin
                </span>
              ) : match.matchType === "exact_twin" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-fuchsia-500/20 px-2.5 py-0.5 text-[11px] font-bold text-fuchsia-300">
                  <Sparkles className="h-3 w-3" /> Potential Twin
                </span>
              ) : (
                <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
                  Audio Cousin
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-400">
              {match.city}, {match.country}
              {match.age ? ` • ${match.age}` : ""}
              {match.zodiac && match.zodiac !== "Locked" ? ` • ${match.zodiac}` : ""}
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-white"
            aria-label="Close chat"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mutual Action Bar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800/80 bg-zinc-900/60 px-5 py-2.5">
          {match.matchType === "exact_twin" && !match.isConfirmedTwin && (
            <button
              onClick={handleConfirmTwin}
              disabled={match.myTwinConfirmed}
              className="inline-flex items-center gap-1.5 rounded-full bg-lime-400 px-3 py-1.5 text-xs font-bold text-zinc-950 transition hover:bg-lime-300 disabled:opacity-60"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {match.myTwinConfirmed ? "Waiting for twin to confirm..." : "Confirm This Is My Twin"}
            </button>
          )}

          {match.revealedHandle ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300">
              <Unlock className="h-3.5 w-3.5" /> Handle unlocked: {match.revealedHandle}
            </span>
          ) : (
            <button
              onClick={handleToggleReveal}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-zinc-500"
            >
              <Lock className="h-3.5 w-3.5 text-zinc-400" />
              {match.myHandleRevealed
                ? "Handle opt-in sent (waiting on them)"
                : "Mutually Reveal IG / Spotify Handle"}
            </button>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <Music2 className="h-8 w-8 text-lime-400/70" />
              <p className="mt-2 text-sm font-semibold text-zinc-200">Break the ice with a track!</p>
              <div className="mt-3 flex flex-col gap-2 w-full max-w-sm">
                {icebreakers.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setInputText(prompt)}
                    className="rounded-xl border border-zinc-800 bg-zinc-900/70 px-3.5 py-2.5 text-left text-xs text-zinc-300 transition hover:border-lime-400/50 hover:text-white"
                  >
                    &ldquo;{prompt}&rdquo;
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const safeHref = getSafeHttpsUrl(msg.trackUrl);
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.isMe ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm ${
                      msg.isMe
                        ? "bg-lime-400 font-medium text-zinc-950"
                        : "border border-zinc-800 bg-zinc-900 text-zinc-100"
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                    {safeHref && (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`mt-2 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                          msg.isMe
                            ? "bg-zinc-950/15 text-zinc-950 hover:bg-zinc-950/25"
                            : "bg-zinc-950/70 text-lime-300 hover:bg-zinc-950"
                        }`}
                      >
                        <Music2 className="h-4 w-4 shrink-0" />
                        <span className="truncate">{msg.trackTitle || "Open Track / Playlist"}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {chatError && (
          <div className="border-t border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
            {chatError}
          </div>
        )}

        {/* Optional Track Icebreaker Box */}
        {showTrackBox && (
          <div className="space-y-2 border-t border-zinc-800 bg-zinc-900/90 px-4 py-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-lime-300">
                <Music2 className="h-3.5 w-3.5" /> Attach a Track or Playlist Link
              </span>
              <button
                type="button"
                onClick={() => setShowTrackBox(false)}
                className="text-xs text-zinc-400 hover:text-white"
              >
                Cancel
              </button>
            </div>
            <input
              type="text"
              value={trackTitle}
              onChange={(e) => setTrackTitle(e.target.value)}
              placeholder="Song or playlist title (e.g. DAYLIGHT DOOM — MOTO BANDIT)"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-base text-white placeholder-zinc-500 focus:border-lime-400 focus:outline-none sm:text-xs"
            />
            <input
              type="url"
              value={trackUrl}
              onChange={(e) => setTrackUrl(e.target.value)}
              placeholder="https://open.spotify.com/track/..."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-base text-white placeholder-zinc-500 focus:border-lime-400 focus:outline-none sm:text-xs"
            />
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="flex items-center gap-2 border-t border-zinc-800 bg-zinc-950 p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]"
        >
          <button
            type="button"
            onClick={() => setShowTrackBox((v) => !v)}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition ${
              showTrackBox
                ? "bg-lime-400/20 text-lime-300"
                : "bg-zinc-900 text-zinc-400 hover:text-white"
            }`}
            title="Send a Track or Playlist Link"
            aria-label="Attach track link"
          >
            <Music2 className="h-5 w-5" />
          </button>
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Say hey or swap a song..."
            className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-base text-white placeholder-zinc-500 focus:border-lime-400 focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={sending}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime-400 text-zinc-950 transition hover:bg-lime-300 disabled:opacity-50"
            aria-label="Send message"
          >
            <Send className="h-5 w-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
