"use client";

import { ErrorPanel, type ErrorPanelProps } from "@/components/error-panel";

export default function ErrorBoundary(props: ErrorPanelProps) {
  return <ErrorPanel {...props} />;
}
