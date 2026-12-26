import type { Shloka } from "@/lib/types";

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export async function downloadShareCard(
  verse: Shloka,
  takeaway: string,
  options: { translation?: string; tagline?: string; speaker?: string } = {},
): Promise<void> {
  await document.fonts.ready;
  const probe = document.querySelector(".deva");
  const devaFamily = probe ? getComputedStyle(probe).fontFamily : "serif";
  const displayFamily = getComputedStyle(document.body).getPropertyValue("--font-fraunces").trim() || "Georgia, serif";
  const sansFamily = getComputedStyle(document.body).getPropertyValue("--font-outfit").trim() || "sans-serif";
  try {
    await document.fonts.load(`64px ${devaFamily}`);
  } catch {
    /* the card still downloads with a fallback face */
  }

  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const sky = ctx.createLinearGradient(0, 0, 0, 1350);
  sky.addColorStop(0, "#f8f2e8");
  sky.addColorStop(1, "#ead9c4");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1080, 1350);

  ctx.strokeStyle = "#d4652f";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(120, 118, 28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#d4652f";
  ctx.beginPath();
  ctx.arc(120, 90, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#2a2118";
  ctx.font = `600 42px ${sansFamily}`;
  ctx.fillText("KSHAN", 168, 112);
  ctx.fillStyle = "#7a6a5c";
  ctx.font = `400 28px ${sansFamily}`;
  ctx.fillText(options.tagline ?? "A minute with the Gita", 168, 152);

  ctx.strokeStyle = "rgba(180, 120, 60, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(88, 210);
  ctx.lineTo(992, 210);
  ctx.stroke();

  ctx.fillStyle = "#2a2118";
  ctx.font = `400 54px ${devaFamily}`;
  ctx.textAlign = "left";
  let y = 290;
  for (const line of wrap(ctx, verse.devanagari, 900).slice(0, 8)) {
    ctx.fillText(line, 88, y);
    y += 78;
  }

  y += 10;
  ctx.fillStyle = "#6d5c4e";
  ctx.font = `italic 30px ${displayFamily}`;
  for (const line of wrap(ctx, verse.reading, 900).slice(0, 6)) {
    ctx.fillText(line, 88, y);
    y += 44;
  }

  y += 18;
  ctx.fillStyle = "#2a2118";
  ctx.font = `400 34px ${displayFamily}`;
  for (const line of wrap(ctx, options.translation ?? verse.translation, 900).slice(0, 6)) {
    ctx.fillText(line, 88, y);
    y += 48;
  }

  y = Math.max(y + 36, 980);
  ctx.fillStyle = "#fffaf4";
  roundRect(ctx, 72, y, 936, 210, 28);
  ctx.fill();
  ctx.fillStyle = "#d4652f";
  ctx.fillRect(72, y, 10, 210);
  ctx.fillStyle = "#8c3d22";
  ctx.font = `560 36px ${displayFamily}`;
  const takeawayLines = wrap(ctx, takeaway, 820).slice(0, 3);
  takeawayLines.forEach((line, index) => ctx.fillText(line, 112, y + 78 + index * 48));

  ctx.fillStyle = "#6d5c4e";
  ctx.font = `500 28px ${sansFamily}`;
  ctx.fillText(`${verse.chapter}.${verse.verse}  ·  ${options.speaker ?? verse.speaker}`, 88, 1288);

  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = `kshan-${verse.chapter}-${verse.verse}.png`;
  link.click();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
