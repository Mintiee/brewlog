import { Icon } from "@/components/kit/Icon";
import css from "./Splash.module.css";

/**
 * First-load splash — the brew mark and wordmark on the app's background.
 * Plain (no hooks/client APIs) so it renders identically from the server
 * `app/loading.tsx` and the client `Shell` not-ready state — no flash on handoff.
 */
export function Splash() {
  return (
    <div className={css.splash}>
      <div className={css.mark}>
        <Icon name="brew" size={48} stroke={1.4} />
        <span>brewlog</span>
      </div>
    </div>
  );
}
