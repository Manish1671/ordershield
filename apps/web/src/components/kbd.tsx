/** A key, as printed on the keyboard. */
export function Kbd({ children }: { children: string }) {
  return (
    <kbd className="inline-grid h-5 min-w-5 place-items-center rounded border border-line-strong bg-surface px-1 font-sans text-[11px] font-medium leading-none text-ink-2">
      {children}
    </kbd>
  );
}
