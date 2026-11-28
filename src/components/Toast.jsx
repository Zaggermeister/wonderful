import { useEffect, useState } from 'react';

export default function Toast({ toast }) {
  const [visible, setVisible] = useState(false);

  // `toast` is a new object each time (it carries a timestamp), so the same message twice still shows again.
  useEffect(() => {
    if (!toast) return undefined;
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <div className={`toast${visible ? ' visible' : ''}`} role="status" aria-live="polite">
      {toast?.message}
    </div>
  );
}
