import { Spinner } from "@/components/ui/spinner";

// Instant feedback on navigation while the server renders (otherwise the old page just freezes).
export default function Loading() {
  return <div className="flex min-h-[50dvh] items-center justify-center"><Spinner className="size-6 text-muted-foreground" /></div>;
}
