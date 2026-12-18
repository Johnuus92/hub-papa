import { STATUS_LABEL, type Status } from "@/lib/presence";

const GREEN = "#6bb700";
const RED = "#d13438";
const YELLOW = "#ffaa44";
const GREY = "#8a8886";

/**
 * Pallino di stato in stile Teams: verde con spunta (disponibile), giallo con orologio (assente e torno subito, come in Teams),
 * rosso pieno (occupato), rosso con trattino (non disturbare), cerchio grigio con la X (offline).
 * `ring` = colore del bordo che lo stacca dalla foto (lo sfondo su cui sta).
 */
export default function StatusDot({ status, size = 12, ring = "var(--surface)", className = "" }: { status: Status; size?: number; ring?: string; className?: string }) {
  const label = STATUS_LABEL[status];
  const w = 1.6; // tratto dei simboli, su un disegno 16×16
  let body: React.ReactNode;
  switch (status) {
    case "available":
      body = (
        <>
          <circle cx="8" cy="8" r="8" fill={GREEN} />
          <path d="M4.6 8.3 7 10.6l4.4-4.9" fill="none" stroke="#fff" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
      break;
    case "away":
    case "brb":
      body = (
        <>
          <circle cx="8" cy="8" r="8" fill={YELLOW} />
          <path d="M8 4.2V8.4l2.6 1.6" fill="none" stroke="#fff" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
      break;
    case "busy":
      body = <circle cx="8" cy="8" r="8" fill={RED} />;
      break;
    case "dnd":
      body = (
        <>
          <circle cx="8" cy="8" r="8" fill={RED} />
          <path d="M4.6 8h6.8" stroke="#fff" strokeWidth={w + 0.2} strokeLinecap="round" />
        </>
      );
      break;
    default:
      body = (
        <>
          <circle cx="8" cy="8" r="6.9" fill={ring} stroke={GREY} strokeWidth="2.2" />
          <path d="M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4" stroke={GREY} strokeWidth={w} strokeLinecap="round" />
        </>
      );
  }
  const pad = Math.max(1.5, size * 0.16);
  return (
    <span role="img" aria-label={label} title={label} className={`inline-flex shrink-0 rounded-full ${className}`} style={{ background: ring, padding: pad, width: size + pad * 2, height: size + pad * 2 }}>
      <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden>
        {body}
      </svg>
    </span>
  );
}
