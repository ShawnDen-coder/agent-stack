import { useState } from "react";
import { type ItemStatus, mockTasks, statusLabels } from "./mockData";

const filterOptions: Array<{ value: "all" | ItemStatus; label: string }> = [
  { value: "all", label: "全部" },
  { value: "review", label: "待确认" },
  { value: "ready", label: "可推进" },
  { value: "blocked", label: "已阻塞" },
];

export function VariantB() {
  const [filter, setFilter] = useState<"all" | ItemStatus>("all");
  const [selectedId, setSelectedId] = useState(mockTasks[0]?.id ?? "");

  const visibleTasks =
    filter === "all"
      ? mockTasks
      : mockTasks.filter((task) => task.status === filter);
  const selectedTask =
    visibleTasks.find((task) => task.id === selectedId) ?? visibleTasks[0];

  return (
    <div className="min-h-screen bg-slate-100/80 px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
              方向 B · 清爽留白风（本地模拟数据）
            </span>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight">
              需求评审队列
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {filterOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                  filter === option.value
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </header>

        <main className="grid grid-cols-1 gap-6 md:grid-cols-[1.15fr_1fr]">
          <section className="space-y-3">
            {visibleTasks.map((task) => {
              const isSelected = task.id === selectedTask?.id;
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => setSelectedId(task.id)}
                  className={`block w-full rounded-2xl bg-white p-5 text-left transition ${
                    isSelected
                      ? "ring-2 ring-indigo-500 shadow-md"
                      : "shadow-xs hover:shadow-sm"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-slate-400">
                      {task.id} · {task.owner}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {statusLabels[task.status]}
                    </span>
                  </div>
                  <p className="mt-2 text-base font-semibold text-slate-900">
                    {task.title}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    更新于 {task.updatedAt}
                  </p>
                </button>
              );
            })}
          </section>

          <aside className="rounded-2xl bg-white p-6 shadow-xs">
            {selectedTask ? (
              <>
                <p className="text-xs font-medium text-indigo-600">
                  {selectedTask.id} · {statusLabels[selectedTask.status]}
                </p>
                <h2 className="mt-2 text-lg font-semibold text-slate-900">
                  {selectedTask.title}
                </h2>
                <p className="mt-3 text-sm leading-7 text-slate-600">
                  {selectedTask.summary}
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-500">当前筛选下没有条目。</p>
            )}
          </aside>
        </main>
      </div>
    </div>
  );
}
