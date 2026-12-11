import type { ComponentType } from "react";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";

export interface PrototypeVariant {
  id: string;
  label: string;
  description: string;
  Component: ComponentType;
}

export const variants: PrototypeVariant[] = [
  {
    id: "a",
    label: "A · 紧凑工具",
    description: "1px 细边框与高密度排版",
    Component: VariantA,
  },
  {
    id: "b",
    label: "B · 清爽留白",
    description: "柔和卡片与明显主色层级",
    Component: VariantB,
  },
  {
    id: "c",
    label: "C · 深色专注",
    description: "暗色表面与克制对比度",
    Component: VariantC,
  },
];
