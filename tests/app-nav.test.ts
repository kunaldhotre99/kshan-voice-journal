import { describe, expect, it } from "vitest";
import {
  hrefForState,
  navState,
  openReflectState,
  openVerseState,
  seedHistoryPlan,
  tabChangeState,
  todayState,
} from "@/lib/appNav";

describe("app history for the back button", () => {
  it("seeds Today, then Gita library and verse, for a shared verse link", () => {
    expect(seedHistoryPlan("")).toEqual([todayState()]);
    const plan = seedHistoryPlan("?verse=2.47");
    expect(plan.map((step) => [step.view, step.verseId])).toEqual([
      ["today", null],
      ["gita", null],
      ["gita", "2.47"],
    ]);
    expect(seedHistoryPlan("?verse=13.35")).toEqual([todayState()]);
  });

  it("pushes a tab from Today and replaces when moving between other tabs", () => {
    expect(tabChangeState(todayState(), "trends")).toEqual({
      mode: "push",
      state: navState({ view: "trends" }),
    });
    expect(tabChangeState(navState({ view: "trends" }), "pro").mode).toBe("replace");
    expect(tabChangeState(navState({ view: "gita", verseId: "1.1" }), "widget").state.view).toBe("widget");
    expect(tabChangeState(navState({ view: "widget" }), "today")).toEqual({
      mode: "replace",
      state: todayState(),
    });
  });

  it("keeps verse query strings shareable and drops them on other screens", () => {
    expect(hrefForState(openVerseState("2.47"), "https://kshan.example/?billing=success")).toBe("/?billing=success&verse=2.47");
    expect(hrefForState(todayState(), "https://kshan.example/?verse=2.47")).toBe("/");
    expect(openReflectState("trends", "m1")).toMatchObject({ view: "reflect", from: "trends", entryId: "m1" });
  });
});
