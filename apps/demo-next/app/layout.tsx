import "./demo.css";
import "./store.css";
import "@renderwise/docs-ui/docs.css";

export const metadata = {
  title: "RenderWise + Next.js demo",
  description: "See why your React components re-render, in a Next.js App Router app.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
