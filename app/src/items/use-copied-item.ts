import { useCallback, useRef, useState } from "react";

export function useCopiedItem() {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const request = useRef(0);
  const paste = useCallback((raw: string) => {
    request.current++;
    const item = raw.trim().replaceAll("\r\n", "\n");
    const valid = item.includes("Rarity:");
    setText(valid ? item : "");
    setError(raw && !valid ? "Copy an identified item in English from PoE 2 and paste it here." : "");
  }, []);
  const onPaste = useCallback((event: Pick<ClipboardEvent, "target" | "clipboardData" | "preventDefault">) => {
    const raw = event.clipboardData?.getData("text/plain") ?? "";
    if (event.target instanceof HTMLInputElement && !raw.includes("Rarity:")) return;
    event.preventDefault();
    paste(raw);
  }, [paste]);
  async function read() {
    const id = ++request.current;
    try {
      const raw = await navigator.clipboard.readText();
      if (id !== request.current) return;
      paste(raw);
      if (!raw) setError("The clipboard is empty. Copy an item in PoE 2 first.");
    } catch (err) {
      if (id === request.current) {
        paste("");
        setError("Paste the item with Ctrl+V. " + String(err));
      }
    }
  }
  return { text, error, setError, paste, read, onPaste };
}
