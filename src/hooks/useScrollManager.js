import { useDragScroll } from "./useDragScroll";

export function useScrollManager(scrollRef) {
  useDragScroll(scrollRef, {
    direction: "vertical",
    id: "global-main-scroll",
    springStiffness: 0.18,
    springDamping: 0.55,
    // Los overlays de modales llevan data-drag-scroll-ignore (Modal.jsx):
    // el drag sobre el fondo de un modal no debe arrastrar la página de
    // atrás ni activar el rubber band (que aplica transform inline a
    // main.content y secuestra el position: fixed del overlay).
    ignoreSelector: "[data-drag-scroll-ignore]",
    nestedScrollSelector: '[data-drag-scroll-region]',
  });
}
