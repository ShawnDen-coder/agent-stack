import { useState } from "react";
import { type ItemStatus, mockTasks, statusLabels } from "./mockData";

const filterOptions: Array<{ value: "all" | ItemStatus; label: string }> = [
  { value: "all", label: "全部" },
  { value: "review", label: "待确认" },
  { value: "ready", label: "可推进" },
  { value: "blocked", label: "已阻塞" },
];

export function VariantC() {
  const [filter, setFilter] = useState<"all" | ItemStatus>("all");
  const [selectedId, setSelectedId] = useState(mockTasks[0]?.id ?? "");

  const visibleTasks =
    filter === "all"
      ? mockTasks
      : mockTasks.filter((task) => task.status === filter);
  const selectedTask =
    visibleTasks.find((task) => task.id === selectedId) ?? visibleTasks[0];

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <header className="border-b border-neutral-800 px-6 py-4">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-neutral-400">
              方向 C · 深色专注风（本地模拟数据）
            </p>
            <h1 className="mt-0.5 text-lg font-semibold tracking-tight">
              需求评审队列
            </h1>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-neutral-800 bg-neutral-900 p-1">
            {filterOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  filter === option.value
                    ? "bg-neutral-100 text-neutral-950"
                    : "text-neutral-400 hover:text-neutral-100"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-4 px-6 py-6 md:grid-cols-[1.2fr_1fr]">
        <section className="space-y-2">
          {visibleTasks.map((task) => {
            const isSelected = task.id === selectedTask?.id;
            return (
              <button
                key={task.id}
                type="button"
                onClick={() => setSelectedId(task.id)}
                className={`flex w-full items-start justify-between gap-3 rounded-xl border px-4 py-3.5 text-left transition ${
                  isSelected
                    ? "border-neutral-500 bg-neutral-900"
                    : "border-neutral-800/80 bg-neutral-900/40 hover:border-neutral-700"
                }`}
              >
                <div>
                  <p className="font-mono text-xs text-neutral-400">
                    {task.id} · {task.owner}
                  </p>
                  <p className="mt-1 text-sm font-medium text-neutral-100">
                    {task.title}
                  </p>
                </div>
                <span className="shrink-0 rounded-md border border-neutral-700 px-2 py-0.5 text-xs text-neutral-300">
                  {statusLabels[task.status]}
                </span>
              </button>
            );
          })}
        </section>

        <aside className="rounded-xl border border-neutral-800 bg-neutral-900/70 p-5">
          {selectedTask ? (
            <>
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span className="font-mono">{selectedTask.id}</span>
                <span>更新于 {selectedTask.updatedAt}</span>
              </div>
              <h2 className="mt-2 text-base font-semibold text-neutral-100">
                {selectedTask.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-neutral-300">
                {selectedTask.summary}
              </p>
            </>
          ) : (
            <p className="text-sm text-neutral-400">当前筛选下没有条目。</p>
          )}
        </aside>
      </main>
    </div>
  );
}
