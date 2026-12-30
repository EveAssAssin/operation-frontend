// 門市月報關帳流程（2026-10-20；2026-12-23 改）：整理中 → 月報確認完成 →（跳出）發送關帳審核到諮詢頻道 → 總經理看過關帳（存快照、數字凍結）→ 重開要寫原因
// 這頁的「關帳／重開」只有最高管理者看得到；營運副理走審核
// 關帳後店長才在市場部「店長評核」看得到月報、寫心得
import { useState } from 'react';
import { ledgerApi } from '../../services/api';
import { openReturn } from './ReturnBox';
import HelpTip from '../../components/help/HelpTip';
import { useAuth } from '../../contexts/AuthContext';

const needWhy = (a) => a === 'reopen' || a === 'return';
const errMsg = (e) => (e && e.response && e.response.data && e.response.data.message) || (e && e.message) || '失敗';

export default function CloseBar({ ym, store, status, report, onDone, blockers = [], names = {} }) {
  const { user } = useAuth();
  const boss = !!user && user.role === 'super_admin';
  const [ask, setAsk] = useState(null);      // { action, label }
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [note, setNote] = useState((report && report.reviewer_note) || '');

  const send = (action) => ledgerApi.status({ ym, stores: store ? [store] : 'all', action, reason }).then((r) => {
    const d = r.data || {}, bad = (d.results || []).filter((x) => x.skip || x.error);
    return `${d.done} 家${bad.length ? `；${bad.length} 家沒過\n${bad.map((x) => `・${names[x.store] || (store ? '' : x.store)}${store ? '' : '：'}${x.skip || x.error}`).join('\n')}` : ''}`;
  });
  // request＝標完成後接著發送關帳審核
  const go = async (request) => {
    if (!ask) return;
    if (needWhy(ask.action) && !reason.trim()) { setMsg('請寫原因'); return; }
    setBusy(true); setMsg('');
    try {
      let m = `${ask.label}：${await send(ask.action)}`;
      if (request === true) m += `\n發送關帳審核：${await send('request')}`;
      setMsg(m);
      setAsk(null); setReason('');
      onDone && onDone();
    } catch (e) { setMsg(errMsg(e)); }
    setBusy(false);
  };
  const saveNote = async () => {
    try { await ledgerApi.reviewerNote({ store, ym, note }); setMsg('主管說明已存（店長關帳後看得到）'); } catch (e) { setMsg(errMsg(e)); }
  };

  const stuck = store && blockers.length > 0 && (status === 'draft' || (status === 'review' && !(report && report.close_request_at)));   // 後端也會擋
  const btns = store
    ? [status === 'draft' && !openReturn(report) && ['submit', '✅ 月報確認完成'], status === 'review' && !(report && report.close_request_at) && !openReturn(report) && ['request', '📮 發送關帳審核'], status === 'review' && ['return', '↩ 取消完成，退回修改'], boss && status === 'closed' && ['reopen', '重開']].filter(Boolean)
    : [['submit', '✅ 全部月報確認完成'], ['request', '📮 發送關帳審核（已完成的門市）'], boss && ['close', `🔒 關閉 ${Number(ym.slice(5))} 月帳`], boss && ['reopen', '全部重開']].filter(Boolean);
  return (
    <div style={S.card} data-yaya="mr-close">
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <b>🔒 月報完成與關帳</b>
        <HelpTip title="月報完成與關帳" body={'流程：整理中 → 先把月報上紅字的提醒處理完 → 按「月報確認完成」→ 選「發送關帳審核」→ 總經理在諮詢頻道收到，逐家看過按確認，全部門市都確認後一次關掉整個月。\n先不發送也可以，之後再按「📮 發送關帳審核」。\n按完成後發現有問題：總經理關帳前，按「↩ 取消完成，退回修改」就回到整理中；已送出的審核會一起收回，改好再重新按完成。總經理退回的話會回到整理中，單店月報最上面會列出他勾的項目和備註：逐項改好按「已確認」，全部確認完由營運部主管按完成，總經理才能再審。\n關帳會把整份數字存成快照凍結，之後帳本再變也不影響；關帳後店長（店長評核）和股東（App 投資管理）才看得到。\n全部門市都確認前，每一家的帳都還能改；總經理確認過的如果數字又變，要他重新確認。\n只有最高管理者能關帳、重開；重開一定要寫原因。\n在全部門市一覽按，是一次處理所有門市；在單店月報按，只處理那一家。'} />
        <span style={S.sub}>整理中 → 月報確認完成 → 發送關帳審核 → 總經理逐家確認 → 全部確認後一次關帳（數字凍結、公開給店長與股東）</span>
        {btns.map(([a, l]) => <button key={a} style={{ ...S.btn, opacity: stuck && (a === 'submit' || a === 'request') ? 0.5 : 1 }} disabled={busy || (stuck && (a === 'submit' || a === 'request'))} onClick={() => { setAsk({ action: a, label: l }); setMsg(''); }}>{l}</button>)}
      </div>
      {store && status === 'review' && report && report.close_request_at && <div style={{ ...S.sub, marginTop: 6, color: '#b7791f' }}>📮 關帳審核已送出（{report.close_request_by}，{new Date(report.close_request_at).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}）{report.approved_at ? `，總經理已確認，等全部門市確認後一起關帳` : '，等總經理確認'}</div>}
      {stuck && <div role="alert" style={{ marginTop: 8, padding: 10, borderRadius: 6, background: '#fff5f5', color: '#c53030', fontSize: 14 }}><b>還有 {blockers.length} 項要先處理，才能按月報完成</b>{blockers.map((w, i) => <div key={i}>・{w}</div>)}</div>}
      {ask && ask.action === 'submit' && (
        <div style={S.mask} onClick={() => !busy && setAsk(null)}>
          <div style={S.modal} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <b style={{ fontSize: 16 }}>{store ? '' : '全部門市'}{ym} 月報確認完成，要發送關帳審核嗎？</b>
            <div style={{ ...S.sub, margin: '8px 0 14px' }}>發送後會到總經理的諮詢頻道，他逐家確認；全部門市都確認後一次關帳，才會公開給有權限的人。</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button style={{ ...S.btn, padding: '8px 14px', background: '#2b6cb0', color: '#fff' }} disabled={busy} onClick={() => go(true)}>{busy ? '處理中…' : '📮 發送關帳審核'}</button>
              <button style={{ ...S.btn, padding: '8px 14px' }} disabled={busy} onClick={() => go()}>只標完成，先不發送</button>
              <button style={S.link} disabled={busy} onClick={() => setAsk(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
      {ask && ask.action !== 'submit' && (
        <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <b>確定要「{ask.label}」{store ? '' : `${ym} 全部門市`}？</b>
          {needWhy(ask.action) && <input style={{ ...S.input, minWidth: 260 }} placeholder={ask.action === 'reopen' ? '重開原因（必填）' : '要改什麼（必填）'} value={reason} onChange={(e) => setReason(e.target.value)} />}
          {ask.action === 'close' && <span style={S.sub}>全部門市都要總經理確認過才關得掉。關帳會存下現在的整份數字，之後帳本再變也不會改到這份。</span>}
          <button style={{ ...S.btn, background: '#2b6cb0', color: '#fff' }} disabled={busy} onClick={() => go()}>{busy ? '處理中…' : '確定'}</button>
          <button style={S.link} onClick={() => setAsk(null)}>取消</button>
        </div>
      )}
      {msg && <div style={{ marginTop: 6, fontSize: 13, color: '#2c5282', whiteSpace: 'pre-wrap' }}>{msg}</div>}
      {store && (
        <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <div style={S.sub}>主管說明（給店長看）</div>
            <textarea rows={3} style={{ ...S.input, width: '100%' }} value={note} onChange={(e) => setNote(e.target.value)} />
            <button style={S.btn} onClick={saveNote}>存說明</button>
          </div>
          <div>
            <div style={S.sub}>店長心得{report && report.manager_note_at ? `（${String(report.manager_note_at).slice(0, 10)}）` : ''}</div>
            <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, color: report && report.manager_note ? '#2d3748' : '#a0aec0' }}>{(report && report.manager_note) || '還沒寫（關帳後店長在市場部「店長評核」寫）'}</div>
            {report && report.reopen_reason && <div style={{ ...S.sub, marginTop: 6 }}>上次重開：{report.reopen_reason}（{report.reopened_by || ''}）</div>}
          </div>
        </div>
      )}
    </div>
  );
}

const S = {
  card: { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, padding: 16, marginBottom: 16 },
  sub: { fontSize: 12, color: '#718096' },
  mask: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 1000 },
  modal: { background: '#fff', borderRadius: 10, padding: 20, maxWidth: 440, width: '100%' },
  btn: { padding: '4px 10px', border: '1px solid #cbd5e0', borderRadius: 6, background: '#fff', cursor: 'pointer', fontSize: 13 },
  link: { border: 'none', background: 'none', color: '#3182ce', cursor: 'pointer', padding: 0, fontSize: 13 },
  input: { padding: 6, border: '1px solid #cbd5e0', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' },
};
