import { copyFor } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";

export type Tab = "today" | "trends" | "gita" | "widget" | "pro";

const TABS: Array<{ id: Tab; labelKey: "tabToday" | "tabTrends" | "tabGita" | "tabWidget" | "tabProfile"; icon: "today" | "trends" | "gita" | "widget" | "profile" }> = [
  { id: "today", labelKey: "tabToday", icon: "today" },
  { id: "trends", labelKey: "tabTrends", icon: "trends" },
  { id: "gita", labelKey: "tabGita", icon: "gita" },
  { id: "widget", labelKey: "tabWidget", icon: "widget" },
  { id: "pro", labelKey: "tabProfile", icon: "profile" },
];

export function TabBar({
  current,
  onChange,
  preferredLanguage,
}: {
  current: Tab;
  onChange: (tab: Tab) => void;
  preferredLanguage: PreferredLanguage;
}) {
  const copy = copyFor(preferredLanguage);
  return (
    <nav className="tabs" aria-label={copy.navPrimary}>
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={current === tab.id ? "tab on" : "tab"}
          aria-current={current === tab.id ? "page" : undefined}
          onClick={() => onChange(tab.id)}
        >
          <Icon name={tab.icon} />
          <span>{copy[tab.labelKey]}</span>
        </button>
      ))}
    </nav>
  );
}

function Icon({ name }: { name: "today" | "trends" | "gita" | "widget" | "profile" }) {
  if (name === "today") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="12" cy="4.5" r="1.2" fill="currentColor" />
      </svg>
    );
  }
  if (name === "trends") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 16.5 9 11l3.2 3.2L20 7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M15 7h5v5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (name === "gita") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 4.5h7.5A3.5 3.5 0 0 1 18 8v11.5H8.5A2.5 2.5 0 0 1 6 17V6.5A2 2 0 0 1 8 4.5Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M8 17h10" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    );
  }
  if (name === "widget") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="4" width="7" height="7" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <rect x="13" y="4" width="7" height="7" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <rect x="4" y="13" width="16" height="7" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3.15" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M6.15 19.2c.95-3.1 3.05-4.6 5.85-4.6s4.9 1.5 5.85 4.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
