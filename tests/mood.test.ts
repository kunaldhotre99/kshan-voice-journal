import { describe, expect, it } from "vitest";
import { detectMood } from "@/lib/mood";
import { SAMPLE_HISTORY, SAMPLE_MINUTES } from "@/lib/samples";

describe("mood tagging", () => {
  it("tags the sample minutes", () => {
    const byId = Object.fromEntries(SAMPLE_MINUTES.map((sample) => [sample.id, sample.text]));
    expect(detectMood(byId.work)).toBe("Stressed");
    expect(detectMood(byId.night)).toBe("Anxious");
    expect(detectMood(byId.snap)).toBe("Frustrated");
    expect(detectMood(byId.walk)).toBe("Grateful");
  });

  it("tags every day of the sample fortnight", () => {
    for (const day of SAMPLE_HISTORY) {
      expect(detectMood(day.text), day.text).toBe(day.expectMood);
    }
  });

  it("rests on Calm when the minute has no mood signal", () => {
    expect(detectMood("Today I went to the shop and came home.")).toBe("Calm");
  });

  it("does not call study, exams, procrastination, or deadlines Calm", () => {
    expect(detectMood("putting off studying for my exams")).not.toBe("Calm");
    expect(detectMood("putting off studying for my exams")).toBe("Anxious");
    expect(detectMood("I keep procrastinating on the essay")).toBe("Frustrated");
    expect(detectMood("The deadlines are stacking up")).toBe("Stressed");
    expect(detectMood("I snapped at my colleague in the standup.")).toBe("Frustrated");
  });
});
