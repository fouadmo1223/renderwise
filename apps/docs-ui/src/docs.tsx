import { useEffect, useRef, useState } from "react";
import {
  CI_STEPS,
  FRAMEWORKS,
  GUIDES,
  LIMITS,
  OPTIONS,
  PANEL_TABS,
  RULES,
  RULE_EXAMPLES,
  type DocsFramework,
} from "./content";

const NAV: { id: string; label: string }[] = [
  { id: "start", label: "Set it up" },
  { id: "panel", label: "Read the panel" },
  { id: "rules", label: "Issue rules" },
  { id: "options", label: "Options" },
  { id: "custom", label: "Write your own rules" },
  { id: "ci", label: "Use it in CI" },
  { id: "limits", label: "Limits" },
];

function CodeBlock({ code, file }: { code: string; file?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = () => {
    const done = () => {
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    };
    try {
      void navigator.clipboard?.writeText(code).then(done, () => undefined);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  };
  return (
    <figure className="dd-code">
      <figcaption>
        <span>{file ?? "terminal"}</span>
        <button type="button" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </figcaption>
      <pre>
        <code>{code}</code>
      </pre>
    </figure>
  );
}

function Section({
  id,
  title,
  lead,
  children,
}: {
  id: string;
  title: string;
  lead?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="dd-sec" id={`dd-${id}`}>
      <h2>{title}</h2>
      {lead && <p className="dd-lead">{lead}</p>}
      {children}
    </section>
  );
}

export function Docs({ initial }: { initial: DocsFramework }) {
  const [fw, setFw] = useState<DocsFramework>(initial);
  const guide = GUIDES[fw];

  const go = (id: string) => {
    document
      .getElementById(`dd-${id}`)
      ?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    try {
      history.replaceState(null, "", `${location.pathname}${location.search}#docs/${id}`);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="dd">
      <header className="dd-head">
        <h1>RenderWise docs</h1>
        <p>
          Everything here is read from the code: the rule list and the options are the
          same data the README is generated from, so this page cannot drift from the
          package.
        </p>
      </header>
      <div className="dd-grid">
        <nav className="dd-nav" aria-label="Docs sections">
          {NAV.map((n) => (
            <button key={n.id} type="button" onClick={() => go(n.id)}>
              {n.label}
            </button>
          ))}
        </nav>
        <div className="dd-main">
          <Section
            id="start"
            title="Set it up"
            lead="Pick your setup. The steps change, the idea does not: start RenderWise before React loads."
          >
            <div className="dd-seg" role="group" aria-label="Framework">
              {FRAMEWORKS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={fw === f.id}
                  className={fw === f.id ? "on" : ""}
                  onClick={() => setFw(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <p className="dd-note">{guide.intro}</p>
            <ol className="dd-steps">
              {guide.steps.map((s) => (
                <li key={s.title}>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                  {s.code && <CodeBlock code={s.code} file={s.file} />}
                </li>
              ))}
            </ol>
          </Section>

          <Section
            id="panel"
            title="Read the panel"
            lead="Open it with the pill at the bottom or Alt + Shift + R. Click around first, then read."
          >
            <dl className="dd-defs">
              {PANEL_TABS.map((t) => (
                <div key={t.name}>
                  <dt>{t.name}</dt>
                  <dd>{t.text}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section
            id="rules"
            title="Issue rules"
            lead="Every finding names its rule. Each one says how to fix it and when NOT to: memo, useMemo and useCallback are not free, so skipping them is often right."
          >
            <div className="dd-rules">
              {RULES.map((r) => (
                <article key={r.id} className="dd-rule">
                  <header>
                    <code>{r.id}</code>
                    <span className="dd-chip">{r.severity}</span>
                    <span className="dd-chip dd-chip-soft">{r.confidence}</span>
                  </header>
                  <p>
                    <b>Fires when</b> {r.firesWhen}.
                  </p>
                  <p>
                    <b>Fix</b> {r.fix}
                  </p>
                  <p className="dd-not">
                    <b>When NOT to fix</b> {r.whenNot}
                  </p>
                </article>
              ))}
            </div>
          </Section>

          <Section
            id="options"
            title="Options"
            lead="Pass these to startRenderWise({ ... }). All are optional."
          >
            <div className="dd-scroll">
              <table className="dd-table">
                <thead>
                  <tr>
                    <th>Option</th>
                    <th>Type</th>
                    <th>Default</th>
                    <th>What it does</th>
                  </tr>
                </thead>
                <tbody>
                  {OPTIONS.map((o) => (
                    <tr key={o.name}>
                      <td>
                        <code>{o.name}</code>
                      </td>
                      <td>
                        <code>{o.type}</code>
                      </td>
                      <td>
                        <code>{o.default}</code>
                      </td>
                      <td>{o.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section
            id="custom"
            title="Write your own rules"
            lead="Check your team's habits. A rule sees names, counts, times and prop kinds, never prop values. A finding must include title, what, fix and whenNotToFix, or it is skipped with a warning."
          >
            {RULE_EXAMPLES.map((e) => (
              <div key={e.title} className="dd-ex">
                <h3>{e.title}</h3>
                <p>{e.text}</p>
                <CodeBlock code={e.code} file="rules.ts" />
              </div>
            ))}
            <p className="dd-note">
              A rule that throws is skipped with one warning, so a bug in your rule never
              breaks the panel. Ids are lower-case letters, digits and dashes and cannot
              reuse a built-in rule name.
            </p>
          </Section>

          <Section
            id="ci"
            title="Use it in CI"
            lead="Catch re-render regressions before they ship."
          >
            <ol className="dd-steps">
              {CI_STEPS.map((s) => (
                <li key={s.title}>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                  <CodeBlock code={s.code} />
                </li>
              ))}
            </ol>
          </Section>

          <Section id="limits" title="Limits">
            <ul className="dd-list">
              {LIMITS.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <p className="dd-note">
              Full details and the roadmap are in the{" "}
              <a href="https://github.com/fouadmo1223/renderwise#readme">README</a>.
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
}
