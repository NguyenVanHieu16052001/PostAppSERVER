"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { activeTemplate, useStore } from "@/lib/store";
import type { Invoice, Template } from "@/lib/types";
import { Receipt } from "./Receipt";

type Job = { invoice: Invoice; template?: Template };

let submit: ((job: Job) => void) | undefined;
/** Opens the browser's print dialog for this invoice (or prints at once under --kiosk-printing). */
export const printInvoice = (invoice: Invoice, template?: Template) => submit?.({ invoice, template });

const MM_PER_PX = 25.4 / 96;

export function PrintHost() {
  const store = useStore();
  const [job, setJob] = useState<Job | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    submit = setJob;
    return () => void (submit = undefined);
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!job || !el) return;
    let cancelled = false;
    void (async () => {
      await Promise.all([...el.querySelectorAll("img")].map((i) => i.decode().catch(() => undefined)));
      if (cancelled) return;
      const box = el.getBoundingClientRect();
      const width = store.settings.paper.width;
      // Page length follows the content. It stays above the width so that no
      // driver treats a short receipt as a landscape page.
      const height = Math.max(Math.ceil(box.height * MM_PER_PX) + 3, width + 1);
      let style = document.getElementById("page-size");
      if (!style) {
        style = document.createElement("style");
        style.id = "page-size";
        document.head.append(style);
      }
      style.textContent = `@page { size: ${width}mm ${height}mm; margin: 0 }`;
      window.print();
    })();
    return () => void (cancelled = true);
    // Only a new job may print; settings arriving from the cloud must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job]);

  if (!job) return null;
  return createPortal(
    <div id="print-root" ref={root}>
      <Receipt invoice={job.invoice} template={job.template ?? activeTemplate(store)} settings={store.settings} />
    </div>,
    document.body,
  );
}
