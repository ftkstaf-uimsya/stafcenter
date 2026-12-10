"use client";

import React from "react";
import { ErrorStateView, LoadingStateView } from "@/components/ui/data-states";
import type { PersuratanData } from "@/types/persuratan";

interface PersuratanGateProps {
  data: PersuratanData | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  children: (data: PersuratanData) => React.ReactNode;
}

export function PersuratanGate({ data, loading, error, onRetry, children }: PersuratanGateProps) {
  if (loading && !data) {
    return <LoadingStateView message="Memuat data persuratan..." />;
  }
  if (error && !data) {
    return (
      <ErrorStateView title="Data persuratan gagal dimuat" description={error} onRetry={onRetry} />
    );
  }
  if (!data) return null;
  return <>{children(data)}</>;
}
