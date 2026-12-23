"use client";

import { useTransition } from "react";
import { removeShow } from "../actions";

export function DeleteShow({ id, label }: { id: string; label: string }) {
  const [pending, startTransition] = useTransition();
  const onClick = () => {
    if (!window.confirm(`要刪除 ${label} 這一場嗎？刪掉後無法復原。`)) return;
    startTransition(() => removeShow(id));
  };
  return (
    <button type="button" className="btn danger" onClick={onClick} disabled={pending}>
      {pending ? "刪除中…" : "刪除"}
    </button>
  );
}
