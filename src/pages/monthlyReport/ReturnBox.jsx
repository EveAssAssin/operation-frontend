// 總經理退回的月報（2026-12-30 Louis）：逐項看異常項目和備註 → 改好按「已確認」（可寫回覆）→ 全部確認完，主管按完成送回總經理再審
//   後端 services/monthClose.js：returns 最後一筆沒有 resent_at＝處理中；還有沒確認的項目、或不是主管，後端都會擋
import { useState } from 'react';
import { ledgerApi } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';

export const openReturn = (report) => { const l = (report && report.returns) || []; const x = l[l.length - 1]; return x && !x.resent_at ? x : null; };
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('zh-TW');
const errMsg = (e) => (e && e.response && e.response.data && e.response.data.message) || (e && e.message) || '失敗';
const LEADS = ['operation_lead', 'dept_head', 'super_admin'];

function Item({ x, now, busy, locked, onSave, onOpen }) {
  const [reply, setReply] = useState(x.reply || '');
  return (
    <div style={{ borderTop: '1px solid #fbd38d', padding: '10px 0', display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
        <button style={S.name} onClick={() => onOpen(x.code)}>{x.done ? '✅ ' : '⚠ '}{x.name} ›</button>
        <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{x.note || '（總經理沒有寫備註）'}</div>
        <div style={S.sub}>退回時 {fmt(x.amount)}{now != null && now !== x.amount ? <b style={{ color: '#2b6cb0' }}>　現在 {fmt(now)}</b> : '，金額沒有變'}{x.done && `　${x.done_by || ''} 已確認`}</div>
      </div>
      <div style={{ flex: '1 1 260px', display: 'flex', gap: 8 }}>
        <input aria-label={`${x.name} 回覆`} style={S.input} value={reply} maxLength={300} disabled={x.done || locked} placeholder="回覆總經理（可不填）" onChange={(e) => setReply(e.target.value)} />
        <button style={x.done ? S.btn : S.ok} disabled={busy || locked} onClick={() => onSave(x.code, !x.done, reply)}>{x.done ? '取消確認' : '已確認'}</button>
      </div>
    </div>
  );
}

export default function ReturnBox({ ym, store, rep, onDone, onOpen }) {
  const { user } = useAuth(); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const o = openReturn(rep.report); if (!o) return null;
  const left = o.items.filter((x) => !x.done).length; const lead = !!user && LEADS.includes(user.role); const locked = rep.status !== 'draft';
  const now = {}; for (const g of [...(rep.left || []), ...(rep.right || [])]) for (const r of g.rows) now[r.code] = Math.round(r.amount || 0);
  for (const [k, v] of Object.entries(rep.revenue || {})) if (v && v.amount != null) now[k] = Math.round(v.amount);
  const run = async (fn) => { setBusy(true); setMsg(''); try { await fn(); } catch (e) { setMsg(errMsg(e)); } await onDone(); setBusy(false); };
  const step = async (action) => { const r = await ledgerApi.status({ ym, stores: [store], action }); const x = ((r.data || {}).results || [])[0] || {}; if (!x.ok) throw new Error(x.skip || x.error || '沒有完成'); };
  const finish = () => run(async () => { if (rep.status === 'draft') await step('submit'); await step('request'); });
  return (
    <div style={S.box} data-yaya="mr-return">
      <b style={{ fontSize: 16 }}>↩ 總經理退回，請重新確認</b>
      <div style={S.sub}>{o.by} {new Date(o.at).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}{o.items.length > 0 && `　已確認 ${o.items.length - left}／${o.items.length} 項`}</div>
      {o.note && <div style={{ margin: '8px 0', whiteSpace: 'pre-wrap' }}><b>整體說明：</b>{o.note}</div>}
      <div style={{ marginTop: 8 }}>{o.items.map((x) => <Item key={`${o.at}${x.code}`} x={x} now={now[x.code]} busy={busy} locked={locked} onOpen={onOpen} onSave={(code, done, reply) => run(() => ledgerApi.returnItem({ ym, store, code, done, reply }))} />)}</div>
      <div style={{ borderTop: '1px solid #fbd38d', paddingTop: 12, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <button style={{ ...S.main, opacity: left || !lead || busy ? 0.5 : 1 }} disabled={busy || left > 0 || !lead} onClick={finish}>{busy ? '處理中…' : '全部確認完成，送回總經理再審'}</button>
        <span style={S.sub}>{left ? `還有 ${left} 項沒按「已確認」` : lead ? '送回後總經理才能再審這家店' : '都確認了，請營運部主管按完成'}</span>
      </div>
      {msg && <div role="alert" style={{ color: '#c53030', marginTop: 8 }}>{msg}</div>}
    </div>
  );
}

const S = {
  box: { background: '#fffaf0', border: '2px solid #dd6b20', borderRadius: 8, padding: 16, marginBottom: 16, fontSize: 14 },
  sub: { fontSize: 13, color: '#6b5a45' },
  name: { border: 'none', background: 'none', padding: '4px 0', fontSize: 15, fontWeight: 700, color: '#9c4221', cursor: 'pointer', textAlign: 'left' },
  input: { flex: 1, minWidth: 0, minHeight: 40, padding: '0 8px', border: '1px solid #cbd5e0', borderRadius: 6, fontSize: 14, boxSizing: 'border-box' },
  btn: { minHeight: 40, padding: '0 12px', border: '1px solid #cbd5e0', borderRadius: 6, background: '#fff', cursor: 'pointer', whiteSpace: 'nowrap' },
  ok: { minHeight: 40, padding: '0 14px', border: 'none', borderRadius: 6, background: '#2f855a', color: '#fff', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' },
  main: { minHeight: 44, padding: '0 18px', border: 'none', borderRadius: 6, background: '#2b6cb0', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' },
};
