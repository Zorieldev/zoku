import { useDragScroll } from "./useDragScroll";

export function useHorizontalDrag(scrollRef, id = null) {
  useDragScroll(scrollRef, {
    direction: "horizontal",
    id: id ? `carousel-${id}` : null,
    springStiffness: 0.12,
    springDamping: 0.65,
  });
}
