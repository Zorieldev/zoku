import { useCallback, useEffect, useRef, useState } from "react";
import { fetchNyaaFeed } from "../services/nyaa";

const PROBE_CATEGORIES = ["1_2", "1_3"];
const IDLE = { status: "idle" };

/**
 * Sondea Nyaa para un fansub en 1_2 y 1_3.
 * probe.status: "idle" | "probing" | "choose" | "empty" | "error"
 * runProbe(name) devuelve la categoría si hay exactamente una con resultados; si no, null
 * (y deja probe en "choose" | "empty" | "error"). Respuestas obsoletas (reset/unmount/nuevo probe) se ignoran.
 */
export function useFansubProbe() {
  const [probe, setProbe] = useState(IDLE);
  const requestIdRef = useRef(0);

  useEffect(
    () => () => {
      requestIdRef.current += 1;
    },
    [],
  );

  const reset = useCallback(() => {
    requestIdRef.current += 1;
    setProbe(IDLE);
  }, []);

  const runProbe = useCallback(async (name) => {
    const requestId = ++requestIdRef.current;
    setProbe({ status: "probing", name });

    const results = await Promise.allSettled(
      PROBE_CATEGORIES.map((category) => fetchNyaaFeed({ fansub: name, query: "", category })),
    );
    if (requestId !== requestIdRef.current) return null;

    const found = [];
    let failed = false;
    results.forEach((result, index) => {
      if (result.status !== "fulfilled") {
        failed = true;
        return;
      }
      const data = Array.isArray(result.value?.data) ? result.value.data : [];
      if (data.length > 0) {
        found.push({
          category: PROBE_CATEGORIES[index],
          count: data.length,
          samples: data
            .slice(0, 3)
            .map((item) => item?.title)
            .filter(Boolean),
        });
      }
    });

    if (found.length === 1 && !failed) {
      setProbe(IDLE);
      return found[0].category;
    }
    if (found.length > 1 || (found.length === 1 && failed)) {
      setProbe({ status: "choose", name, options: found });
      return null;
    }
    setProbe({ status: failed ? "error" : "empty", name });
    return null;
  }, []);

  return { probe, runProbe, reset };
}
