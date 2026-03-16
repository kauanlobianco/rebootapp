import { createRoot } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import App from "./App.tsx";
import "./index.css";

const html = document.documentElement;
const body = document.body;

if (Capacitor.isNativePlatform()) {
  const platformClass = `capacitor-${Capacitor.getPlatform()}`;
  if (html) {
    html.classList.add("is-native", "capacitor-native", platformClass);
  }
  if (body) {
    body.classList.add("is-native", "capacitor-native", platformClass);
  }
}

const root = document.getElementById("root");

if (root) {
  createRoot(root).render(<App />);
} else {
  console.warn("[Reboot] Root element not found during bootstrap.");
}
