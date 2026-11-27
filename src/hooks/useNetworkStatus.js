import { useState, useEffect } from "react";

/**
 * Hook reactivo para detectar el estado de conexión a internet.
 * Escucha los eventos 'online' y 'offline' de window con fallback seguro a navigator.onLine.
 *
 * @returns {boolean} true si el navegador/app tiene conexión de red, false si está sin conexión.
 */
export function useNetworkStatus() {
  const [isOnline, setIsOnline] = useState(() => {
    return typeof navigator !== "undefined" && typeof navigator.onLine === "boolean"
      ? navigator.onLine
      : true;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return isOnline;
}
