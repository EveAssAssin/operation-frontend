// pages/vendor/VendorRequestsPage.jsx
// 廠商前台 — 請款管理（列表 + 新增 + 上傳附件 + 送審）

import { useState, useEffect, useCallback } from 'react';
import { vendorApi } from '../../services/api';
import { useVendorAuth } from '../../contexts/VendorAuthContext';
import HelpTip from '../../components/help/HelpTip';
import { useCoachMarks } from '../../components/help/CoachMarks';

// 廠商入口說明（2026-10-20）：列表頁一套、請款詳情一套矇版導覽，每個區塊旁有「?」
const VHELP = {
  flow: '流程：①新增請款（月份＋標題）②在請款裡上傳帳單照片或 Excel ③填每個項目的名稱、金額、門市 ④送審。\n樂活會計確認後會安排出款日；付款完成狀態會變「已撥款」。\n被退回的請款可以改完再送。',
  status: '草稿＝還沒送出，可以改；審核中＝樂活會計在看，不能改；已通過＝會計確認了，等出款日；已撥款＝已匯款；已退回＝請看退回原因，改好重新送審。',
  bank: '樂活付款會匯到您在「我的資料 → 銀行帳號」設定的預設帳號。沒有設定的話樂活無法匯款，請先設定。',
  files: '請上傳這次請款的帳單：手機拍照、掃描 PDF、或 Excel／CSV 都可以，一個檔案最多 20MB。\n有發票也請一起上傳。送審前至少要有一個帳單檔案。',
  alloc: '把請款金額拆到樂活各門市（或部門）：每一列填「項目名稱、金額、門市」，同一門市多個項目可以分多列。\n請款總額＝各列合計。填完按「存分配」。\n樂活會計確認時如果發現分錯會幫您調整，畫面會標「會計已調整」並列出您原本填的。',
  submit: '送審後就不能修改，除非被退回。送審前請確認：帳單檔案已上傳、每列都有門市與金額、合計＝這次要請的金額。',
  payout: '樂活會計排定的出款日期。實際入帳時間依銀行作業為準。',
};
const TOUR_LIST = [
  { sel: '[data-tour="vr-new"]', title: '新增請款', body: '每一次請款建一張：選月份、寫標題（例：2026 年 10 月貨款）。' },
  { sel: '[data-tour="vr-list"]', title: '請款列表', body: '按「檢視」打開請款：上傳帳單、填門市分配、送審都在裡面。狀態會顯示審核進度。' },
  { sel: '[data-tour="vr-filter"]', title: '篩選', body: '依狀態或月份找以前的請款。' },
  { sel: null, title: '收款帳號', body: '第一次使用請先到上方「我的資料 → 銀行帳號」設定收款帳號，樂活才能匯款給您。' },
];
const TOUR_DETAIL = [
  { sel: '[data-tour="vd-files"]', title: '① 上傳帳單', body: '按「上傳帳單（照片／Excel）」選檔案，手機可以直接拍照。有發票也請上傳。' },
  { sel: '[data-tour="vd-alloc"]', title: '② 填項目與門市', body: '按「＋ 加一列」，填項目名稱、金額、選門市；多家門市就多加幾列。填完按「存分配」。' },
  { sel: '[data-tour="vd-submit"]', title: '③ 送審', body: '確認帳單和分配都好了再按送審。送審後要等樂活會計確認，不能再改。' },
];

const C = {
  dark: '#50422d', mid: '#8b6f4e', bg: '#f5f0ea',
  bgCard: '#ffffff', border: '#e0d5c8',
  textDark: '#3a2e1e', textMid: '#6b5640', textLight: '#9a8878',
};

const btn = {
  primary: { padding: '8px 16px', border: 'none', borderRadius: 6, fontSize: 14, fontWeight: 600, cursor: 'pointer', background: C.dark, color: '#fff' },
  ghost:   { padding: '8px 16px', border: `1px solid ${C.border}`, borderRadius: 6, fontSize: 14, fontWeight: 600, cursor: 'pointer', background: '#fff', color: C.textDark },
  success: { padding: '8px 16px', border: 'none', borderRadius: 6, fontSize: 14, fontWeight: 600, cursor: 'pointer', background: '#2d6a4f', color: '#fff' },
  danger:  { padding: '6px 12px', border: '1px solid #fed7d7', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer', background: '#fff5f5', color: '#c53030' },
  small:   { padding: '6px 12px', border: `1px solid ${C.border}`, borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer', background: '#fff', color: C.textDark },
};

const inputStyle = { width: '100%', padding: '10px 12px', border: `1px solid ${C.border}`, borderRadius: 6, fontSize: 14, background: '#fff', boxSizing: 'border-box' };

const STATUS_LABEL = {
  draft:     '📝 草稿',
  submitted: '⏳ 審核中',
  approved:  '✓ 已通過',
  paid:      '💰 已撥款',
  rejected:  '✗ 已退回',
};
const STATUS_COLOR = {
  draft:     ['#f3f3f3', '#666', '#ccc'],
  submitted: ['#fff8ec', '#8b6f4e', '#e5c99a'],
  approved:  ['#f0fff4', '#2d6a4f', '#b7e4c7'],
  paid:      ['#e6fffa', '#2c7a7b', '#81e6d9'],
  rejected:  ['#fff0f0', '#c53030', '#feb2b2'],
};

const vendorTargets = () => vendorApi.targets();
const fmtMoney = (v) => v == null ? '—' : `NT$ ${Number(v).toLocaleString()}`;

export default function VendorRequestsPage() {
  const { vendor } = useVendorAuth();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState({ status: '', period: '' });
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (filter.status) params.status = filter.status;
      if (filter.period) params.period = filter.period;
      const r = await vendorApi.listRequests(params);
      setList(Array.isArray(r?.data) ? r.data : []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, [filter]);
  useEffect(() => { load(); }, [load]);
  const [noBank, setNoBank] = useState(false);
  useEffect(() => { vendorApi.listBankAccounts().then(r => setNoBank(Array.isArray(r?.data) && r.data.length === 0)).catch(() => {}); }, []);
  const { start: startTour, overlay: tourOverlay } = useCoachMarks(TOUR_LIST, 'tour_vendor_requests_v1', true, '請款怎麼用');

  return (
    <div>
      {tourOverlay}
      <h1 style={{ margin: 0, fontSize: 22, color: C.textDark, marginBottom: 4 }}>📋 我的請款<HelpTip title="請款流程" body={VHELP.flow} />
        <button onClick={startTour} style={{ ...btn.small, marginLeft: 10, verticalAlign: 'middle' }}>📖 使用說明</button></h1>
      <p style={{ marginTop: 0, color: C.textLight, fontSize: 13 }}>
        建立請款單 → 上傳帳單照片或 Excel → 填「項目名稱／金額／門市」→ 送審。樂活會計確認（必要時會調整分配）後安排付款。
      </p>

      {noBank && (
        <div style={{ padding: 10, marginBottom: 12, background: '#fff0f0', border: '1px solid #feb2b2', borderRadius: 6, fontSize: 13, color: '#c53030' }}>
          ⚠ 您還沒有設定收款銀行帳號，樂活無法匯款。請到上方「我的資料 → 銀行帳號」新增。<HelpTip title="收款帳號" body={VHELP.bank} />
        </div>
      )}
      <div data-tour="vr-filter" style={{ display: 'flex', gap: 8, marginBottom: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <select style={{ ...inputStyle, width: 130 }} value={filter.status}
                onChange={e => setFilter(f => ({ ...f, status: e.target.value }))}>
          <option value="">全部狀態</option>
          {Object.entries(STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <input type="month" style={{ ...inputStyle, width: 150 }} value={filter.period}
               onChange={e => setFilter(f => ({ ...f, period: e.target.value }))} />
        <div style={{ flex: 1 }} />
        <button data-tour="vr-new" onClick={() => setCreating(true)} style={btn.primary}>+ 新增請款</button>
      </div>

      <div data-tour="vr-list" style={{ background: C.bgCard, borderRadius: 8, border: `1px solid ${C.border}`, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead style={{ background: C.bg }}>
            <tr>
              <th style={th}>單號 / 月份</th>
              <th style={th}>標題</th>
              <th style={{ ...th, textAlign: 'right' }}>金額</th>
              <th style={th}>狀態<HelpTip title="狀態" body={VHELP.status} size={14} /></th>
              <th style={th}>建立</th>
              <th style={th}>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} style={{ ...td, textAlign: 'center', padding: 30, color: C.textLight }}>載入中…</td></tr>}
            {!loading && list.length === 0 && <tr><td colSpan={6} style={{ ...td, textAlign: 'center', padding: 30, color: C.textLight }}>尚無請款單</td></tr>}
            {!loading && list.map(r => {
              const [bg, color, border] = STATUS_COLOR[r.status] || STATUS_COLOR.draft;
              return (
                <tr key={r.id}>
                  <td style={td}>
                    <b style={{ fontFamily: 'monospace' }}>{r.request_no || '—'}</b>
                    <div style={{ fontSize: 11, color: C.textLight }}>{r.period}</div>
                  </td>
                  <td style={td}>{r.title}</td>
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{fmtMoney(r.total_amount)}</td>
                  <td style={td}>
                    <span style={{ padding: '2px 8px', borderRadius: 12, fontSize: 11, fontWeight: 600, background: bg, color, border: `1px solid ${border}` }}>
                      {STATUS_LABEL[r.status]}
                    </span>
                  </td>
                  <td style={{ ...td, fontSize: 12, color: C.textMid }}>
                    {new Date(r.created_at).toLocaleDateString('zh-TW')}
                  </td>
                  <td style={td}>
                    <button onClick={() => setDetail(r)} style={btn.small}>檢視</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {creating && <CreateRequestModal onClose={() => { setCreating(false); load(); }} />}
      {detail   && <DetailModal requestId={detail.id} onClose={() => { setDetail(null); load(); }} />}
    </div>
  );
}

// ────────────────────────────────────────────────
//  新增請款 Modal
// ────────────────────────────────────────────────
function CreateRequestModal({ onClose }) {
  const [form, setForm] = useState({
    period: new Date().toISOString().slice(0, 7),
    title: '',
    description: '',
    total_amount: '',
  });
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!form.period || !form.title) return alert('月份 / 標題 必填');
    setBusy(true);
    try {
      await vendorApi.createRequest({
        ...form,
        total_amount: 0,
      });
      onClose();
    } catch (e) { alert('失敗：' + e.message); }
    finally { setBusy(false); }
  }

  return (
    <Modal title="➕ 新增請款" onClose={onClose} width={600}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Field label="請款月份 *">
          <input type="month" style={inputStyle} value={form.period}
                 onChange={e => setForm(f => ({ ...f, period: e.target.value }))} />
        </Field>
        <Field label="標題 *">
          <input style={inputStyle} placeholder="例：2026 年 4 月貨款" value={form.title}
                 onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
        </Field>
        <Field label="說明（選填）">
          <textarea rows={3} style={{ ...inputStyle, resize: 'vertical' }} value={form.description}
                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
        </Field>
        <div style={{ padding: 10, background: '#fff8ec', border: '1px solid #e5c99a', borderRadius: 6, fontSize: 12, color: C.textMid }}>
          💡 建立後上傳帳單照片或 Excel，再填每個項目的金額與門市（請款總額＝各項目合計）
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button onClick={onClose} style={btn.ghost}>取消</button>
          <button onClick={save} disabled={busy} style={btn.primary}>{busy ? '...' : '建立'}</button>
        </div>
      </div>
    </Modal>
  );
}

// ────────────────────────────────────────────────
//  請款詳情 Modal — 看 + 上傳附件 + 送審
// ────────────────────────────────────────────────
function DetailModal({ requestId, onClose }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await vendorApi.getRequest(requestId);
      setData(r?.data || null);
    } catch (e) { console.error(e); }
  }, [requestId]);
  useEffect(() => { load(); }, [load]);
  const editableForTour = !!data && (data.status === 'draft' || data.status === 'rejected');
  const { start: startTour, overlay: tourOverlay } = useCoachMarks(TOUR_DETAIL, 'tour_vendor_request_detail_v1', editableForTour, '請款單怎麼填');

  async function submit() {
    if (!window.confirm('送出後將無法編輯，確定送審？')) return;
    setBusy(true);
    try { await vendorApi.submitRequest(requestId); load(); }
    catch (e) { alert('失敗：' + e.message); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!window.confirm('確定刪除此草稿？')) return;
    setBusy(true);
    try { await vendorApi.deleteRequest(requestId); onClose(); }
    catch (e) { alert('失敗：' + e.message); }
    finally { setBusy(false); }
  }

  async function handleFileUpload(file_type, e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { alert('檔案太大（最多 20MB）'); e.target.value = ''; return; }
    setBusy(true);
    try { await vendorApi.uploadFile(requestId, file, file_type); load(); }
    catch (err) { alert('上傳失敗：' + (err.message || err)); }
    finally { setBusy(false); e.target.value = ''; }
  }
  async function delFile(id) {
    if (!window.confirm('刪除此附件？')) return;
    try { await vendorApi.deleteFile(id); load(); }
    catch (e) { alert('失敗：' + e.message); }
  }

  if (!data) return <Modal title="載入中…" onClose={onClose} width={700}><div style={{ padding: 30, textAlign: 'center', color: C.textLight }}>載入中…</div></Modal>;

  const [bg, color, border] = STATUS_COLOR[data.status];
  const canEdit = data.status === 'draft' || data.status === 'rejected';

  return (
    <Modal title={`📝 ${data.request_no} — ${data.title}`} onClose={onClose} width={700}>
      {tourOverlay}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ textAlign: 'right' }}><button onClick={startTour} style={btn.small}>📖 怎麼填</button></div>
        <div style={{ padding: 12, background: C.bg, borderRadius: 6, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13 }}>
          <div><span style={{ color: C.textLight }}>月份：</span>{data.period}</div>
          <div><span style={{ color: C.textLight }}>金額：</span><b>{fmtMoney(data.total_amount)}</b></div>
          <div><span style={{ color: C.textLight }}>狀態：</span>
            <span style={{ padding: '2px 8px', borderRadius: 12, fontSize: 11, fontWeight: 600, background: bg, color, border: `1px solid ${border}` }}>
              {STATUS_LABEL[data.status]}
            </span>
          </div>
          <div><span style={{ color: C.textLight }}>附言：</span><code>{data.remit_memo || '—'}</code></div>
          {data.status === 'approved' && data.payout_date && (
            <div style={{ gridColumn: '1 / -1', color: '#2d6a4f' }}>💸 預計出款日：<b>{data.payout_date}</b><HelpTip title="預計出款日" body={VHELP.payout} size={14} /></div>
          )}
        </div>

        {canEdit ? <DescEdit id={data.id} value={data.description || ''} onSaved={load} /> : data.description && (
          <div style={{ padding: 10, background: '#fff', border: `1px solid ${C.border}`, borderRadius: 6, fontSize: 13, whiteSpace: 'pre-wrap' }}>
            {data.description}
          </div>
        )}

        {data.rejection_reason && (
          <div style={{ padding: 10, background: '#fff0f0', border: '1px solid #feb2b2', borderRadius: 6, fontSize: 13, color: '#c53030' }}>
            <b>退回原因：</b>{data.rejection_reason}
          </div>
        )}

        {/* 附件 */}
        <div data-tour="vd-files">
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>📎 附件<HelpTip title="上傳帳單" body={VHELP.files} /></div>
          {(!data.files || data.files.length === 0) && <div style={{ fontSize: 12, color: C.textLight, marginBottom: 6 }}>尚無附件</div>}
          {(data.files || []).map(f => (
            <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 8, background: C.bg, borderRadius: 4, marginBottom: 4, fontSize: 12 }}>
              <span style={{ padding: '1px 6px', borderRadius: 4, fontSize: 10, fontWeight: 700, background: '#fff', color: C.textMid, border: `1px solid ${C.border}` }}>
                {({ summary: '總表', detail: '明細', invoice: '發票', other: '其他' })[f.file_type]}
              </span>
              <span style={{ flex: 1 }}>{f.url ? <a href={f.url} target="_blank" rel="noreferrer">{f.file_name}</a> : f.file_name}</span>
              {canEdit && <button onClick={() => delFile(f.id)} style={btn.danger}>刪</button>}
            </div>
          ))}

          {canEdit && (
            <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                { t: 'summary', l: '📑 上傳帳單（照片／Excel）' },
                { t: 'invoice', l: '🧾 上傳發票' },
                { t: 'other',   l: '📎 其他附件' },
              ].map(opt => (
                <label key={opt.t} style={{ ...btn.small, cursor: 'pointer', display: 'inline-block' }}>
                  {opt.l}
                  <input type="file" accept="image/*,.heic,.heif,.pdf,.doc,.docx,.xls,.xlsx,.xlsm,.ppt,.pptx,.odt,.ods,.odp,.csv,.txt,.rtf,.pages,.numbers,.key,.zip,.rar,.7z,.eml,.msg" style={{ display: 'none' }} onChange={e => handleFileUpload(opt.t, e)} />
                </label>
              ))}
            </div>
          )}
        </div>

        {data.statement_mode ? (
          <div data-tour="vd-alloc" style={{ padding: 12, background: '#f0fff4', border: '1px solid #c6f6d5', borderRadius: 6, fontSize: 13 }}>
            📑 請直接上傳這個月的<b>對帳單 Excel</b>（原始檔，不用改格式），上傳後按送審即可。樂活會依對帳單自動分到各門市，不用另外填分配。
          </div>
        ) : (
          <div data-tour="vd-alloc">
            <AllocEditor data={data} canEdit={canEdit} onSaved={load} save={(rows) => vendorApi.saveAllocations(requestId, rows)} loadTargets={vendorTargets} />
            <HelpTip title="項目與分配門市" body={VHELP.alloc} />
          </div>
        )}

        {/* 操作 */}
        <div data-tour="vd-submit" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, borderTop: `1px solid ${C.border}`, paddingTop: 12, alignItems: 'center' }}>
          {canEdit && <HelpTip title="送審" body={VHELP.submit} />}
          <button onClick={onClose} style={btn.ghost}>關閉</button>
          {data.status === 'draft' && (
            <>
              <button onClick={remove} disabled={busy} style={btn.danger}>刪除草稿</button>
              <button onClick={submit} disabled={busy} style={btn.success}>送審 →</button>
            </>
          )}
          {data.status === 'rejected' && (
            <button onClick={submit} disabled={busy} style={btn.success}>重新送審 →</button>
          )}
        </div>
      </div>
    </Modal>
  );
}

function Field({ label, children }) {
  return (
    <label style={{ display: 'block' }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: C.textMid, marginBottom: 4 }}>{label}</div>
      {children}
    </label>
  );
}

function Modal({ title, children, onClose, width = 700 }) {
  return (
    <div onClick={onClose} style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 200,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        background: '#fff', borderRadius: 10, width: '100%', maxWidth: width, maxHeight: '90vh',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        <div style={{ padding: '14px 18px', borderBottom: `1px solid ${C.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: C.textDark }}>{title}</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: C.textMid }}>×</button>
        </div>
        <div style={{ padding: 18, overflow: 'auto', flex: 1 }}>{children}</div>
      </div>
    </div>
  );
}

const th = { padding: '10px 12px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: C.textDark, borderBottom: `1px solid ${C.border}` };
const td = { padding: '10px 12px', fontSize: 14, color: C.textDark, borderTop: `1px solid ${C.border}` };

// ────────────────────────────────────────────────
//  項目／金額／門市（請款總額＝合計；會計確認時可能調整，畫面會標出）
// ────────────────────────────────────────────────
export function AllocEditor({ data, canEdit, onSaved, save, loadTargets, accountant }) {
  const [targets, setTargets] = useState([]);
  const [rows, setRows] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { loadTargets().then((r) => setTargets(r?.data || r || [])).catch(() => {}); }, [loadTargets]);
  // 廠商指定科目（樂活在廠商檔案設定；空＝不用選）
  const subs = data.allowed_subjects || [];
  const oneSub = subs.length === 1 ? subs[0].id : '';
  useEffect(() => { setRows((data.allocations || []).map((a) => ({ id: a.id, item_name: a.item_name, store_erpid: a.store_erpid, amount: a.amount, subject_id: a.subject_id || oneSub, vendor_amount: a.vendor_amount, vendor_store: a.vendor_store, adjusted_by: a.adjusted_by }))); setDirty(false); }, [data, oneSub]);
  const total = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const set = (i, k, v) => { setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r))); setDirty(true); };
  const add = () => { setRows([...rows, { item_name: '', store_erpid: rows.length ? rows[rows.length - 1].store_erpid : '', amount: '', subject_id: oneSub || (rows.length ? rows[rows.length - 1].subject_id : '') }]); setDirty(true); };
  const del = (i) => { setRows(rows.filter((_, j) => j !== i)); setDirty(true); };
  const doSave = async () => {
    setMsg('');
    if (subs.length && !accountant && rows.some((r) => !r.subject_id)) { setMsg('每一列都要選科目'); return; }
    try { await save(rows.map((r) => ({ id: r.id, item_name: r.item_name, store_erpid: r.store_erpid, amount: Number(r.amount), subject_id: r.subject_id || null }))); setMsg('已存'); setDirty(false); onSaved && onSaved(); }
    catch (e) { setMsg(e.message || '存檔失敗'); }
  };
  const name = (id) => (targets.find((t) => String(t.store_erpid) === String(id)) || {}).store_name || id;
  const stores = targets.filter((t) => t.kind === 'store'), depts = targets.filter((t) => t.kind !== 'store');
  return (
    <div>
      <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>🏪 項目與分配門市 <span style={{ fontWeight: 400, fontSize: 12, color: C.textLight }}>合計 NT$ {total.toLocaleString()}（＝請款總額）</span></div>
      {subs.length > 1 && !accountant && canEdit && <div style={{ fontSize: 12, color: C.textLight, marginBottom: 6 }}>每一列請選科目（只能選樂活指定的 {subs.length} 個科目）</div>}
      {rows.length === 0 && <div style={{ fontSize: 12, color: C.textLight, marginBottom: 6 }}>{canEdit ? '按「＋ 加一列」填項目名稱、金額、門市' : '沒有分配'}</div>}
      {rows.map((r, i) => {
        const adj = r.adjusted_by && (r.vendor_amount == null || Number(r.vendor_amount) !== Number(r.amount) || (r.vendor_store && r.vendor_store !== r.store_erpid));
        return (
          <div key={r.id || 'n' + i} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
            <input style={{ ...inputStyle, flex: 2, minWidth: 140 }} placeholder="項目名稱" value={r.item_name} disabled={!canEdit} onChange={(e) => set(i, 'item_name', e.target.value)} />
            <input style={{ ...inputStyle, width: 120 }} type="number" placeholder="金額" value={r.amount} disabled={!canEdit} onChange={(e) => set(i, 'amount', e.target.value)} />
            <select style={{ ...inputStyle, width: 150 }} value={r.store_erpid} disabled={!canEdit} onChange={(e) => set(i, 'store_erpid', e.target.value)}>
              <option value="">— 門市 —</option>
              <optgroup label="門市">{stores.map((t) => <option key={t.store_erpid} value={t.store_erpid}>{t.store_name}</option>)}</optgroup>
              <optgroup label="部門">{depts.map((t) => <option key={t.store_erpid} value={t.store_erpid}>{t.store_name}</option>)}</optgroup>
            </select>
            {subs.length > 0 && (
              <select style={{ ...inputStyle, width: 170, borderColor: !r.subject_id && !accountant ? '#fc8181' : undefined }} value={r.subject_id || ''} disabled={!canEdit || (subs.length === 1 && !accountant)} onChange={(e) => set(i, 'subject_id', e.target.value)}>
                <option value="">{accountant ? '— 科目（不指定）—' : '— 選科目 —'}</option>
                {subs.map((sj) => <option key={sj.id} value={sj.id}>{sj.name}{sj.ledger_name && sj.ledger_name !== sj.name ? `（${sj.ledger_name}）` : ''}</option>)}
              </select>
            )}
            {canEdit && <button onClick={() => del(i)} style={btn.danger}>刪</button>}
            {adj && <span style={{ fontSize: 11, color: '#b7791f' }}>會計已調整{r.vendor_amount != null ? `（原 ${Number(r.vendor_amount).toLocaleString()}${r.vendor_store && r.vendor_store !== r.store_erpid ? `、${name(r.vendor_store)}` : ''}）` : '（會計新增）'}</span>}
          </div>
        );
      })}
      {canEdit && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button onClick={add} style={btn.small}>＋ 加一列</button>
          <button onClick={doSave} disabled={!dirty} style={dirty ? btn.primary : btn.ghost}>{accountant ? '存調整' : '存分配'}</button>
          {dirty && <span style={{ fontSize: 12, color: '#c53030' }}>還沒存</span>}
          {msg && <span style={{ fontSize: 12, color: C.textMid }}>{msg}</span>}
        </div>
      )}
    </div>
  );
}

// 請款說明／備註：送審前可以改（2026-12-11 Louis）
function DescEdit({ id, value, onSaved }) {
  const [v, setV] = useState(value);
  const [busy, setBusy] = useState(false);
  const dirty = v !== value;
  const save = async () => { setBusy(true); try { await vendorApi.updateRequest(id, { description: v }); onSaved && onSaved(); } catch (e) { alert('儲存失敗：' + (e.message || e)); } finally { setBusy(false); } };
  return <div>
    <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>📝 說明／備註</div>
    <textarea rows={3} value={v} onChange={(e) => setV(e.target.value)} placeholder="要給樂活的說明（例：這期包含哪幾張訂單、特殊情況）" style={{ width: '100%', boxSizing: 'border-box', padding: 8, border: `1px solid ${C.border}`, borderRadius: 6, fontSize: 13, resize: 'vertical', fontFamily: 'inherit' }} />
    {dirty && <div style={{ textAlign: 'right', marginTop: 4 }}><button onClick={save} disabled={busy} style={btn.small}>{busy ? '儲存中…' : '儲存說明'}</button></div>}
  </div>;
}
