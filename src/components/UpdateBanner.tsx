import { useEffect, useState } from "react";
import type { Update } from "@tauri-apps/plugin-updater";

const isDesktop = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** How often a running app looks for a new release. */
const CHECK_EVERY_MS = 30 * 60 * 1000;

/**
 * Checks GitHub Releases for a newer signed build on launch, every 30 minutes
 * while the app is open, and when the window regains focus (at most every 5
 * minutes), then offers to install it. Does nothing in the browser preview or offline.
 */
export function UpdateBanner() {
  const [update, setUpdate] = useState<Update | null>(null);
  const [state, setState] = useState<"idle" | "downloading" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!isDesktop()) return;
    let lastCheck = 0;
    const run = () => {
      lastCheck = Date.now();
      import("@tauri-apps/plugin-updater")
        .then(({ check }) => check())
        .then((u) => {
          if (!u) return;
          // A newer version than the one already offered brings the banner back.
          setUpdate((prev) => {
            if (prev?.version !== u.version) setDismissed(false);
            return prev?.version === u.version ? prev : u;
          });
        })
        .catch((e) => console.warn("Update check failed", e));
    };
    run();
    const timer = window.setInterval(run, CHECK_EVERY_MS);
    const onFocus = () => Date.now() - lastCheck > 5 * 60 * 1000 && run();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  if (!update || dismissed) return null;

  async function install() {
    if (!update) return;
    setState("downloading");
    let total = 0;
    let done = 0;
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") total = event.data.contentLength ?? 0;
        if (event.event === "Progress") {
          done += event.data.chunkLength;
          if (total) setProgress(Math.round((done / total) * 100));
        }
      });
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } catch (e) {
      console.error("Update failed", e);
      setState("error");
    }
  }

  return (
    <div className="banner update">
      {state === "error" ? (
        <span>The update could not be installed. You can download it from the GitHub releases page.</span>
      ) : state === "downloading" ? (
        <span>Downloading version {update.version}… {progress ? `${progress}%` : ""}</span>
      ) : (
        <>
          <span>
            Version <strong>{update.version}</strong> is available.
          </span>
          <button className="primary" onClick={install}>Install and restart</button>
          <button className="link" onClick={() => setDismissed(true)}>Later</button>
        </>
      )}
    </div>
  );
}
