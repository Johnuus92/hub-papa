"use client";

import { ChevronRight, Search, X, type LucideIcon } from "lucide-react";
import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/* ——— Liste raggruppate ——— */

export function Section({ header, footer, children, big, className, inset = true }: { header?: ReactNode; footer?: ReactNode; children: ReactNode; big?: boolean; className?: string; inset?: boolean }) {
  const has = Children.toArray(children).length > 0;
  if (!has && !header) return null;
  return (
    <section className={`mb-8 ${className ?? ""}`}>
      {header && <div className={big ? "list-header list-header-big" : "list-header"}>{header}</div>}
      {has && <div className={inset ? "list" : ""}>{children}</div>}
      {footer && <div className="list-footer">{footer}</div>}
    </section>
  );
}

type RowProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  value?: ReactNode;
  icon?: LucideIcon;
  iconBg?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  destructive?: boolean;
  tint?: boolean;
  disabled?: boolean;
  multiline?: boolean;
  className?: string;
  sepInset?: string;
};

/** Riga di una lista iOS: icona, titolo, sottotitolo, valore a destra, freccia. */
export function Row({ title, subtitle, value, icon: Icon, iconBg, leading, trailing, chevron, onPress, onLongPress, destructive, tint, disabled, multiline, className, sepInset }: RowProps) {
  const lp = useLongPress(onLongPress);
  const content = (
    <>
      {Icon ? (
        <span className="row-icon" style={{ background: iconBg ?? "var(--ios-gray)" }}>
          <Icon size={18} strokeWidth={2.2} />
        </span>
      ) : (
        leading
      )}
      <span className="min-w-0 flex-1">
        <span className={`block ${multiline ? "" : "truncate"} ${destructive ? "text-ios-red" : tint ? "text-tint" : ""}`}>{title}</span>
        {subtitle && <span className={`mt-0.5 block t-sub text-ios-label2 ${multiline ? "" : "truncate"}`}>{subtitle}</span>}
      </span>
      {value !== undefined && value !== null && <span className="max-w-[45%] shrink-0 truncate text-right text-ios-label2">{value}</span>}
      {trailing}
      {chevron && <ChevronRight size={20} className="-mr-1 shrink-0 text-ios-label3" strokeWidth={2.4} />}
    </>
  );
  const style = { ["--sep-inset" as string]: sepInset ?? (Icon || leading ? "3.75rem" : "1rem") };
  if (onPress || onLongPress)
    return (
      <button type="button" disabled={disabled} onClick={lp.wrap(onPress)} {...lp.handlers} className={`row row-tap ${disabled ? "opacity-40" : ""} ${className ?? ""}`} style={style}>
        {content}
      </button>
    );
  return (
    <div className={`row ${className ?? ""}`} style={style}>
      {content}
    </div>
  );
}

/** Tocco prolungato (menu contestuale). */
export function useLongPress(cb?: () => void, ms = 480) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    wrap: (fn?: () => void) => () => {
      if (fired.current) {
        fired.current = false;
        return;
      }
      fn?.();
    },
    handlers: cb
      ? {
          onTouchStart: (e: React.TouchEvent) => {
            fired.current = false;
            start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            clear();
            timer.current = setTimeout(() => {
              fired.current = true;
              navigator.vibrate?.(10);
              cb();
            }, ms);
          },
          onTouchMove: (e: React.TouchEvent) => {
            const s = start.current;
            if (s && Math.hypot(e.touches[0].clientX - s.x, e.touches[0].clientY - s.y) > 8) clear();
          },
          onTouchEnd: clear,
          onContextMenu: (e: React.MouseEvent) => {
            e.preventDefault();
            fired.current = true;
            cb();
            setTimeout(() => (fired.current = false), 400);
          },
        }
      : {},
  };
}

/* ——— Controlli ——— */

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="ios-switch" onClick={(e) => (e.stopPropagation(), onChange(!checked))} />;
}

export function ToggleRow({ title, subtitle, checked, onChange, icon, iconBg }: { title: ReactNode; subtitle?: ReactNode; checked: boolean; onChange: (v: boolean) => void; icon?: LucideIcon; iconBg?: string }) {
  return <Row title={title} subtitle={subtitle} icon={icon} iconBg={iconBg} multiline trailing={<Switch checked={checked} onChange={onChange} label={typeof title === "string" ? title : undefined} />} />;
}

/** Controllo a segmenti (UISegmentedControl). */
export function Segmented<T extends string>({ value, options, onChange, className }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);
  const idx = options.findIndex((o) => o.value === value);
  useLayoutEffect(() => {
    const b = box.current?.querySelectorAll("button")[idx] as HTMLElement | undefined;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- misura del pulsante scelto
    if (b) setThumb({ left: b.offsetLeft, width: b.offsetWidth });
  }, [idx, options.length]);
  return (
    <div ref={box} className={`segmented ${className ?? ""}`} role="tablist">
      {thumb && idx >= 0 && <span className="segmented-thumb" style={{ left: thumb.left, width: thumb.width }} />}
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={o.value === value} onClick={() => onChange(o.value)} className={o.value === value ? "font-semibold" : ""}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Campo di ricerca iOS con «Annulla». */
export function SearchField({ value, onChange, placeholder = "Cerca", onSubmit, autoFocus }: { value: string; onChange: (v: string) => void; placeholder?: string; onSubmit?: () => void; autoFocus?: boolean }) {
  const [focus, setFocus] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.();
        input.current?.blur();
      }}
    >
      <label className="search-field flex-1">
        <Search size={17} className="shrink-0" />
        <input
          ref={input}
          type="search"
          enterKeyHint="search"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          placeholder={placeholder}
          className="ios-field min-w-0 flex-1 text-ios-label [&::-webkit-search-cancel-button]:hidden"
        />
        {value && (
          <button type="button" onClick={() => onChange("")} className="flex h-5 w-5 items-center justify-center rounded-full bg-ios-label3 text-ios-cell" aria-label="Cancella">
            <X size={13} strokeWidth={3} />
          </button>
        )}
      </label>
      {(focus || value) && (
        <button
          type="button"
          className="btn-plain anim-fade"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onChange("");
            input.current?.blur();
          }}
        >
          Annulla
        </button>
      )}
    </form>
  );
}

/** Campo di testo in una riga di lista, con etichetta a sinistra. */
export function FieldRow({ label, value, onChange, placeholder, type = "text", inputMode, multiline, autoFocus, onBlur }: { label?: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]; multiline?: boolean; autoFocus?: boolean; onBlur?: () => void }) {
  return (
    <label className="row items-start">
      {label && <span className="w-28 shrink-0 pt-[1px]">{label}</span>}
      {multiline ? (
        <AutoTextarea value={value} onChange={onChange} placeholder={placeholder} autoFocus={autoFocus} onBlur={onBlur} />
      ) : (
        <input type={type} inputMode={inputMode} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} onBlur={onBlur} className={`ios-field min-w-0 flex-1 ${label ? "text-right" : ""}`} />
      )}
    </label>
  );
}

export function AutoTextarea({ value, onChange, placeholder, autoFocus, onBlur, className, minRows = 3 }: { value: string; onChange: (v: string) => void; placeholder?: string; autoFocus?: boolean; onBlur?: () => void; className?: string; minRows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  }, [value]);
  return <textarea ref={ref} rows={minRows} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} onBlur={onBlur} className={`ios-field min-w-0 flex-1 resize-none ${className ?? ""}`} />;
}

/** Riga con scelta da elenco (menu nativo iOS a rotella). */
export function SelectRow<T extends string>({ label, value, options, onChange, icon, iconBg }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; icon?: LucideIcon; iconBg?: string }) {
  const cur = options.find((o) => o.value === value);
  return (
    <label className="row row-tap relative" style={{ ["--sep-inset" as string]: icon ? "3.75rem" : "1rem" }}>
      {icon && (
        <span className="row-icon" style={{ background: iconBg ?? "var(--ios-gray)" }}>
          {(() => {
            const I = icon;
            return <I size={18} strokeWidth={2.2} />;
          })()}
        </span>
      )}
      <span className="flex-1">{label}</span>
      <span className="text-ios-label2">{cur?.label ?? "—"}</span>
      <ChevronRight size={18} className="-mr-1 rotate-90 text-ios-label3" />
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className="absolute inset-0 opacity-0" aria-label={label}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Riga con data/ora nativa (rotella iOS). */
export function DateRow({ label, value, onChange, type = "date", icon, iconBg, clearable }: { label: string; value: string; onChange: (v: string) => void; type?: "date" | "time" | "datetime-local" | "month"; icon?: LucideIcon; iconBg?: string; clearable?: boolean }) {
  const shown = value ? formatPicker(value, type) : "Nessuna";
  return (
    <div className="row" style={{ ["--sep-inset" as string]: icon ? "3.75rem" : "1rem" }}>
      {icon && (
        <span className="row-icon" style={{ background: iconBg ?? "var(--ios-gray)" }}>
          {(() => {
            const I = icon;
            return <I size={18} strokeWidth={2.2} />;
          })()}
        </span>
      )}
      <span className="flex-1">{label}</span>
      {clearable && value && (
        <button type="button" onClick={() => onChange("")} className="text-ios-label3" aria-label="Togli">
          <X size={18} />
        </button>
      )}
      <label className="relative rounded-md bg-ios-fill px-2.5 py-1 text-[0.94rem]">
        {shown}
        <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 opacity-0" aria-label={label} />
      </label>
    </div>
  );
}

function formatPicker(v: string, type: string) {
  try {
    if (type === "time") return v;
    if (type === "month") return new Date(v + "-01T12:00").toLocaleDateString("it-IT", { month: "long", year: "numeric" });
    const d = new Date(type === "date" ? v + "T12:00" : v);
    const date = d.toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });
    return type === "datetime-local" ? `${date}, ${d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}` : date;
  } catch {
    return v;
  }
}

/** Contatore +/− (UIStepper). */
export function Stepper({ value, onChange, min = 0, max = 999, step = 1 }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  return (
    <div className="flex h-8 overflow-hidden rounded-lg bg-ios-fill">
      <button type="button" className="w-11 text-xl disabled:opacity-30" disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))} aria-label="Meno">
        −
      </button>
      <span className="my-1.5 w-px bg-ios-sep" />
      <button type="button" className="w-11 text-xl disabled:opacity-30" disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))} aria-label="Più">
        +
      </button>
    </div>
  );
}

/* ——— Varie ——— */

export function Empty({ icon: Icon, title, text, action }: { icon?: LucideIcon; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-10 py-14 text-center">
      {Icon && <Icon size={52} strokeWidth={1.4} className="mb-3 text-ios-label3" />}
      <div className="t-title3">{title}</div>
      {text && <div className="mt-1.5 t-callout text-ios-label2">{text}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Badge({ n }: { n: number }) {
  if (!n) return null;
  return <span className="min-w-5 rounded-full bg-ios-red px-1.5 text-center t-foot font-semibold leading-5 text-white">{n > 99 ? "99+" : n}</span>;
}

export function Loading({ text = "Caricamento…" }: { text?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 t-sub text-ios-label2">
      <span className="ios-spinner">
        {Array.from({ length: 8 }, (_, i) => (
          <i key={i} style={{ transform: `rotate(${i * 45}deg)`, opacity: 1 - i * 0.11 }} />
        ))}
      </span>
      {text}
    </div>
  );
}

/** Pulsante tondo della barra (icona). */
export function BarButton({ icon: Icon, label, onPress, badge }: { icon: LucideIcon; label: string; onPress: () => void; badge?: number }) {
  return (
    <button type="button" onClick={onPress} aria-label={label} className="tap relative flex h-11 min-w-8 items-center justify-center text-tint">
      <Icon size={24} strokeWidth={2} />
      {!!badge && <span className="absolute right-[-6px] top-1.5 h-2.5 w-2.5 rounded-full bg-ios-red" />}
    </button>
  );
}

/** Carosello orizzontale a calamita. */
export function Carousel({ children, gap = 12 }: { children: ReactNode; gap?: number }) {
  return (
    <div className="snap-x px-4" style={{ gap }}>
      {children}
      <span className="w-1 shrink-0" />
    </div>
  );
}

export function useIsVisible() {
  const [v, setV] = useState(() => (typeof document === "undefined" ? true : document.visibilityState === "visible"));
  useEffect(() => {
    const on = () => setV(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return v;
}

export function only<T>(c: ReactNode): c is React.ReactElement<T> {
  return isValidElement(c);
}

/** Piccola rotellina di attesa in linea. */
export function Spinnerless() {
  return (
    <span className="ios-spinner">
      {Array.from({ length: 8 }, (_, i) => (
        <i key={i} style={{ transform: `rotate(${i * 45}deg)`, opacity: 1 - i * 0.11 }} />
      ))}
    </span>
  );
}
