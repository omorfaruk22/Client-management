import Link from "next/link";
import { Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center">
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-brand-500 shadow-sm ring-1 ring-slate-200">
        <Compass className="h-6 w-6" />
      </span>
      <h1 className="mt-5 text-2xl font-semibold text-slate-900">
        We couldn&apos;t find that page
      </h1>
      <p className="mt-1.5 max-w-sm text-sm text-slate-500">
        The record may have been deleted, or the link is out of date.
      </p>
      <Link href="/" className="btn-primary mt-6">
        Back to dashboard
      </Link>
    </div>
  );
}
