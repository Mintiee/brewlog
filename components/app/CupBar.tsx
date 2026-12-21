"use client";
import { useApp } from "@/lib/store/AppContext";
import { parseTs } from "@/lib/domain";
import { getNav } from "@/lib/nav/useNav";
import { IconButton, Tile } from "@/components/kit";
import { useNow, useWaiting } from "@/components/cup/useCups";
import { hush, useNotice } from "./notice";
import css from "./app.module.css";

const ago = (ms: number) => {
  const m = Math.max(0, Math.floor(ms / 60000));
  return m < 1 ? "just now" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h`;
};

/** The one place the app speaks: problems first, then what just happened. It sits above
 *  any page or sheet, in the cup bar's spot, so a message never moves or changes sides
 *  when something opens or closes. */
export function Messages() {
  const { lastError, clearError, undoState } = useApp();
  const notice = useNotice();
  const bar = () => {
    if (lastError) return (
      <div className={`${css.cupbar} ${css.wrap}`} key="error" role="alert">
        <div className={css.main}><span className={css.text}><b>Something didn&apos;t save</b><small>{lastError.message}</small></span></div>
        {lastError.retry && <button type="button" className={css.act} onClick={lastError.retry}>Retry</button>}
        <IconButton icon="close" label="Dismiss" onClick={clearError} />
      </div>
    );

    if (undoState) return (
      <div className={css.cupbar} key={undoState.message} role="status">
        <div className={css.main}><span className={css.text}><b>{undoState.message}</b></span></div>
        <button type="button" className={css.act} onClick={undoState.undo}>Undo</button>
      </div>
    );

    if (notice) {
      const body = <>{notice.coffee && <Tile coffee={notice.coffee} />}<span className={css.text}><b>{notice.title}</b>{notice.sub && <small>{notice.sub}</small>}</span></>;
      const { onOpen, undo } = notice;
      return (
        <div className={`${css.cupbar} ${css.wrap}`} key={`${notice.title}${notice.sub}`} role="status">
          {onOpen ? <button type="button" className={css.main} onClick={() => { hush(); onOpen(); }}>{body}</button> : <div className={css.main}>{body}</div>}
          {undo && <button type="button" className={css.act} onClick={() => { hush(); undo(); }}>Undo</button>}
        </div>
      );
    }
    return null;
  };
  const showing = bar();
  return showing && <div className={css.over}>{showing}</div>;
}

/** The newest cup waiting for you. Steps aside while a message has its place. */
export function CupBar() {
  const { coffees, config, lastError, undoState, queuedCount } = useApp();
  const notice = useNotice();
  const now = useNow();
  const waiting = useWaiting(now);
  if (lastError || undoState || notice) return null;
  const cup = waiting[0];
  const queued = queuedCount > 0 ? "saved on this phone until you're online" : "";
  if (cup) {
    const coffee = coffees.find((c) => c.id === cup.coffee_id);
    const brewer = config.brewers.find((b) => b.id === cup.brewer_id)?.short;
    const open = () => getNav().open({ kind: "cup", brewId: cup.id });
    const sub = [brewer, ago(now - parseTs(cup.started_at)), waiting.length > 1 && `${waiting.length - 1} more`, queued].filter(Boolean).join(", ");
    return (
      <div className={css.cupbar} key={cup.id}>
        <button type="button" className={css.main} onClick={open}>{coffee && <Tile coffee={coffee} />}<span className={css.text}><b>{coffee?.name ?? "Your cup"}</b><small>{sub}</small></span></button>
        <button type="button" className={css.act} onClick={open}>Rate</button>
      </div>
    );
  }

  if (queued) return (
    <div className={css.cupbar} key="queued" role="status"><div className={css.main}><span className={css.text}><b>You&apos;re offline</b><small>Changes are {queued}</small></span></div></div>
  );
  return null;
}
