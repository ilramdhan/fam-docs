// Dialogs opened from a DropdownMenuItem lose their return target (the item unmounts) → focus lands on <body>.
// Remember the last button/link outside dialogs and menus; dialogs call restoreFocus() from onCloseAutoFocus.
let last: HTMLElement | null = null;
if (typeof document !== "undefined") {
  const track = (e: Event) => { const t = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("button,a[href]"); if (t && !t.closest('[role="dialog"],[role="alertdialog"],[role="menu"]')) last = t; };
  document.addEventListener("focusin", track, true);
  document.addEventListener("click", track, true);
}

export function restoreFocus() {
  setTimeout(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    (last?.isConnected ? last : document.getElementById("main"))?.focus();
  }, 0);
}
