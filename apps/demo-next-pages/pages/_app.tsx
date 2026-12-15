import type { AppProps } from "next/app";
import "../styles/app.css";

// RenderWise is started in instrumentation-client.ts (it runs before Next hydrates the page).
// Do not import "renderwise/init" here: by the time _app loads, react-dom is already evaluated.
export default function App({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />;
}
