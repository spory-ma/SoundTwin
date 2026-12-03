"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Share2, Sparkles, X } from "lucide-react";
import { UserSubmission } from "@/lib/types";

interface ShareCardModalProps {
  submission: UserSubmission;
  onClose: () => void;
}

export function ShareCardModal({ submission, onClose }: ShareCardModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "soundtwin.app").replace(/^https?:\/\//, "");

  useEffect(() => {
    setCanNativeShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 1080;
    const H = 1920;
    canvas.width = W;
    canvas.height = H;

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#09090b");
    bg.addColorStop(0.45, "#18181b");
    bg.addColorStop(1, "#0f172a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Glowing orbs
    const orb1 = ctx.createRadialGradient(200, 320, 40, 200, 320, 520);
    orb1.addColorStop(0, "rgba(163, 230, 53, 0.28)");
    orb1.addColorStop(1, "rgba(163, 230, 53, 0)");
    ctx.fillStyle = orb1;
    ctx.fillRect(0, 0, W, H);

    const orb2 = ctx.createRadialGradient(880, 1450, 40, 880, 1450, 560);
    orb2.addColorStop(0, "rgba(232, 121, 249, 0.26)");
    orb2.addColorStop(1, "rgba(232, 121, 249, 0)");
    ctx.fillStyle = orb2;
    ctx.fillRect(0, 0, W, H);

    // Top badge
    ctx.fillStyle = "rgba(163, 230, 53, 0.14)";
    roundRect(ctx, 90, 130, 410, 68, 34);
    ctx.fill();
    ctx.strokeStyle = "rgba(163, 230, 53, 0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#bef264";
    ctx.font = "700 30px sans-serif";
    ctx.fillText("SOUNDTWIN  •  2026", 132, 175);

    // Headline
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 84px sans-serif";
    ctx.fillText("LOOKING FOR MY", 90, 330);
    ctx.fillStyle = "#a3e635";
    ctx.fillText("AUDIO TWIN", 90, 428);

    // Subtitle
    ctx.fillStyle = "#a1a1aa";
    ctx.font = "500 34px sans-serif";
    ctx.fillText("If this is you, find me on SoundTwin:", 90, 498);

    // Main Clue Card
    ctx.fillStyle = "rgba(24, 24, 27, 0.88)";
    roundRect(ctx, 90, 560, 900, 860, 44);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 3;
    ctx.stroke();

    const rows: Array<{ label: string; value: string; accent?: string }> = [
      {
        label: "LOCATION",
        value:
          [submission.twinCity, submission.twinCountry].filter(Boolean).join(", ") ||
          "Somewhere across the globe",
      },
      {
        label: "PROFILE",
        value:
          [
            submission.twinAge ? `${submission.twinAge} yrs` : null,
            submission.twinZodiac || null,
            submission.twinJoinYear ? `Joined ${submission.twinJoinYear}` : null,
          ]
            .filter(Boolean)
            .join("  •  ") || "Mystery listener",
      },
      {
        label: "SHARED ARTIST #1",
        value: submission.coreArtist || "—",
        accent: "#a3e635",
      },
      {
        label: "SHARED ARTIST #2",
        value: submission.standoutArtist || submission.topGenre || "—",
        accent: "#e879f9",
      },
      {
        label: "ON REPEAT / VIBE",
        value:
          submission.repeatTrack ||
          submission.recommendedTrack ||
          submission.twinListeningTime ||
          submission.topGenre ||
          "Same frequency",
        accent: "#22d3ee",
      },
    ];

    let y = 650;
    for (const row of rows) {
      ctx.fillStyle = "#71717a";
      ctx.font = "700 24px sans-serif";
      ctx.fillText(row.label, 145, y);

      ctx.fillStyle = row.accent || "#fafafa";
      ctx.font = "800 44px sans-serif";
      ctx.fillText(row.value, 145, y + 54, 790);
      y += 155;
    }

    // Bottom CTA Pill (centered with maxWidth so long domains never overflow)
    ctx.fillStyle = "#a3e635";
    roundRect(ctx, 90, 1510, 900, 140, 36);
    ctx.fill();

    ctx.fillStyle = "#09090b";
    ctx.font = "900 42px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`Match with me at ${siteUrl}`, W / 2, 1595, 820);

    ctx.fillStyle = "#71717a";
    ctx.font = "500 26px sans-serif";
    const fromLoc = [submission.selfCity, submission.selfCountry].filter(Boolean).join(", ");
    ctx.fillText(
      `${fromLoc ? `From ${fromLoc} • ` : ""}Unofficial fan-made Audio Twin finder`,
      W / 2,
      1735,
      900
    );
    ctx.textAlign = "left";
  }, [submission, siteUrl]);

  const caption = `Help me find my Audio Twin! Looking for a ${
    submission.twinAge ? `${submission.twinAge}yo ` : ""
  }${submission.twinZodiac ? `${submission.twinZodiac} ` : ""}in ${
    [submission.twinCity, submission.twinCountry].filter(Boolean).join(", ") || "your city"
  } who listens to ${submission.coreArtist}${
    submission.standoutArtist ? ` + ${submission.standoutArtist}` : ""
  }. Match with me at https://${siteUrl} #AudioTwin #Wrapped`;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = "my-soundtwin-card.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const handleNativeShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !navigator.share) {
      handleDownload();
      return;
    }
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png")
      );
      if (blob) {
        const file = new File([blob], "my-soundtwin-card.png", { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], text: caption, title: "Find My Audio Twin" });
          return;
        }
      }
      await navigator.share({ text: caption, title: "Find My Audio Twin", url: `https://${siteUrl}` });
    } catch {
      // User cancelled share sheet or browser rejected file share
    }
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for restricted in-app webviews
      const area = document.createElement("textarea");
      area.value = caption;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share Story Card"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="relative flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-lime-400" />
            <h3 className="font-bold text-white">9:16 Story Card</h3>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <div className="mx-auto aspect-[9/16] w-full max-w-[260px] overflow-hidden rounded-2xl border border-zinc-800 shadow-lg">
            <canvas ref={canvasRef} className="h-full w-full object-contain" />
          </div>

          <p className="mt-4 text-center text-xs text-zinc-400">
            Post this to TikTok, Instagram Stories, or X to summon your exact Audio Twin.
          </p>

          <div className="mt-4 flex flex-col gap-2.5">
            {canNativeShare ? (
              <button
                onClick={handleNativeShare}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-lime-400 px-4 py-3 font-bold text-zinc-950 transition hover:bg-lime-300"
              >
                <Share2 className="h-4 w-4" />
                Share to Stories / TikTok
              </button>
            ) : null}
            <button
              onClick={handleDownload}
              className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
                canNativeShare
                  ? "border border-zinc-800 bg-zinc-900 text-zinc-100 hover:bg-zinc-800"
                  : "bg-lime-400 text-zinc-950 hover:bg-lime-300"
              }`}
            >
              <Download className="h-4 w-4" />
              Download PNG Story Card
            </button>
            <button
              onClick={handleCopyCaption}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-200 transition hover:bg-zinc-800"
            >
              {copied ? <Check className="h-4 w-4 text-lime-400" /> : <Copy className="h-4 w-4" />}
              {copied ? "Caption Copied!" : "Copy TikTok / X Caption"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
