import ReactDOM from "react-dom/client";
import "./i18n";
import App from "./App";
import { initStore } from "./services/store";
import ErrorBoundary from "./components/ui/ErrorBoundary";

// Deshabilitar el menú contextual por defecto de WebView en producción
if (!import.meta.env.DEV) {
  document.addEventListener("contextmenu", (event) => {
    event.preventDefault();
  });
}

// Deshabilitar la restauración de scroll nativa de Chromium para control total por la SPA
if (typeof window !== "undefined" && "scrollRestoration" in window.history) {
  window.history.scrollRestoration = "manual";
}

async function bootstrap() {
  await initStore();
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);

void bootstrap().catch((error) => {
  // StoreProvider ofrece la recuperación sin reemplazar datos ilegibles.
  console.error('[Store] No se pudieron preparar los datos guardados:', error);
});
