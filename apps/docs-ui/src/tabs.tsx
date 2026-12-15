import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Docs } from "./docs";
import type { DocsFramework } from "./content";

type Tab = "demo" | "docs";
const TABS: { id: Tab; label: string }[] = [
  { id: "demo", label: "Demo" },
  { id: "docs", label: "Docs" },
];

function setHash(hash: string) {
  try {
    history.replaceState(null, "", location.pathname + location.search + hash);
  } catch {
    /* some sandboxes block history changes: the tabs still work */
  }
}

/**
 * Two tabs: Demo (your page, kept mounted so its state and the panel's recording survive) and
 * Docs (built on first open). Deep links: #docs and #docs/rules.
 */
export function DemoDocsTabs({
  framework,
  children,
}: {
  framework: DocsFramework;
  children: ReactNode;
}) {
  const [tab, setTab] = useState<Tab>("demo");
  const [docsSeen, setDocsSeen] = useState(false);
  const refs = useRef<Record<Tab, HTMLButtonElement | null>>({ demo: null, docs: null });

  const show = (next: Tab) => {
    setTab(next);
    if (next === "docs") setDocsSeen(true);
    setHash(next === "docs" ? "#docs" : "");
    window.scrollTo?.({ top: 0 });
  };

  useEffect(() => {
    const m = /^#docs(?:\/([a-z-]+))?$/.exec(location.hash);
    if (!m) return;
    setTab("docs");
    setDocsSeen(true);
    if (m[1])
      setTimeout(() => document.getElementById(`dd-${m[1]}`)?.scrollIntoView?.(), 0);
  }, []);

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next: Tab = tab === "demo" ? "docs" : "demo";
    show(next);
    refs.current[next]?.focus();
    e.preventDefault();
  };

  return (
    <>
      <div className="dd-bar">
        <div
          className="dd-tabs"
          role="tablist"
          aria-label="Demo or docs"
          onKeyDown={onKey}
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[t.id] = el;
              }}
              role="tab"
              id={`dd-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`dd-panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              className={tab === t.id ? "on" : ""}
              onClick={() => show(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div
        role="tabpanel"
        id="dd-panel-demo"
        aria-labelledby="dd-tab-demo"
        hidden={tab !== "demo"}
      >
        {children}
      </div>
      <div
        role="tabpanel"
        id="dd-panel-docs"
        aria-labelledby="dd-tab-docs"
        hidden={tab !== "docs"}
      >
        {docsSeen && <Docs initial={framework} />}
      </div>
    </>
  );
}
