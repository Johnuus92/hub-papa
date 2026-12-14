"use client";

import { memo, useEffect, useRef } from "react";
import { fixWidgetConfig } from "@/lib/tvSymbols";

/**
 * Inserisce un widget TradingView (incorporamento gratuito via script).
 * `name` è il nome del widget, es. "advanced-chart" o "ticker-tape".
 */
function TradingViewWidget({ name, config, className }: { name: string; config: Record<string, unknown>; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const json = JSON.stringify(fixWidgetConfig(config));

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    host.innerHTML = '<div class="tradingview-widget-container__widget" style="height:100%;width:100%"></div>';
    const script = document.createElement("script");
    script.src = `https://s3.tradingview.com/external-embedding/embed-widget-${name}.js`;
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = json;
    host.appendChild(script);
    return () => {
      host.innerHTML = "";
    };
  }, [name, json]);

  return <div ref={ref} className={`tradingview-widget-container ${className ?? ""}`} />;
}

export default memo(TradingViewWidget);
