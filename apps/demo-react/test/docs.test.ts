// The Docs tab: opens on demand, keeps the demo mounted, and lists what the code defines.
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { ISSUE_RULES } from "@renderwise/core";
import { OPTION_DOCS } from "@renderwise/panel";
import { DemoDocsTabs } from "@renderwise/docs-ui";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let el: HTMLElement;
let root: Root;
beforeEach(() => {
  el = document.createElement("div");
  document.body.appendChild(el);
  history.replaceState(null, "", "/");
  window.scrollTo = () => undefined; // jsdom does not implement it
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
});

function mount(framework: "vite" | "next-app" | "next-pages" = "vite") {
  const demo = React.createElement("main", { id: "demo" }, "the demo");
  root = createRoot(el);
  act(() => root.render(React.createElement(DemoDocsTabs, { framework }, demo)));
}
const tab = (name: string) =>
  [...el.querySelectorAll<HTMLButtonElement>("[role=tab]")].find(
    (b) => b.textContent === name,
  )!;

it("starts on the demo and builds the docs only when opened", () => {
  mount();
  expect(tab("Demo").getAttribute("aria-selected")).toBe("true");
  expect(el.querySelector(".dd")).toBeNull();
  act(() => tab("Docs").click());
  expect(tab("Docs").getAttribute("aria-selected")).toBe("true");
  expect(el.querySelector(".dd")).not.toBeNull();
  expect(location.hash).toBe("#docs");
});

it("keeps the same demo element mounted while on the Docs tab", () => {
  mount();
  const before = el.querySelector("#demo");
  act(() => tab("Docs").click());
  expect(el.querySelector("#demo")).toBe(before);
  expect(el.querySelector<HTMLElement>("#dd-panel-demo")!.hidden).toBe(true);
  act(() => tab("Demo").click());
  expect(el.querySelector("#demo")).toBe(before);
  expect(el.querySelector<HTMLElement>("#dd-panel-demo")!.hidden).toBe(false);
});

it("lists every built-in rule and every option, straight from the code", () => {
  mount();
  act(() => tab("Docs").click());
  const text = el.querySelector(".dd")!.textContent ?? "";
  for (const id of Object.keys(ISSUE_RULES)) expect(text).toContain(id);
  for (const name of Object.keys(OPTION_DOCS)) expect(text).toContain(name);
  // every rule card says when NOT to fix
  expect(el.querySelectorAll(".dd-rule .dd-not").length).toBe(
    Object.keys(ISSUE_RULES).length,
  );
  expect(text).toContain("defineRule");
});

it("opens on the guide for the demo's framework and switches", () => {
  mount("next-app");
  act(() => tab("Docs").click());
  const pressed = () => el.querySelector(".dd-seg [aria-pressed=true]")!.textContent;
  expect(pressed()).toBe("Next.js App Router");
  expect(el.querySelector(".dd")!.textContent).toContain("instrumentation-client.ts");
  const vite = [...el.querySelectorAll<HTMLButtonElement>(".dd-seg button")].find(
    (b) => b.textContent === "React + Vite",
  )!;
  act(() => vite.click());
  expect(pressed()).toBe("React + Vite");
  expect(el.querySelector(".dd")!.textContent).toContain("src/main.tsx");
});

it("opens the Docs tab from a #docs link", async () => {
  history.replaceState(null, "", "/#docs/rules");
  mount();
  await act(async () => {});
  expect(tab("Docs").getAttribute("aria-selected")).toBe("true");
  expect(el.querySelector("#dd-rules")).not.toBeNull();
});

it("never uses a native select", () => {
  mount();
  act(() => tab("Docs").click());
  expect(el.querySelector("select")).toBeNull();
});
