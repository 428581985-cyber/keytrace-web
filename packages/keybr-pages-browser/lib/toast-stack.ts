const TOAST_STACK_ID = "keybr-bottom-right-toast-stack";

/**
 * Returns a shared bottom-right fixed flex stack container on `document.body`
 * so concurrent floating cards (e.g. backup recovery & issue status toasts)
 * automatically stack vertically with spacing instead of overlapping.
 */
export function getBottomRightToastContainer(): HTMLElement {
  let el = document.getElementById(TOAST_STACK_ID);
  if (el == null) {
    el = document.createElement("div");
    el.id = TOAST_STACK_ID;
    el.style.position = "fixed";
    el.style.insetInlineEnd = "1.5rem";
    el.style.insetBlockEnd = "1.5rem";
    el.style.zIndex = "950";
    el.style.display = "flex";
    el.style.flexDirection = "column-reverse";
    el.style.alignItems = "flex-end";
    el.style.gap = "0.75rem";
    el.style.maxInlineSize = "calc(100vi - 2rem)";
    el.style.pointerEvents = "none";
    document.body.appendChild(el);
  }
  return el;
}
