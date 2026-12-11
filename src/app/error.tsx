"use client";

export default function ErrorBoundary({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="mx-auto flex min-h-[50dvh] max-w-lg flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-xl font-bold">Something went wrong / कुछ गलत हो गया</h1>
      <p className="text-sm text-muted-foreground">Please try again. / कृपया फिर से प्रयास करें।</p>
      <button type="button" onClick={reset} className="min-h-11 rounded-lg bg-brand px-4 font-semibold text-brand-foreground">
        Try again / फिर से प्रयास करें
      </button>
    </main>
  );
}
