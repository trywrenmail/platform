import { useEffect, useRef, useState } from 'react';

/**
 * Renders a prepared email document in a sandboxed iframe.
 *
 * sandbox: no `allow-scripts` and no `allow-forms`, so nothing in the email can execute or
 * submit. `allow-same-origin` lets us measure the content height (safe only because scripts
 * are disabled) and lets inline cid: images load from Wren with the user's session.
 * `allow-popups(-to-escape-sandbox)` lets links open in a normal new tab.
 */
export function HtmlFrame({ doc, title }: { doc: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(200);

  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    let observer: ResizeObserver | undefined;
    const measure = () => {
      const d = frame.contentDocument;
      if (!d?.body) return;
      const resize = () =>
        setHeight(Math.max(120, Math.ceil(d.body.getBoundingClientRect().height)));
      resize();
      // <html> is as tall as the frame; <body> grows with content (e.g. images loading late)
      observer?.disconnect();
      observer = new ResizeObserver(resize);
      observer.observe(d.body);
    };
    frame.addEventListener('load', measure);
    return () => {
      frame.removeEventListener('load', measure);
      observer?.disconnect();
    };
  }, []);

  return (
    <iframe
      ref={ref}
      title={title}
      srcDoc={doc}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      className="w-full rounded-2xl border border-outline-variant bg-white"
      style={{ height }}
    />
  );
}
