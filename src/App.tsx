import React, { useState, useEffect } from "react";
import { detectSensitive, summarizeMatches, Finding, SensitiveType, Match } from "./detectSensitive";
import { getDocumentBodyText } from "./app/word/scanDocument";
import { runRedaction } from "./app/redactOrchestrator";
import { groupMatchesByCategory, getCategoryLabel, CategorySummary } from "./utils/groupMatches";
import "./app/styles/app.css";

type View = "idle" | "scanning" | "review" | "done";
type SidebarView = "home" | "settings";
type Status =
  | { kind: "idle" }
  | { kind: "scanning" }
  | { kind: "ready" }
  | { kind: "running" }
  | { kind: "done"; message: string; replacements: number; trackingEnabled: boolean; headerInserted: boolean; warnings: string[] }
  | { kind: "error"; message: string };

export default function App() {
  const [view, setView] = useState<View>("idle");
  const [sidebarView, setSidebarView] = useState<SidebarView>("home");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [findings, setFindings] = useState<Finding[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [categorySummaries, setCategorySummaries] = useState<Map<SensitiveType, CategorySummary>>(new Map());
  const [showExamples, setShowExamples] = useState<Record<string, boolean>>({});

  // Apply theme to body
  useEffect(() => {
    document.body.setAttribute("data-theme", theme);
  }, [theme]);

  const isBusy = status.kind === "scanning" || status.kind === "running";
  const totalCount = findings.reduce((sum, f) => sum + f.count, 0);
  const hasResults = categorySummaries.size > 0;

  async function onScan() {
    try {
      setView("scanning");
      setStatus({ kind: "scanning" });
      setFindings([]);
      setMatches([]);
      setCategorySummaries(new Map());
      setShowExamples({});

      const text = await getDocumentBodyText();
      const detectedMatches = detectSensitive(text);
      
      // Store raw matches for summary display
      setMatches(detectedMatches);
      
      // Group for summary dashboard
      const summaries = groupMatchesByCategory(detectedMatches);
      setCategorySummaries(summaries);

      // Also create findings for redaction logic
      const grouped = summarizeMatches(detectedMatches);
      grouped.sort((a, b) => a.type.localeCompare(b.type));
      setFindings(grouped);

      setStatus({ kind: "ready" });
      setView("review");
    } catch (e: any) {
      setStatus({ kind: "error", message: e?.message ?? String(e) });
      setView("idle");
    }
  }

  async function onRedact() {
    try {
      setStatus({ kind: "running" });

      const result = await runRedaction(findings);

      setStatus({
        kind: "done",
        message: "Redaction complete",
        replacements: result.replacements,
        trackingEnabled: result.trackingEnabled,
        headerInserted: result.headerInserted,
        warnings: result.warnings,
      });
      setView("done");
    } catch (e: any) {
      setStatus({ kind: "error", message: e?.message ?? String(e) });
    }
  }

  function toggleTheme() {
    setTheme(prev => prev === "light" ? "dark" : "light");
  }

  function getAccentColor(type: SensitiveType): string {
    switch (type) {
      case SensitiveType.EMAIL:
        return "var(--accent-email)";
      case SensitiveType.PHONE:
        return "var(--accent-phone)";
      case SensitiveType.SSN:
      case SensitiveType.SSN_LAST4:
        return "var(--accent-ssn)";
      default:
        return "var(--accent-blue)";
    }
  }

  function getTypeLabel(type: SensitiveType): string {
    switch (type) {
      case SensitiveType.EMAIL:
        return "Emails";
      case SensitiveType.PHONE:
        return "Phone Numbers";
      case SensitiveType.SSN:
        return "SSNs";
      case SensitiveType.SSN_LAST4:
        return "SSN (Last 4)";
      default:
        return type;
    }
  }

  return (
    <div className="app">
      {/* Sidebar Navigation */}
      <Sidebar currentView={sidebarView} onViewChange={setSidebarView} />

      {/* Main Content */}
      <div className="main-content">
        {/* Header */}
        <div className="header">
          <h1 className="header-title">Document Protection</h1>
          <p className="header-subtitle">
            Redact sensitive info, add a confidential header, and track changes.
          </p>
        </div>

        {/* Fixed Action Bar - Apply Redactions Button */}
        {hasResults && (view === "review" || view === "done") && sidebarView === "home" && (
          <div className="fixed-action-bar">
            <div className="fixed-action-content">
        <button
                className="btn btn-primary fixed-action-btn"
          onClick={onRedact}
                disabled={isBusy || findings.length === 0 || view === "done"}
              >
                {status.kind === "running" ? (
                  <>
                    <span className="loading-dots">
                      <span className="loading-dot"></span>
                      <span className="loading-dot"></span>
                      <span className="loading-dot"></span>
                    </span>
                    Applying…
                  </>
                ) : (
                  "Apply Redactions"
                )}
        </button>
      </div>
          </div>
        )}

        {/* Content Area */}
        <div className="content">
          {sidebarView === "home" && (
            <>
              {/* Step Card #1: Scan */}
              {view === "idle" && (
                <div className="card">
                  <p className="card-description">
                    Scan the document to detect emails, phone numbers, and SSNs.
                  </p>
                  <button
                    className="btn btn-secondary"
                    onClick={onScan}
                    disabled={isBusy}
                  >
                    Scan Document
                  </button>
                </div>
              )}

              {/* Loading Skeleton */}
              {view === "scanning" && (
                <div className="summary-dashboard">
                  <div className="summary-grid">
                    <div className="skeleton skeleton-card"></div>
                    <div className="skeleton skeleton-card"></div>
                    <div className="skeleton skeleton-card"></div>
                  </div>
                </div>
              )}

              {/* Summary Dashboard stays visible after applying */}
              {hasResults && (view === "review" || view === "done") && (
                <div className="summary-dashboard">
                  <div className="summary-grid">
                    {/* Email Card */}
                    {categorySummaries.has(SensitiveType.EMAIL) && (
                      <SummaryCard
                        category={categorySummaries.get(SensitiveType.EMAIL)!}
                        label={getCategoryLabel(SensitiveType.EMAIL)}
                        accentColor={getAccentColor(SensitiveType.EMAIL)}
                      />
                    )}
                    
                    {/* Phone Card */}
                    {categorySummaries.has(SensitiveType.PHONE) && (
                      <SummaryCard
                        category={categorySummaries.get(SensitiveType.PHONE)!}
                        label={getCategoryLabel(SensitiveType.PHONE)}
                        accentColor={getAccentColor(SensitiveType.PHONE)}
                      />
                    )}
                    
                    {/* SSN Card */}
                    {categorySummaries.has(SensitiveType.SSN) && (
                      <SummaryCard
                        category={categorySummaries.get(SensitiveType.SSN)!}
                        label={getCategoryLabel(SensitiveType.SSN)}
                        accentColor={getAccentColor(SensitiveType.SSN)}
                      />
                    )}
                    
                    {/* SSN Last 4 Card */}
                    {categorySummaries.has(SensitiveType.SSN_LAST4) && (
                      <SummaryCard
                        category={categorySummaries.get(SensitiveType.SSN_LAST4)!}
                        label={getCategoryLabel(SensitiveType.SSN_LAST4)}
                        accentColor={getAccentColor(SensitiveType.SSN_LAST4)}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Info Card - What will happen */}
              {hasResults && (view === "review" || view === "done") && (
                <div className="card">
                  <h2 className="card-title">What will happen</h2>
                  <ul className="bullet-list">
                    <li className="bullet-item">Redact detected sensitive text</li>
                    <li className="bullet-item">Insert 'CONFIDENTIAL DOCUMENT' in the header</li>
                    <li className="bullet-item">Enable Track Changes when supported</li>
                  </ul>
                </div>
              )}

              {/* Status/Feedback Area */}
              {status.kind === "done" && (
                <div className="feedback feedback-success">
                  <div className="feedback-success-line">
                    ✓ {status.message} — Replacements: {status.replacements}
                  </div>
                  <div className="feedback-success-line">
                    {status.trackingEnabled
                      ? "✓ Tracking Changes: Enabled"
                      : "Tracking Changes: Not available"}
                  </div>
                </div>
              )}

              {status.kind === "error" && (
                <div className="feedback feedback-error">
                  <div>Error: {status.message}</div>
                  <div className="feedback-error-actions">
                    <a
                      className="retry-link"
                      onClick={(e) => {
                        e.preventDefault();
                        setStatus({ kind: "idle" });
                        setView("idle");
                      }}
                    >
                      Retry
                    </a>
                  </div>
                </div>
              )}

              {/* Footer Hint */}
              <div className="footer-hint">
                Tip: Tracking Changes requires WordApi 1.5+.
              </div>
            </>
          )}

          {sidebarView === "settings" && (
            <div className="settings-view">
              <div className="settings-section">
                <h2 className="settings-title">Appearance</h2>
                <div className="settings-item">
                  <span className="settings-label">Theme</span>
                  <div className="theme-switcher" onClick={toggleTheme}>
                    <span className="settings-label">Light</span>
                    <div className={`theme-toggle ${theme === "dark" ? "active" : ""}`}>
                      <div className="theme-toggle-slider"></div>
                    </div>
                    <span className="settings-label">Dark</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Sidebar Component
interface SidebarProps {
  currentView: SidebarView;
  onViewChange: (view: SidebarView) => void;
}

function Sidebar({ currentView, onViewChange }: SidebarProps) {
  return (
    <div className="sidebar">
      <div
        className={`sidebar-icon ${currentView === "home" ? "active" : ""}`}
        onClick={() => onViewChange("home")}
        title="Home"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      </div>
      <div
        className={`sidebar-icon ${currentView === "settings" ? "active" : ""}`}
        onClick={() => onViewChange("settings")}
        title="Settings"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="3" />
          <path d="M12 1v6m0 6v6m9-9h-6m-6 0H3m15.364-6.364l-4.243 4.243M7.879 16.121l-4.243 4.243m12.728 0l-4.243-4.243M7.879 7.879L3.636 3.636" />
        </svg>
      </div>
    </div>
  );
}

// Summary Card Component
interface SummaryCardProps {
  category: CategorySummary;
  label: string;
  accentColor: string;
}

function SummaryCard({ category, label, accentColor }: SummaryCardProps) {
  return (
    <div 
      className="summary-card" 
      style={{ 
        "--accent-color": accentColor 
      } as React.CSSProperties}
    >
      <h3 className="summary-card-header">
        <span>{label}</span>
        <span className="summary-card-badge">{category.totalCount}</span>
      </h3>
      <div className="summary-card-content">
        {category.items.length > 0 ? (
          <ul className="summary-card-list">
            {category.items.map((item, idx) => (
              <li key={idx} className="summary-card-item">
                <span className="summary-item-value">{item.value}</span>
                {item.count > 1 && (
                  <span className="summary-item-count">({item.count}x)</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="summary-card-empty">No items found</div>
        )}
      </div>
    </div>
  );
}
