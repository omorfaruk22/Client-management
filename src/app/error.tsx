"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center">
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-500 ring-1 ring-rose-100">
        <AlertTriangle className="h-6 w-6" />
      </span>
      <h1 className="mt-5 text-xl font-semibold text-slate-900">
        Something went wrong
      </h1>
      <p className="mt-1.5 max-w-md text-sm text-slate-500">
        The workspace could not load this view. If the problem persists, check
        that the database connection is configured and reachable.
      </p>
      <button onClick={reset} className="btn-primary mt-6">
        Try again
      </button>
    </div>
  );
}
