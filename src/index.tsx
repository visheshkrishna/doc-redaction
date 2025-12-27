import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";

// startup states
type StartupState = "booting" | "verifying-word" | "ready" | "error";
type ErrorKind = "startup" | "unsupported"

function Boot() {
  const [state, setState] = useState<StartupState>("booting");
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<ErrorKind>("startup");
  //soft re-entry
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let timeoutId: number | undefined;
    let cancelled = false;
    
    const fail = (kind: ErrorKind, message: string) => {
        if (cancelled) return;
        window.clearTimeout(timeoutId);
        setErrorKind(kind);
        setError(message);
        setState("error");
    }

    const startTimeout = () => {
        // check for total startup ( office, validation, word check)
        timeoutId = window.setTimeout(() => {
            fail("startup", "Startup timed out");
        }, 10000);
    }

    const run = async () => {
        try {
            setState("booting");
            setError(null);
            startTimeout();

            // wait for office platform
            await Office.onReady();
            if ( cancelled ) return;

            // validate host and requirements
            const host = Office.context?.host;
            const isWord = host === Office.HostType.Word;
            const hasWordApi = Office.context?.requirements?.isSetSupported?.("WordApi", "1.5");

            if (!isWord || !hasWordApi) {
                const hostName = typeof host === "string" ? host : "Unknown host";
                fail(
                  "unsupported",
                  `Unsupported environment. This add-in requires Microsoft Word with WordApi 1.5+. Detected: ${hostName}.`
                );
                return;
              }
              
            //verify word qpi
            setState("verifying-word");

            await Word.run(async (context) => {
                context.document.body.load("text");
                await context.sync();
              });

            if (cancelled) return;

            window.clearTimeout(timeoutId);
            setState("ready");
        } catch (e: any) {
            fail("startup", e?.message ?? String(e));
        }
        }

    run();
    return () => {
        cancelled = true;
        window.clearTimeout(timeoutId);
    };
  }, [attempt]);


  // ----- UI per state -----

  if (state === "booting") {
    return <div>Initializing add-in…</div>;
  }

  if (state === "verifying-word") {
    return <div>Checking Word availability…</div>;
  }

  if (state === "error") {
    return (
      <div>
        <p><strong>Failed to start add-in</strong></p>
        <p>{error}</p>
        <button onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  }

  // ready
  return <App />;
}

// ---- Mount root immediately (no blank screen) ----

const el = document.getElementById("root");
if (!el) {
  throw new Error("Root element not found");
}

createRoot(el).render(<Boot />);
