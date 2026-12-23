// pages/monthlyReport/LineDetail.jsx —— 月報一筆明細的底層內容（2026-12-23 Louis）
// 點開才查 /ledger/line-detail；沒有資料表可查的來源（刷卡費率、薪資、倉庫…）就用列本身帶的品項
import { useEffect, useState } from 'react';
import { ledgerApi } from '../../services/api';

const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('zh-TW');
const HINT = {
  hr_salary: '這裡只有總額；每個人的薪資請到人資系統看。', lefthand_salary: '這裡只有總額，由左手薪資帶入。', erp_cost: '門市在 ERP 開的費用單，照片在「憑證」。',
  basic: '還沒有房租合約，金額來自門市基礎設定。', card_fee: 'ERP 收款金額 × 刷卡費率設定。',
};

export default function LineDetail({ line, store, ym }) {
  const [d, setD] = useState(undefined);
  const [err, setErr] = useState('');
  useEffect(() => {
    let on = true;
    ledgerApi.lineDetail({ source: line.source, ref_id: line.ref_id, store, ym }).then((r) => on && setD(r.data || null)).catch((e) => on && setErr((e && e.message) || '讀不到明細'));
    return () => { on = false; };
  }, [line.source, line.ref_id, store, ym]);
  if (err) return <div style={{ ...S.box, color: '#c53030' }}>{err}</div>;
  if (d === undefined) return <div style={S.box}>讀取中…</div>;
  const items = d ? d.items : line.detail_items || [];
  const hint = HINT[line.source];
  return (
    <div style={S.box} onClick={(e) => e.stopPropagation()}>
      {((d && d.warnings) || []).map((w) => <div key={w} style={S.warn}>⚠️ {w}</div>)}
      {d && <dl style={S.dl}>{d.facts.map(([k, v]) => <div key={k} style={S.fact}><dt style={S.k}>{k}</dt><dd style={S.v}>{v}</dd></div>)}</dl>}
      {items.length > 0 && (
        <div style={{ maxHeight: 420, overflow: 'auto' }}>
          <table style={S.table}><tbody>{items.map((i, n) => (
            <tr key={n}>
              <td style={S.td}>
                {(i.date || i.no) && <div style={S.k}>{[i.date, i.no].filter(Boolean).join('　')}</div>}
                <b>{i.name}</b>{i.qty != null && i.qty !== 1 ? ` × ${i.qty}` : ''}
                {i.note && <div style={{ whiteSpace: 'pre-line' }}>{i.note}</div>}
                {i.link && <a href={i.link} target="_blank" rel="noreferrer">看完工單 ↗</a>}
                {(i.photos || []).length > 0 && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>{i.photos.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="現場照片" style={S.img} /></a>)}</div>}
              </td>
              <td style={{ ...S.td, textAlign: 'right', whiteSpace: 'nowrap' }}>{i.amount != null ? fmt(i.amount) : ''}</td>
            </tr>
          ))}</tbody></table>
        </div>
      )}
      {hint && <div style={S.k}>{hint}</div>}
      {!d && !items.length && !hint && <div style={S.k}>這一筆沒有更細的資料。</div>}
    </div>
  );
}

const S = {
  box: { margin: '4px 0 6px', padding: '8px 10px', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, fontSize: 13, lineHeight: 1.6 },
  warn: { background: '#fffaf0', color: '#9c4221', border: '1px solid #fbd38d', borderRadius: 6, padding: '6px 8px', marginBottom: 6 },
  dl: { margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '2px 16px' },
  fact: { display: 'flex', gap: 8 },
  k: { color: '#718096', fontSize: 12, flexShrink: 0 }, v: { margin: 0, wordBreak: 'break-word' },
  table: { width: '100%', borderCollapse: 'collapse', marginTop: 6 }, td: { borderTop: '1px solid #edf2f7', padding: '6px 0', verticalAlign: 'top' },
  img: { width: 64, height: 64, objectFit: 'cover', borderRadius: 6, border: '1px solid #e2e8f0' },
};
