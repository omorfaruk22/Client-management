import { PageSkeleton } from "@/components/Skeletons";

/**
 * Route-level loading boundary for the whole authenticated app.
 *
 * Every page under `(app)` is dynamic (cookies + Mongo), so without this file a
 * navigation shows nothing until the server finishes rendering. With it the
 * router swaps to the skeleton immediately, and `<Link>` can prefetch the
 * boundary itself — the perceived page switch no longer waits on the data.
 */
export default function AppLoading() {
  return <PageSkeleton />;
}
