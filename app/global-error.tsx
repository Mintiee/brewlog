"use client";

/** Replaces the root layout, so tokens.css isn't loaded: these are its values. */
export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <html lang="en" style={{ colorScheme: "dark" }}>
      <body style={{ margin: 0, minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", background: "#111010", color: "#f4eee4", fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
        <div style={{ padding: 32, maxWidth: 320 }}>
          <h1 style={{ fontSize: 21, fontWeight: 600, margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ fontSize: 15, color: "#aaa298", margin: "0 0 24px", overflowWrap: "anywhere" }}>
            brewlog couldn’t show this screen{error.digest ? ` (${error.digest})` : ""}.
          </p>
          <button
            type="button"
            onClick={() => unstable_retry()}
            style={{ width: "100%", minHeight: 50, border: 0, borderRadius: 14, background: "#f4eee4", color: "#17100c", fontFamily: "inherit", fontSize: 17, fontWeight: 600, cursor: "pointer" }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
