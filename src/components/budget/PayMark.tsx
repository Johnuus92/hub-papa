/** Segno colorato con l'iniziale del servizio. */
export default function PayMark({ title, color, size = 32 }: { title: string; color: string; size?: number }) {
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-[28%] font-bold text-white" style={{ width: size, height: size, background: color, fontSize: size * 0.48, lineHeight: 1 }}>
      {title.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
