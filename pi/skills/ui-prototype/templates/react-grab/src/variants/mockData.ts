export type ItemStatus = "ready" | "review" | "blocked";

export interface PrototypeTask {
  id: string;
  title: string;
  owner: string;
  status: ItemStatus;
  updatedAt: string;
  summary: string;
}

export const statusLabels: Record<ItemStatus, string> = {
  ready: "可推进",
  review: "待确认",
  blocked: "已阻塞",
};

// Local fixture data only; not connected to any backend service.
export const mockTasks: PrototypeTask[] = [
  {
    id: "TASK-101",
    title: "确认筛选条交互与空态提示",
    owner: "产品",
    status: "review",
    updatedAt: "10 分钟前",
    summary: "验证高频筛选条件在窄屏下的折叠顺序以及无结果时的清空操作。",
  },
  {
    id: "TASK-102",
    title: "收敛列表行高与主次文字对比度",
    owner: "设计",
    status: "ready",
    updatedAt: "35 分钟前",
    summary: "对比紧凑型与留白型密度，确定最终写入 DESIGN.md 的字号与间距。",
  },
  {
    id: "TASK-103",
    title: "补充批量导出失败时的重试反馈",
    owner: "前端",
    status: "blocked",
    updatedAt: "2 小时前",
    summary: "需要明确失败条目是行内展开还是在详情面板集中展示。",
  },
];
