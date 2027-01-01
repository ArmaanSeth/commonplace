"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cleanSelection } from "@/lib/text";

type Offer = { term: string; text: string; x: number; y: number; menu: boolean; host?: Element };

const LOOKUP_AREA = "[data-lookup]";
const areaOf = (node: Node | null) => (node instanceof Element ? node : node?.parentElement)?.closest(LOOKUP_AREA) ?? null;

/** The word under a point, as a range, or undefined when the point is not on text. */
function wordAt(x: number, y: number) {
  const position = document.caretPositionFromPoint?.(x, y);
  const caret = position ? { node: position.offsetNode, offset: position.offset } : undefined;
  const legacy = caret ? undefined : document.caretRangeFromPoint?.(x, y);
  const node = caret?.node ?? legacy?.startContainer;
  const offset = caret?.offset ?? legacy?.startOffset ?? 0;
  if (!node || node.nodeType !== Node.TEXT_NODE) return undefined;

  const text = node.textContent ?? "";
  const part = /[\p{L}\p{N}'’-]/u;
  let start = offset;
  let end = offset;
  while (start > 0 && part.test(text[start - 1])) start--;
  while (end < text.length && part.test(text[end])) end++;
  if (start === end) return undefined;

  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  // A click in the empty space after a line of text lands on its last word.
  const onWord = [...range.getClientRects()].some(
    (box) => x >= box.left - 3 && x <= box.right + 3 && y >= box.top - 3 && y <= box.bottom + 3,
  );
  return onWord ? range : undefined;
}

/**
 * Lets the person look up a word they see inside a meaning or example.
 * Mouse: right-click a word, or a selected phrase. Touch: press and hold a word, then tap the button that appears.
 * The text must sit in an element marked `data-lookup`.
 */
export function SelectionLookup() {
  const router = useRouter();
  const [offer, setOffer] = useState<Offer>();
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<number>(undefined);
  // What the person last used, which decides between a menu and a button. A screen size or
  // a media query can't tell, because laptops with touch screens have both.
  const pointer = useRef("");

  const close = useCallback(() => setOffer(undefined), []);

  useEffect(() => {
    // Touch screens: a held word becomes a selection, and a button appears beneath it.
    function selectionChanged() {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        if (pointer.current !== "touch" && pointer.current !== "pen") return;
        const selection = window.getSelection();
        const area = areaOf(selection?.anchorNode ?? null);
        const term = selection && !selection.isCollapsed && area && areaOf(selection.focusNode) === area ? cleanSelection(selection.toString()) : undefined;
        if (!term || !selection || !area) return close();
        const rect = selection.getRangeAt(0).getBoundingClientRect();
        setOffer({ term, text: selection.toString(), x: rect.left + rect.width / 2, y: rect.bottom + 12, menu: false, host: area.closest("dialog") ?? undefined });
      }, 250);
    }

    // Mouse: a menu instead of the browser's, with copy kept.
    function contextMenu(event: MouseEvent) {
      const area = areaOf(event.target as Node);
      if (!area || pointer.current === "touch" || pointer.current === "pen") return;
      const selection = window.getSelection();
      const hit = (range: Range) =>
        [...range.getClientRects()].some((b) => event.clientX >= b.left && event.clientX <= b.right && event.clientY >= b.top && event.clientY <= b.bottom);
      let range = selection && !selection.isCollapsed && areaOf(selection.anchorNode) ? selection.getRangeAt(0) : undefined;
      if (range && !cleanSelection(range.toString())) range = undefined;
      // Right-clicking a word that is not selected selects it.
      if (!range || !hit(range)) {
        range = wordAt(event.clientX, event.clientY);
        if (range) {
          selection?.removeAllRanges();
          selection?.addRange(range);
        }
      }
      const term = range && cleanSelection(range.toString());
      if (!range || !term) return;
      event.preventDefault();
      setOffer({ term, text: range.toString(), x: event.clientX, y: event.clientY, menu: true, host: area.closest("dialog") ?? undefined });
    }

    const down = (event: PointerEvent) => {
      pointer.current = event.pointerType;
      if (!box.current?.contains(event.target as Node)) close();
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && close();

    document.addEventListener("selectionchange", selectionChanged);
    document.addEventListener("contextmenu", contextMenu);
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", escape);
    window.addEventListener("scroll", close, { capture: true, passive: true });
    window.addEventListener("resize", close);
    return () => {
      window.clearTimeout(timer.current);
      document.removeEventListener("selectionchange", selectionChanged);
      document.removeEventListener("contextmenu", contextMenu);
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", close, { capture: true });
      window.removeEventListener("resize", close);
    };
  }, [close]);

  // A popover sits in the top layer, so it shows above a dialog.
  useEffect(() => {
    const element = box.current;
    if (!offer || !element) return;
    if (!element.matches(":popover-open")) element.showPopover();
    // Keep the whole thing on screen.
    const { width, height } = element.getBoundingClientRect();
    const left = offer.menu ? offer.x : offer.x - width / 2;
    element.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
    element.style.top = `${Math.max(8, Math.min(offer.y, window.innerHeight - height - 8))}px`;
    // Focus moves into the menu, with no ring until someone tabs to an item.
    if (offer.menu) element.focus({ preventScroll: true });
  }, [offer]);

  function lookUp() {
    if (!offer) return;
    const { term } = offer;
    window.getSelection()?.removeAllRanges();
    close();
    router.push(`/words/new?term=${encodeURIComponent(term)}`);
  }

  async function copy() {
    if (!offer) return;
    await navigator.clipboard?.writeText(offer.text).catch(() => {});
    close();
  }

  if (!offer) return null;

  return createPortal(
    <div
      ref={box}
      popover="manual"
      tabIndex={-1}
      // The page-wide focus ring would outline the whole menu; its items show their own.
      style={{ outline: "none" }}
      role={offer.menu ? "menu" : undefined}
      aria-label="Look up"
      className="fixed inset-auto m-0 max-w-[min(22rem,calc(100vw-1rem))] overflow-visible border-0 bg-transparent p-0 text-ink"
    >
      {offer.menu ? (
        <div className="sheet min-w-44 overflow-hidden py-1 shadow-xl">
          <button role="menuitem" className="block w-full cursor-pointer truncate px-4 py-2.5 text-left font-medium hover:bg-wash focus-visible:-outline-offset-2" onClick={lookUp}>
            Look up “{offer.term}”
          </button>
          <button role="menuitem" className="block w-full cursor-pointer px-4 py-2.5 text-left hover:bg-wash focus-visible:-outline-offset-2" onClick={copy}>
            Copy
          </button>
        </div>
      ) : (
        // Keeping the pointer down on the button keeps the text selected until the tap lands.
        <button className="btn max-w-full py-2.5 text-sm shadow-xl select-none" onPointerDown={(event) => event.preventDefault()} onClick={lookUp}>
          <span className="truncate">Look up “{offer.term}”</span>
        </button>
      )}
    </div>,
    // Inside an open dialog, so the dialog does not make it unclickable.
    offer.host ?? document.body,
  );
}
