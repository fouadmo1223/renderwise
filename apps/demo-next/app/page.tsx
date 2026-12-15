import { DemoDocsTabs } from "./DocsTabs";
import { Store } from "./Store";

// This page is a Server Component: it renders once on the server and never re-renders in the
// browser, so RenderWise has nothing to track here. Only the "use client" parts (Store) show up.
export default function Page() {
  return (
    <DemoDocsTabs framework="next-app">
      <main>
        <div className="topbar">
          <span className="brand">
            <i />
            renderwise
          </span>
          <span className="badge">Next.js App Router</span>
          <kbd>Alt + Shift + R</kbd>
        </div>
        <div className="hero">
          <h1>RenderWise + Next.js</h1>
          <p className="lead">
            A small store built with the App Router. Four things re-render here for
            reasons that only show up in real apps: context, search, a cart badge and a
            live feed.
          </p>
        </div>
        <ol className="steps">
          <li>
            <span>1</span>
            <div>
              <b>Open the panel</b> with the pill at the bottom, then press{" "}
              <b>Bump counter</b> a few times and type in the search box.
            </div>
          </li>
          <li>
            <span>2</span>
            <div>
              <b>Open Components</b> and click a name. The detail says <i>why</i> it
              rendered, for example “Its context changed”.
            </div>
          </li>
          <li>
            <span>3</span>
            <div>
              Turn on <b>Apply fixes</b>, press Clear in the panel and do the same again.
            </div>
          </li>
        </ol>
        <Store />
        <p className="foot">
          This heading, the steps and this footer are Server Components, so they never
          re-render. RenderWise is dev-only; hosted demos force it on so you can try it.
        </p>
      </main>
    </DemoDocsTabs>
  );
}
