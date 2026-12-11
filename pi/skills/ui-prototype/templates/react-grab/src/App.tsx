import { useEffect, useState } from "react";
import { variants } from "./variants";

function readInitialVariantId(): string {
  const fromQuery = new URLSearchParams(window.location.search).get("variant");
  if (fromQuery && variants.some((variant) => variant.id === fromQuery)) {
    return fromQuery;
  }
  return variants[0]?.id ?? "a";
}

export function App() {
  const [activeId, setActiveId] = useState(readInitialVariantId);
  const [isBarOpen, setIsBarOpen] = useState(true);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("variant", activeId);
    window.history.replaceState(null, "", url);
  }, [activeId]);

  const currentVariant =
    variants.find((variant) => variant.id === activeId) ?? variants[0];

  if (!currentVariant) {
    return null;
  }

  const ActiveView = currentVariant.Component;

  return (
    <div className="relative min-h-screen">
      <div className="fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-full border border-zinc-300/80 bg-white/95 px-2.5 py-1.5 text-xs text-zinc-700 shadow-lg backdrop-blur">
        {isBarOpen ? (
          <>
            <div className="flex items-center gap-1">
              {variants.map((variant) => (
                <button
                  key={variant.id}
                  type="button"
                  title={variant.description}
                  onClick={() => setActiveId(variant.id)}
                  className={`rounded-full px-2.5 py-1 font-medium transition ${
                    variant.id === currentVariant.id
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:bg-zinc-100"
                  }`}
                >
                  {variant.label}
                </button>
              ))}
            </div>
            <span className="hidden border-l border-zinc-200 pl-2 text-[11px] text-zinc-500 sm:inline">
              悬停按 ⌘C / Ctrl+C 抓取元素
            </span>
            <button
              type="button"
              onClick={() => setIsBarOpen(false)}
              className="rounded-full px-1.5 py-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              aria-label="收起原型切换栏"
            >
              ×
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setIsBarOpen(true)}
            className="px-1.5 py-0.5 font-medium text-zinc-700 hover:text-zinc-950"
          >
            切换变体 ({currentVariant.id.toUpperCase()})
          </button>
        )}
      </div>

      <ActiveView />
    </div>
  );
}
