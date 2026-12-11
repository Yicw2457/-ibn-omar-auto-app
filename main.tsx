import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import "./index.css";
import App from "./App.tsx";
import { TRPCProvider } from "./providers/trpc";
import { Toaster } from "@/components/ui/sonner";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <TRPCProvider>
        <App />
        <Toaster position="top-center" richColors dir="rtl" />
      </TRPCProvider>
    </BrowserRouter>
  </StrictMode>,
);

// تسجيل عامل الخدمة (PWA)
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* التطبيق يعمل بدونه */
    });
  });
}
