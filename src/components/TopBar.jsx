import { DEAL } from '../review/data.mjs';

export default function TopBar({ status, onReset }) {
  return (
    <header className="topbar">
      <div className="who">
        <span className="bank">Aurora Bank</span><span className="sep">/</span><span>Loan extraction review</span>
      </div>
      <div className="deal">
        <strong>{DEAL.borrower}</strong> <span className="muted">{DEAL.subtitle} · {DEAL.id}</span>
      </div>
      <div className="meta">
        <span>{DEAL.reviewer}, {DEAL.role}</span>
        <span className="sep">·</span>
        <span className="muted">{status}</span>
        <button className="link" onClick={onReset}>Reset demo</button>
      </div>
    </header>
  );
}
