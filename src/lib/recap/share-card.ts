import type { RecapPageData } from "./recap-engine";

export type WrapRecapPage = Extract<RecapPageData, { kind: "wrap" }>;
export type RecapShareResult = "shared" | "downloaded" | "copied" | "failed";

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1440;

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(" ");
        lines.push(truncateToWidth(ctx, rest, maxWidth));
        return lines;
      }
    }
  }
  lines.push(truncateToWidth(ctx, current, maxWidth));
  return lines;
}

function truncateToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radii: readonly [number, number, number, number],
) {
  const [tl, tr, br, bl] = radii;
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + width - tr, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + tr);
  ctx.lineTo(x + width, y + height - br);
  ctx.quadraticCurveTo(x + width, y + height, x + width - br, y + height);
  ctx.lineTo(x + bl, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  const parts = dataUrl.split(",");
  if (parts.length !== 2) return null;
  const mimeMatch = parts[0].match(/data:([^;]+);base64/);
  const mime = mimeMatch?.[1] ?? "image/png";
  const binary = atob(parts[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Synchronously renders the closing "That's a Wrap" keepsake poster into a
 * high-resolution PNG blob so mobile browsers (especially iOS Safari) keep
 * their user-gesture activation when invoking `navigator.share`.
 */
export function renderRecapWrapImageBlobSync(page: WrapRecapPage): Blob | null {
  if (typeof document === "undefined") return null;

  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const displayFont = '"Barlow Condensed", ui-sans-serif, system-ui, sans-serif';
  const bodyFont = '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif';
  const monoFont = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

  // Outer warm canvas background
  ctx.fillStyle = "#f7f4ee";
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Subtle dot grid matching the app background
  ctx.fillStyle = "rgba(0, 0, 0, 0.06)";
  for (let gx = 24; gx < CARD_WIDTH; gx += 40) {
    for (let gy = 24; gy < CARD_HEIGHT; gy += 40) {
      ctx.beginPath();
      ctx.arc(gx, gy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Main poster card
  const pad = 56;
  const cardX = pad;
  const cardY = pad;
  const cardW = CARD_WIDTH - pad * 2;
  const cardH = CARD_HEIGHT - pad * 2;
  const innerX = cardX + 68;
  const innerW = cardW - 136;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, [18, 44, 44, 18]);
  ctx.fillStyle = "#FFFDF7";
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#000000";
  ctx.stroke();

  // Headline ("THAT'S A WRAP")
  ctx.fillStyle = "#000000";
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.font = `900 108px ${displayFont}`;
  const headlineLines = wrapLines(ctx, page.headline.toUpperCase(), innerW, 2);
  let y = cardY + 72;
  for (const line of headlineLines) {
    ctx.fillText(line, innerX, y);
    y += 98;
  }

  // Player name & year/archetype section
  y += 46;
  ctx.font = `900 92px ${displayFont}`;
  const nameLines = wrapLines(ctx, page.playerName.toUpperCase(), innerW, 2);
  for (const line of nameLines) {
    ctx.fillText(line, innerX, y);
    y += 88;
  }

  y += 14;
  ctx.font = `700 28px ${monoFont}`;
  ctx.fillStyle = "#262626";
  const metaText = `${page.year}${page.archetype ? ` · ${page.archetype.toUpperCase()}` : ""}`;
  ctx.fillText(truncateToWidth(ctx, metaText, innerW), innerX, y);
  y += 56;

  // Rule under player name
  ctx.fillStyle = "#000000";
  ctx.fillRect(innerX, y, innerW, 5);
  y += 48;

  // Big matches total in a lime highlight band
  const totalBoxH = 212;
  drawRoundedRect(ctx, innerX, y, innerW, totalBoxH, [24, 24, 24, 24]);
  ctx.fillStyle = "#ccff00";
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#000000";
  ctx.stroke();

  ctx.fillStyle = "#000000";
  ctx.font = `900 160px ${displayFont}`;
  const numStr = String(page.totalMatches);
  const numW = ctx.measureText(numStr).width;
  ctx.fillText(numStr, innerX + 36, y + 28);

  ctx.font = `900 54px ${displayFont}`;
  const labelX = innerX + 36 + numW + 34;
  ctx.fillText("MATCHES", labelX, y + 58);
  ctx.fillText("PLAYED.", labelX, y + 112);

  y += totalBoxH + 52;

  // Labeled stats table
  ctx.fillStyle = "#000000";
  ctx.fillRect(innerX, y, innerW, 5);

  const rows: readonly [string, string][] = [
    ["WIN RATE", `${page.winRatePercent}%`],
    ["TOP PARTNER", page.topPartnerName ?? "Solo / Open"],
    ["RATING", page.ratingHighlight ?? "Unrated"],
  ];

  for (const [label, value] of rows) {
    y += 32;
    ctx.textAlign = "left";
    ctx.font = `700 26px ${monoFont}`;
    ctx.fillStyle = "#404040";
    ctx.fillText(label, innerX, y + 6);

    ctx.textAlign = "right";
    ctx.font = `800 34px ${bodyFont}`;
    ctx.fillStyle = "#000000";
    ctx.fillText(truncateToWidth(ctx, value, innerW - 260), innerX + innerW, y);

    y += 64;
    ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
    ctx.fillRect(innerX, y, innerW, 3);
  }

  // Footer
  const footerY = cardY + cardH - 96;
  ctx.fillStyle = "#000000";
  ctx.fillRect(innerX, footerY, innerW, 5);

  ctx.font = `700 24px ${monoFont}`;
  ctx.fillStyle = "#000000";
  ctx.textAlign = "left";
  ctx.fillText("PICKLEBALL RECAP", innerX, footerY + 26);
  ctx.textAlign = "right";
  ctx.fillText(String(page.year), innerX + innerW, footerY + 26);

  try {
    return dataUrlToBlob(canvas.toDataURL("image/png"));
  } catch {
    return null;
  }
}

export async function renderRecapWrapImageBlob(page: WrapRecapPage): Promise<Blob | null> {
  return renderRecapWrapImageBlobSync(page);
}

function copyTextFallback(text: string): boolean {
  if (typeof document === "undefined") return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "-9999px";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  } finally {
    document.body.removeChild(textarea);
  }
  return ok;
}

function downloadImageBlob(blob: Blob, filename: string): boolean {
  if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return false;
  }
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
  return true;
}

/**
 * Synchronously renders a PNG image of the closing recap slide and immediately
 * invokes the native OS share sheet (iOS/Android) within the user gesture,
 * falling back to downloading the PNG or copying the text summary.
 */
export async function shareRecapWrapSlide(
  page: WrapRecapPage,
  renderImage: (page: WrapRecapPage) => Blob | null = renderRecapWrapImageBlobSync,
): Promise<RecapShareResult> {
  const title = `${page.playerName}'s ${page.year} Pickleball Recap`;
  const filename = `pickleball-recap-${page.year}.png`;
  let blob: Blob | null = null;
  try {
    blob = renderImage(page);
  } catch {
    blob = null;
  }

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    if (blob && typeof File !== "undefined") {
      const file = new File([blob], filename, { type: "image/png" });
      const canShareFiles = typeof navigator.canShare !== "function" || navigator.canShare({ files: [file] });
      if (canShareFiles) {
        try {
          await navigator.share({ files: [file], title, text: page.shareText });
          return "shared";
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") {
            return "shared";
          }
          // Some browsers reject mixing text with files; retry with the image file alone.
          try {
            await navigator.share({ files: [file] });
            return "shared";
          } catch (retryError) {
            if (retryError instanceof DOMException && retryError.name === "AbortError") {
              return "shared";
            }
          }
        }
      }
    }

    // Native share without file attachment support
    try {
      await navigator.share({ title, text: page.shareText });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return "shared";
      }
    }
  }

  if (blob && downloadImageBlob(blob, filename)) {
    return "downloaded";
  }

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(page.shareText);
      return "copied";
    } catch {
      // Fall through to legacy textarea copy.
    }
  }

  return copyTextFallback(page.shareText) ? "copied" : "failed";
}
