import { useState } from "react";
import { type ItemStatus, mockTasks, statusLabels } from "./mockData";

const filterOptions: Array<{ value: "all" | ItemStatus; label: string }> = [
  { value: "all", label: "全部" },
  { value: "review", label: "待确认" },
  { value: "ready", label: "可推进" },
  { value: "blocked", label: "已阻塞" },
];

export function VariantA() {
  const [filter, setFilter] = useState<"all" | ItemStatus>("all");
  const [selectedId, setSelectedId] = useState(mockTasks[0]?.id ?? "");

  const visibleTasks =
    filter === "all"
      ? mockTasks
      : mockTasks.filter((task) => task.status === filter);
  const selectedTask =
    visibleTasks.find((task) => task.id === selectedId) ?? visibleTasks[0];

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white px-6 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div>
            <p className="text-xs font-medium text-zinc-500">
              方向 A · 紧凑工具风（本地模拟数据）
            </p>
            <h1 className="text-base font-semibold tracking-tight">
              需求评审队列
            </h1>
          </div>
          <div className="flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-100 p-0.5">
            {filterOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition ${
                  filter === option.value
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-4 px-6 py-5 md:grid-cols-[1.2fr_1fr]">
        <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
          <ul className="divide-y divide-zinc-200">
            {visibleTasks.map((task) => {
              const isSelected = task.id === selectedTask?.id;
              return (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(task.id)}
                    className={`flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition ${
                      isSelected ? "bg-zinc-100/80" : "hover:bg-zinc-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-zinc-500">
                        <span className="font-mono">{task.id}</span>
                        <span>·</span>
                        <span>{task.owner}</span>
                      </div>
                      <p className="mt-0.5 truncate text-sm font-medium text-zinc-900">
                        {task.title}
                      </p>
                    </div>
                    <span className="shrink-0 rounded border border-zinc-200 bg-white px-2 py-0.5 text-xs text-zinc-700">
                      {statusLabels[task.status]}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="rounded-lg border border-zinc-200 bg-white p-4">
          {selectedTask ? (
            <>
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span className="font-mono">{selectedTask.id}</span>
                <span>更新于 {selectedTask.updatedAt}</span>
              </div>
              <h2 className="mt-2 text-sm font-semibold text-zinc-900">
                {selectedTask.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                {selectedTask.summary}
              </p>
            </>
          ) : (
            <p className="text-sm text-zinc-500">当前筛选下没有条目。</p>
          )}
        </aside>
      </main>
    </div>
  );
}
