import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { copyFor } from "@/lib/i18n";
import { todayHintLine, todayLiveLine } from "@/lib/todayStatus";

const todaySource = readFileSync(path.resolve(__dirname, "../components/TodayScreen.tsx"), "utf8");

describe("today recorder status", () => {
  it("shows one transcribing line and one listening line", () => {
    const copy = copyFor("en");
    expect(todayHintLine("transcribing", true, copy)).toBe("Transcribing your moment...");
    expect(todayLiveLine("transcribing", copy)).toBeNull();
    expect(todayHintLine("recording", true, copy)).toBeNull();
    expect(todayLiveLine("recording", copy)).toBe("Listening...");
    expect(todayHintLine("idle", true, copy)).toMatch(/Tap once/);
    expect(todayLiveLine("idle", copy)).toBeNull();
  });

  it("does not render the transcribing status in two places", () => {
    expect(todaySource.split("copy.transcribing").length - 1).toBe(0);
    expect(todaySource).toContain("todayHintLine");
    expect(todaySource).toContain("todayLiveLine");
    expect(todaySource.split("today-status").length - 1).toBe(1);
    expect(todaySource).not.toMatch(/Transcribing your moment/);
    expect((todaySource.match(/Listening\.\.\./g) ?? []).length).toBe(0);
  });
});
