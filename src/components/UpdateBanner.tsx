import { useEffect, useState } from "react";
import type { Update } from "@tauri-apps/plugin-updater";

const isDesktop = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/**
 * Checks GitHub Releases for a newer signed build on launch and offers to
 * install it. Does nothing in the browser preview or when offline.
 */
export function UpdateBanner() {
  const [update, setUpdate] = useState<Update | null>(null);
  const [state, setState] = useState<"idle" | "downloading" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!isDesktop()) return;
    import("@tauri-apps/plugin-updater")
      .then(({ check }) => check())
      .then((u) => u && setUpdate(u))
      .catch((e) => console.warn("Update check failed", e));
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
