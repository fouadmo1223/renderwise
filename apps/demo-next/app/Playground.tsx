"use client";
import { memo, useCallback, useState } from "react";

type Role = "Admin" | "Editor" | "Viewer";
const ROLES: Role[] = ["Admin", "Editor", "Viewer"];
type Theme = { accent: string };
const STABLE_THEME: Theme = { accent: "#7c8cff" }; // one object, created once

// The card whose props you can edit from the page.
// Declared separately from memo() so the name stays "ProfileCard" in RenderWise.
function ProfileCard(props: {
  name: string;
  role: Role;
  score: number;
  featured: boolean;
  theme: Theme;
  onOpen: () => void;
}) {
  const { name, role, score, featured, theme, onOpen } = props;
  return (
    <article
      className={`profile ${featured ? "featured" : ""}`}
      style={{ borderColor: featured ? theme.accent : undefined }}
    >
      <div className="avatar" style={{ background: theme.accent }}>
        {(name.trim()[0] ?? "?").toUpperCase()}
      </div>
      <div className="who">
        <b>{name || "No name"}</b>
        <span>{role}</span>
      </div>
      <div className="score">
        <b>{score}</b>
        <span>score</span>
      </div>
      <button onClick={onOpen}>Open</button>
    </article>
  );
}
const MemoProfileCard = memo(ProfileCard);

function PropsPlayground() {
  const [name, setName] = useState("Fouad");
  const [role, setRole] = useState<Role>("Editor");
  const [score, setScore] = useState(7);
  const [featured, setFeatured] = useState(false);
  const [freshObject, setFreshObject] = useState(false);
  const [freshFunction, setFreshFunction] = useState(false);
  const [opened, setOpened] = useState(0);
  const [parentRenders, setParentRenders] = useState(0);

  const stableOpen = useCallback(() => setOpened((n) => n + 1), []);
  // When the switches are on, a brand new object / function is created on every render of this parent.
  const theme = freshObject ? { accent: "#7c8cff" } : STABLE_THEME;
  const onOpen = freshFunction ? () => setOpened((n) => n + 1) : stableOpen;

  return (
    <section className="play">
      <h2>Playground: change the props yourself</h2>
      <p className="hint">
        The card below is <code>ProfileCard</code> (wrapped in <code>memo</code>). Edit a
        prop and watch the RenderWise panel: it says <i>why</i> the card re-rendered. Then
        press “Re-render parent” and see what happens when no prop changes.
      </p>

      <div className="play-grid">
        <div className="fields">
          <label className="field">
            <span>name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="field">
            <span>role</span>
            <div className="seg" role="group" aria-label="role">
              {ROLES.map((r) => (
                <button key={r} aria-pressed={role === r} onClick={() => setRole(r)}>
                  {r}
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span>score</span>
            <input
              type="number"
              min={0}
              max={100}
              value={score}
              onChange={(e) => setScore(Number(e.target.value) || 0)}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
            />
            <i /> featured
          </label>

          <div className="sep" />
          <button onClick={() => setParentRenders((n) => n + 1)}>
            Re-render parent ({parentRenders})
          </button>
          <label className="check">
            <input
              type="checkbox"
              checked={freshObject}
              onChange={(e) => setFreshObject(e.target.checked)}
            />
            <i /> New object every render (theme)
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={freshFunction}
              onChange={(e) => setFreshFunction(e.target.checked)}
            />
            <i /> New function every render (onOpen)
          </label>
        </div>

        <div className="preview">
          <MemoProfileCard
            name={name}
            role={role}
            score={score}
            featured={featured}
            theme={theme}
            onOpen={onOpen}
          />
          <pre className="props-box">{`<ProfileCard
  name="${name}"
  role="${role}"
  score={${score}}
  featured={${featured}}
  theme={${freshObject ? "{ accent } ← new object each render" : "THEME ← same object"}}
  onOpen={${freshFunction ? "() => … ← new function each render" : "stableOpen ← same function"}}
/>`}</pre>
          <p className="hint">Opened {opened} time(s).</p>
        </div>
      </div>

      <ol className="try">
        <li>
          Type in <b>name</b>: the card re-renders. In RenderWise the reason is “Its props
          changed” (name).
        </li>
        <li>
          Press <b>Re-render parent</b>: the card does <b>not</b> re-render, because memo
          sees identical props.
        </li>
        <li>
          Turn on <b>New object every render</b>, press Re-render parent again: now it
          re-renders, and RenderWise flags the <code>theme</code> prop (same content, new
          object) as wasted.
        </li>
        <li>
          Turn on <b>New function every render</b> too and check the Issues tab for the
          fix.
        </li>
      </ol>
    </section>
  );
}

export const Playground = memo(PropsPlayground);
