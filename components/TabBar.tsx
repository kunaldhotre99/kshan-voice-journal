export type Tab = "today" | "trends" | "gita" | "widget" | "pro";

const TABS: Array<{ id: Tab; label: string; icon: "today" | "trends" | "gita" | "widget" | "pro" }> = [
  { id: "today", label: "Today", icon: "today" },
  { id: "trends", label: "Trends", icon: "trends" },
  { id: "gita", label: "Gita", icon: "gita" },
  { id: "widget", label: "Widget", icon: "widget" },
  { id: "pro", label: "Pro", icon: "pro" },
];

export function TabBar({ current, onChange }: { current: Tab; onChange: (tab: Tab) => void }) {
  return (
    <nav className="tabs" aria-label="Primary">
      {TABS.map((tab) => (
        <button key={tab.id} type="button" className={current === tab.id ? "tab on" : "tab"} onClick={() => onChange(tab.id)}>
          <Icon name={tab.icon} />
          <span>{tab.label}</span>
        </button>
      ))}
    </nav>
  );
}

function Icon({ name }: { name: "today" | "trends" | "gita" | "widget" | "pro" }) {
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
      <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 8.5v7M8.5 12h7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
