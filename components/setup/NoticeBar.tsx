"use client";
import { Button } from "@/components/kit";
import { hush, useNotice } from "@/components/app/notice";
import css from "./setup.module.css";

/** The cup bar sits under this page, so a message with an Undo is shown here too. */
export function NoticeBar() {
  const n = useNotice();
  if (!n?.undo) return null;
  return (
    <div className={css.notice} role="status">
      <span><b>{n.title}</b>{n.sub && <small>{n.sub}</small>}</span>
      <Button look="plain" onClick={() => { n.undo?.(); hush(); }}>Undo</Button>
    </div>
  );
}
