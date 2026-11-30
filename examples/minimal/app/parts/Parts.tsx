"use client";
import { useState } from "react";
import { ConfirmDialog, Tabs } from "next-app-kit-ui";

export function Parts({ initial }: { initial: string }) {
  const [open, setOpen] = useState(false);
  const [deleted, setDeleted] = useState(0);
  const ask = (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Delete
      </button>
      <p>Deleted {deleted}</p>
      <ConfirmDialog
        open={open}
        title="Delete it?"
        text="It can't be undone."
        confirm="Yes, delete"
        cancel="Cancel"
        onClose={() => setOpen(false)}
        onConfirm={() => {
          setDeleted(deleted + 1);
          setOpen(false);
        }}
      />
    </>
  );
  return (
    <Tabs
      label="Parts"
      initial={initial}
      tabs={[
        { id: "one", label: "One", panel: ask },
        { id: "two", label: "Two", panel: <p>Second</p> },
      ]}
    />
  );
}
