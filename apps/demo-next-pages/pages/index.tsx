import type { GetStaticProps } from "next";
import { Counter } from "../components/Counter";

type Props = { builtAt: string };

// Runs on the server at build time. Pages Router pages hydrate in the browser like any React app.
export const getStaticProps: GetStaticProps<Props> = async () => ({
  props: { builtAt: new Date().toISOString().slice(0, 10) },
});

export default function Home({ builtAt }: Props) {
  return (
    <main>
      <h1>RenderWise + Next.js Pages Router</h1>
      <p className="lead">
        A page from the <code>pages/</code> folder (built {builtAt}). Press the button a
        few times, open the panel at the bottom and read the Issues tab: every card
        re-renders although <code>memo</code> wraps it, because the page passes a new
        object and a new function each time.
      </p>
      <Counter />
    </main>
  );
}
