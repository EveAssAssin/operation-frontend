// pages/erpItemSchedule/ErpItemSchedulePage.jsx — 晶碩活動（選單名稱；原名 ERP 品項排程，2026-11-30 Louis 改名）
// 2026-11-30 Louis：這個功能是營運部在用 → 從企劃部平台搬過來，功能不變。
//   設定「幾號到幾號要有某個 ERP 品項、金額多少」：開始日系統自動到 ERP 新增、結束日隔天自動停用；
//   同一個活動會寫一筆到活動月曆；晶碩活動表（Excel）可以丟給 AI 讀成草稿再帶進表單，存不存由人決定。
//   後端 /api/erp-item-schedules（routes/erpItemSchedules.js）只是轉呼叫；排程本體在企劃部平台後端（sales-analysis-backend），只有一份。
//   ⚠ 這個系統的 api 會自動解包：api.get() 拿到的是 { success, data }，data 才是內容。不用原生 alert／confirm。
import { useEffect, useMemo, useRef, useState } from 'react';
import api from '../../services/api';

const C = { p: '#1f3a5f', a: '#e07a2f', bg: '#f5f7fa', b: '#dde3ea', t: '#1d2733', m: '#6b7785', ok: '#2f855a', w: '#b7791f', d: '#c53030' };
const errMsg = (e) => e?.response?.data?.message || e?.message || '發生錯誤';
const btn = (kind = 'p', extra) => ({
  display: 'inline-block', borderRadius: 8, padding: '6px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer', border: '1px solid transparent',
  ...(kind === 'p' ? { background: C.p, color: '#fff' } : kind === 'a' ? { background: C.a, color: '#fff' } : kind === 'r' ? { background: '#fff', color: C.d, borderColor: '#f5b5b5' } : { background: '#fff', color: C.p, borderColor: C.b }),
  ...extra,
});
const EP = '/erp-item-schedules';
const LONG = { timeout: 250000 };   // AI 讀表、存檔當下就去 ERP 處理，都可能超過預設的 15 秒

const blankItems = () => [{ tier: 'member', model_type: '', sell_price: '', target_item: '' }, { tier: 'black', model_type: '', sell_price: '', target_item: '' }];
const blank = () => ({ activity_name: '', start_date: '', end_date: '', note: '', add_to_calendar: true, announce: true, source: 'manual', items: blankItems() });
const TIER = { member: '晶友', black: '黑卡', all: '不分身分' };
const ST = { scheduled: ['待新增', C.w], active: ['已新增（啟用中）', C.ok], ended: ['已停用', C.m], cancelled: ['已取消', C.m], missed: ['過期沒建到', C.d] };
const inp = { border: `1px solid ${C.b}`, borderRadius: 6, padding: '5px 8px', fontSize: 13, background: '#fff' };
const money = (n) => (n < 0 ? `−$${Math.abs(n)}` : `$${n}`);
const box = { background: '#fff', border: `1px solid ${C.b}`, borderRadius: 10, padding: 14, marginBottom: 14 };

export default function ErpItemSchedulePage() {
  const [rows, setRows] = useState([]);
  const [today, setToday] = useState('');
  const [form, setForm] = useState(blank());
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);
  const [drafts, setDrafts] = useState(null);
  // AI 每次讀表結果可能不同 → 最近 5 次都留著（存在這台電腦的瀏覽器），可以切回前一次比較，不會被新的蓋掉
  const HKEY = 'ops_eis_import_history';
  const [hist, setHist] = useState(() => { try { const x = JSON.parse(localStorage.getItem(HKEY) || '[]'); return Array.isArray(x) ? x.slice(0, 5) : []; } catch (e) { return []; } });
  const pushHist = (file, data) => { const next = [{ at: new Date().toISOString(), file, data }, ...hist].slice(0, 5); setHist(next); try { localStorage.setItem(HKEY, JSON.stringify(next)); } catch (e) { /* 存不了就只留在畫面上 */ } };
  const [ask, setAsk] = useState(null);          // 取消前再按一次確認
  const [endEdit, setEndEdit] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const fileRef = useRef(null);
  const formRef = useRef(null);

  const take = (d) => { setRows(d?.rows || []); setToday(d?.today || ''); };
  const load = async () => { try { take((await api.get(EP)).data); } catch (e) { setNotice({ ok: false, text: errMsg(e) }); } };
  useEffect(() => { load(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  const ranText = (ran) => (ran || []).map((r) => `${r.ok ? '✅' : '❌'} ${r.model_type}：${r.did === 'create' ? '新增' : r.did === 'disable' ? '停用' : '過期'}${r.ok ? '成功' : ''}${r.message ? `（${r.message}）` : ''}`).join('\n');
  const save = async () => {
    setBusy('save'); setNotice(null);
    try {
      const items = form.items.filter((i) => i.model_type.trim() || String(i.sell_price).trim());
      const d = (await api.post(EP, { ...form, items }, LONG)).data;
      take(d); setForm(blank());
      setNotice({ ok: true, text: `已排好 ${d.count} 個品項。${d.calendar === 'ok' ? '活動月曆已寫入。' : d.calendar ? d.calendar : ''}${d.ran && d.ran.length ? `\n開始日已到，剛剛已經去 ERP 處理：\n${ranText(d.ran)}` : '\n開始日當天系統會自動到 ERP 新增，結束日隔天自動停用。'}` });
    } catch (e) { setNotice({ ok: false, text: errMsg(e) }); }
    setBusy('');
  };
  const act = async (key, fn, okText) => {
    setBusy(key); setNotice(null);
    try { const d = (await fn()).data; take(d); setNotice({ ok: true, text: okText(d) }); } catch (e) { setNotice({ ok: false, text: errMsg(e) }); await load(); }
    setBusy(''); setAsk(null); setEndEdit(null);
  };
  const importFile = async (f) => {
    if (!f) return;
    setBusy('import'); setNotice(null); setDrafts(null);
    try { const fd = new FormData(); fd.append('file', f); const d = (await api.post(`${EP}/import-pegavision`, fd, LONG)).data; setDrafts(d); pushHist(f.name, d); }
    catch (e) { setNotice({ ok: false, text: errMsg(e) }); }
    setBusy(''); if (fileRef.current) fileRef.current.value = '';
  };
  const applyDraft = (a) => {
    setForm({ activity_name: a.activity_name, start_date: a.start_date || '', end_date: a.end_date || '', note: a.summary || '', add_to_calendar: true, announce: true, source: 'pegavision',
      items: a.items.map((i) => ({ tier: i.tier, model_type: i.model_type, sell_price: String(i.sell_price), target_item: i.target_item || '' })) });
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const setItem = (k, p) => setForm({ ...form, items: form.items.map((x, j) => (j === k ? { ...x, ...p } : x)) });

  const groups = useMemo(() => {
    const m = new Map();
    rows.filter((r) => showDone || ['scheduled', 'active'].includes(r.status) || r.last_error).forEach((r) => { if (!m.has(r.group_key)) m.set(r.group_key, []); m.get(r.group_key).push(r); });
    return [...m.values()];
  }, [rows, showDone]);
  const doneCount = rows.filter((r) => !['scheduled', 'active'].includes(r.status) && !r.last_error).length;

  return (
    <div data-testid="erp-item-schedule" style={{ padding: 16, background: C.bg, minHeight: '100vh', color: C.t }}>
      <h2 style={{ margin: '0 0 4px', color: C.p }}>🗓 晶碩活動</h2>
      <div style={{ fontSize: 13, color: C.m, marginBottom: 12, lineHeight: 1.7 }}>
        設定某段期間要有的 ERP 品項（例如晶碩活動的折抵品項）。<b>開始日當天系統自動到 ERP 新增，結束日的隔天自動停用</b>，成功或失敗都會推播通知；同一個活動會寫一筆到活動月曆（隱形眼鏡活動），市場部活動月曆也看得到。（這一頁原本在企劃部平台，2026-11-30 起搬到營運部系統，資料是同一份。）活動開始日、品項都建好之後，系統會把「門市建檔要加哪個折抵品項」貼到每家樂活門市的群組並推播門市人員（09:00～21:00 之間，可以取消勾選）。
        品項建在 ERP「其他物品 → 行銷活動 → 限時活動」。折抵品項金額請填負數（例如 -98）。
      </div>
      {notice && <div data-testid="eis-notice" style={{ ...box, borderColor: notice.ok ? '#9ae6b4' : '#f5b5b5', background: notice.ok ? '#f0fff4' : '#fff5f5', whiteSpace: 'pre-wrap', fontSize: 13 }}>
        {notice.text} <span style={{ ...btn('o'), marginLeft: 8, padding: '2px 8px' }} onClick={() => setNotice(null)}>知道了</span>
      </div>}

      <div style={box}>
        <b>📥 從晶碩活動表帶入（AI 讀表）</b>
        <div style={{ fontSize: 12.5, color: C.m, margin: '4px 0 8px' }}>上傳晶碩每月給的活動表（.xlsx），AI 會整理出每個活動的晶友／黑卡折抵金額。AI 只出草稿，要按「帶入表單」檢查後自己存檔才算數。每讀一次會用到一次 AI（約新台幣幾元）。</div>
        <input ref={fileRef} type="file" accept=".xlsx,.xls" disabled={!!busy} onChange={(e) => importFile(e.target.files?.[0])} />
        {busy === 'import' && <span style={{ marginLeft: 8, fontSize: 13, color: C.a }}>AI 正在讀表，大約 1～2 分鐘，請不要關掉頁面…</span>}
        {hist.length > 1 && <div style={{ marginTop: 8, fontSize: 12.5, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ color: C.m }}>AI 每次讀的結果可能不一樣，最近幾次都留著：</span>
          {hist.map((h, k) => { const n = (h.data?.activities || []).reduce((t, a) => t + (a.items || []).length, 0); const on = drafts === h.data; return <span key={h.at} style={btn(on ? 'p' : 'o', { padding: '2px 8px' })} onClick={() => setDrafts(h.data)}>{k === 0 ? '最新' : `前 ${k} 次`}・{new Date(h.at).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })}・{n} 個品項</span>; })}
        </div>}
        {drafts && <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 12.5, color: C.m }}>讀了這些分頁：{(drafts.sheets || []).join('、')}{(drafts.skipped || []).length ? `；沒讀：${drafts.skipped.join('、')}` : ''}</div>
          {drafts.truncated && <div style={{ color: C.d, fontSize: 13 }}>⚠ 內容太多，AI 沒有整理完，下面可能不完整。</div>}
          {drafts.notes && <div style={{ background: '#fffbeb', border: '1px solid #f6e05e', borderRadius: 8, padding: 8, fontSize: 13, margin: '6px 0', whiteSpace: 'pre-wrap' }}>⚠ {drafts.notes}</div>}
          {(drafts.activities || []).length === 0 && <div style={{ fontSize: 13 }}>沒有整理出活動。</div>}
          {(drafts.activities || []).map((a, k) => <div key={k} style={{ borderTop: `1px dashed ${C.b}`, padding: '8px 0' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <b>{a.activity_name}</b>{a.items.length > 0 && <span style={{ fontSize: 12, color: C.m }}>（{a.items.length} 個品項）</span>}{a.lohas_only && <span style={{ fontSize: 11, background: '#e6fffa', color: '#0f766e', borderRadius: 6, padding: '1px 6px' }}>樂活限定</span>}
              <span style={{ fontSize: 12.5, color: C.m }}>{a.start_date || '？'} ～ {a.end_date || '？'}</span>
              {a.needs_items ? <span style={btn('a', { padding: '3px 10px' })} onClick={() => applyDraft(a)}>帶入表單</span> : <span style={{ fontSize: 12, color: C.m }}>不用建折抵品項（贈品／券類）</span>}
            </div>
            {a.summary && <div style={{ fontSize: 12.5, margin: '2px 0' }}>{a.summary}</div>}
            {a.items.map((i, j) => <div key={j} style={{ fontSize: 12.5 }}>・{TIER[i.tier]}：{i.model_type}　<b>{money(i.sell_price)}</b>{i.current_price != null && i.activity_price != null ? `（現價 ${i.current_price} → 活動價 ${i.activity_price}）` : ''}{i.target_item ? `　折抵「${i.target_item}」` : ''}</div>)}
            {(a.warnings || []).map((w, j) => <div key={j} style={{ fontSize: 12.5, color: C.w }}>⚠ {w}</div>)}
          </div>)}
        </div>}
      </div>

      <div style={box} ref={formRef}>
        <b>＋ 新增排程{form.source === 'pegavision' ? '（從晶碩活動表帶入，請核對）' : ''}</b>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '8px 0', alignItems: 'center' }}>
          <label style={{ fontSize: 13 }}>活動名稱 <input data-testid="eis-name" style={{ ...inp, width: 260 }} maxLength={100} value={form.activity_name} onChange={(e) => setForm({ ...form, activity_name: e.target.value })} placeholder="例：晶碩｜散光透片加購 $500" /></label>
          <label style={{ fontSize: 13 }}>開始日 <input type="date" style={inp} value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></label>
          <label style={{ fontSize: 13 }}>結束日 <input type="date" style={inp} value={form.end_date} min={today} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></label>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead><tr style={{ textAlign: 'left', color: C.m, fontSize: 12 }}><th style={{ width: 100 }}>身分</th><th>ERP 品項名稱（不能有底線 _）</th><th style={{ width: 120 }}>金額（折抵填負數）</th><th>折抵哪個原品項（給人看）</th><th style={{ width: 30 }} /></tr></thead>
          <tbody>{form.items.map((i, k) => <tr key={k}>
            <td><select style={inp} value={i.tier} onChange={(e) => setItem(k, { tier: e.target.value })}>{Object.entries(TIER).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></td>
            <td><input style={{ ...inp, width: '96%' }} maxLength={60} value={i.model_type} onChange={(e) => setItem(k, { model_type: e.target.value })} placeholder="例：晶碩散光透片加購500晶友折抵" /></td>
            <td><input style={{ ...inp, width: 100 }} value={i.sell_price} onChange={(e) => setItem(k, { sell_price: e.target.value })} placeholder="-98" /></td>
            <td><input style={{ ...inp, width: '96%' }} maxLength={120} value={i.target_item} onChange={(e) => setItem(k, { target_item: e.target.value })} placeholder="例：晶碩散光透明日拋 30 片" /></td>
            <td>{form.items.length > 1 && <span title="拿掉這一列" style={{ cursor: 'pointer', color: C.d }} onClick={() => setForm({ ...form, items: form.items.filter((_, j) => j !== k) })}>✕</span>}</td>
          </tr>)}</tbody>
        </table>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
          <span style={btn('o')} onClick={() => setForm({ ...form, items: [...form.items, { tier: 'all', model_type: '', sell_price: '', target_item: '' }] })}>＋ 加一個品項</span>
          <input style={{ ...inp, flex: 1, minWidth: 200 }} maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="備註／活動內容（會寫在活動月曆上）" />
          <label style={{ fontSize: 13 }}><input type="checkbox" checked={form.add_to_calendar} onChange={(e) => setForm({ ...form, add_to_calendar: e.target.checked })} /> 寫進活動月曆</label>
          <label style={{ fontSize: 13 }} title="活動開始日、品項都在 ERP 建好之後（09:00～21:00 之間），把門市建檔方式貼到每家樂活門市的群組並推播門市人員"><input data-testid="eis-announce" type="checkbox" checked={form.announce} onChange={(e) => setForm({ ...form, announce: e.target.checked })} /> 開始日推播到各門市群組</label>
          <span style={btn('o')} onClick={() => setForm(blank())}>清空</span>
          <span data-testid="eis-save" style={btn('p', busy ? { opacity: 0.5, pointerEvents: 'none' } : {})} onClick={save}>{busy === 'save' ? '存檔中…' : '存檔排程'}</span>
        </div>
      </div>

      <div style={box}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <b style={{ flex: 1 }}>排程清單</b>
          {doneCount > 0 && <label style={{ fontSize: 12.5 }}><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> 顯示已結束／已取消（{doneCount}）</label>}
          <span style={btn('o')} onClick={load}>重新整理</span>
        </div>
        {groups.length === 0 && <div style={{ fontSize: 13, color: C.m, padding: '10px 0' }}>目前沒有排程。</div>}
        {groups.map((g) => <div key={g[0].group_key} style={{ borderTop: `1px solid ${C.b}`, padding: '10px 0' }}>
          <div style={{ fontSize: 14 }}><b>{g[0].activity_name}</b> <span style={{ fontSize: 12, color: C.m }}>　{g[0].created_by_name || ''}{g[0].source === 'pegavision' ? '・晶碩活動表' : ''}{g[0].calendar_event_id ? '・已寫入活動月曆' : ''}{g.some((r) => r.announced_at) ? `・已推播門市群組（${new Date(g.find((r) => r.announced_at).announced_at).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}）` : g[0].announce === false ? '・不推播門市群組' : '・開始日會推播門市群組'}</span></div>
          {g[0].note && <div style={{ fontSize: 12.5, color: C.m }}>{g[0].note}</div>}
          {g.map((r) => { const [st, col] = ST[r.status] || [r.status, C.m]; const open = ['scheduled', 'active'].includes(r.status); return <div key={r.id} data-testid={`eis-row-${r.id}`} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 13, padding: '4px 0' }}>
            <span style={{ fontSize: 11, borderRadius: 10, padding: '1px 8px', fontWeight: 700, color: '#fff', background: col }}>{st}</span>
            <span>{TIER[r.tier] || r.tier}</span><b>{r.model_type}</b><span>{money(r.sell_price)}</span>
            <span style={{ color: C.m }}>{r.start_date} ～ {endEdit?.id === r.id
              ? <><input type="date" style={inp} value={endEdit.v} min={r.start_date} onChange={(e) => setEndEdit({ id: r.id, v: e.target.value })} /> <span style={btn('p', { padding: '2px 8px' })} onClick={() => act(`end${r.id}`, () => api.put(`${EP}/${r.id}`, { end_date: endEdit.v }), () => '結束日已改')}>存</span> <span style={btn('o', { padding: '2px 8px' })} onClick={() => setEndEdit(null)}>不改</span></>
              : r.end_date}</span>
            {r.binding_id && <span style={{ fontSize: 11.5, color: C.m }}>ERP 編號 {r.binding_id}</span>}
            {open && endEdit?.id !== r.id && <span style={btn('o', { padding: '2px 8px' })} onClick={() => setEndEdit({ id: r.id, v: r.end_date })}>改結束日</span>}
            {open && r.last_error && <span style={btn('a', { padding: '2px 8px' })} onClick={() => act(`retry${r.id}`, () => api.post(`${EP}/${r.id}/retry`, {}, LONG), (d) => ranText(d.ran) || '現在還不到要處理的日子')}>{busy === `retry${r.id}` ? '處理中…' : '現在重試'}</span>}
            {open && (ask === r.id
              ? <><span style={btn('r', { padding: '2px 8px' })} onClick={() => act(`cancel${r.id}`, () => api.post(`${EP}/${r.id}/cancel`, {}, LONG), () => (r.status === 'active' ? 'ERP 品項已停用' : '已取消'))}>{r.status === 'active' ? '確定現在就到 ERP 停用' : '確定取消'}</span><span style={btn('o', { padding: '2px 8px' })} onClick={() => setAsk(null)}>不要</span></>
              : <span style={btn('r', { padding: '2px 8px' })} onClick={() => setAsk(r.id)}>{r.status === 'active' ? '提前停用' : '取消'}</span>)}
            {r.target_item && <span style={{ flexBasis: '100%', fontSize: 12, color: C.m, paddingLeft: 4 }}>折抵「{r.target_item}」</span>}
            {r.last_error && <span style={{ flexBasis: '100%', fontSize: 12.5, color: r.status === 'active' && /沿用/.test(r.last_error) ? C.w : C.d, paddingLeft: 4 }}>⚠ {r.last_error}{r.attempts > 0 ? `（已試 ${r.attempts} 次，系統每小時會再試）` : ''}</span>}
          </div>; })}
        </div>)}
      </div>
    </div>
  );
}
