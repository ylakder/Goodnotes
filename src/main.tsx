import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { initializeOfflineDatabase } from "./offlineDatabase";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "@fontsource-variable/epilogue/index.css";
import "@fontsource-variable/fraunces/index.css";
import "@fontsource/noto-naskh-arabic/600.css";
import "@fontsource/noto-naskh-arabic/700.css";
import "@fontsource/playpen-sans/400.css";
import "@fontsource/playpen-sans-arabic/400.css";
import "./index.css";
import "./theme.css";

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Goodnotes root element was not found.");

const root = createRoot(rootElement);
const savedLanguage = localStorage.getItem("goodnotes-language") === "ar" ? "ar" : "en";
rootElement.innerHTML = savedLanguage === "ar"
  ? '<div class="app-startup-screen" dir="rtl" lang="ar">جارٍ تجهيز مكتبتك دون اتصال…</div>'
  : '<div class="app-startup-screen">Preparing your offline library…</div>';

void initializeOfflineDatabase().then(
  () => {
    window.goodnotes?.onPrepareClose?.(() => {
      window.dispatchEvent(new Event("goodnotes:prepare-close"));
    });
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  },
  (error: unknown) => {
    console.error("Goodnotes offline database initialization failed:", error);
    rootElement.innerHTML = savedLanguage === "ar"
      ? '<div class="app-startup-screen app-startup-error" dir="rtl" lang="ar">تعذر تهيئة قاعدة البيانات المحلية. لم يتم حذف بياناتك الحالية. أعد تشغيل Goodnotes وتحقق من مساحة القرص المتاحة.</div>'
      : '<div class="app-startup-screen app-startup-error">Could not initialize the local database. Your existing data has not been deleted. Restart Goodnotes and check available disk space.</div>';
  },
);
