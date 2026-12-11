// pages/vendorManage/AccountingFirms.jsx —— 廠商管理 → 會計事務所（2026-12-11 Louis）
//   新增會計事務所：基本資料＋負責的投保單位＋會計師入口帳號密碼。會計師用 /accountant/login 登入，
//   只看得到負責的投保單位、營運部主管已在人資系統確認鎖定的工資清冊，以及人資上傳的勞保 e化網檔案。
import React, { useCallback, useEffect, useState } from 'react';
import { accountingFirmsApi } from '../../services/api';

const C = { primary: '#50422d', border: '#e0d5c8', muted: '#8a7a66', ok: '#2d6a4f', danger: '#c53030' };
const card = { background: '#fff', border: `1px solid ${C.border}`, borderRadius: 10, padding: 14, marginBottom: 12 };
const btn = (bg, fg) => ({ border: 'none', borderRadius: 6, padding: '7px 14px', fontSize: 13, cursor: 'pointer', fontWeight: 600, background: bg, color: fg || '#fff' });
const ghost = btn('#edf2f7', '#4a5568');
const input = { border: '1px solid #e2e8f0', borderRadius: 6, padding: '7px 9px', fontSize: 13, width: '100%', boxSizing: 'border-box' };
export const ACCOUNTANT_LOGIN = 'https://operation-frontend.onrender.com/accountant/login';
const esc = (t) => String(t || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dt = (s) => (s ? new Date(s).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }).slice(0, 16) : '');
const ACT = { login: '登入', view: '查看清冊', print: '列印清冊', download_file: '下載檔案', upload_withholding: '上傳扣繳憑單', download_withholding: '下載扣繳憑單' };

function printCredentials({ name, username, password, units }) {
  const w = window.open('', '_blank', 'width=720,height=900');
  if (!w) { alert('瀏覽器擋了彈出視窗，請允許後再按一次'); return; }
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>會計師入口登入資料 - ${esc(name)}</title>
<style>body{font-family:"Noto Sans TC",system-ui,sans-serif;color:#2d3748;padding:36px;max-width:640px;margin:0 auto}h1{font-size:22px;margin:0 0 4px}.sub{color:#718096;font-size:13px;margin-bottom:24px}
.box{border:1px solid #cbd5e0;border-radius:10px;padding:18px 20px;margin-bottom:16px}.row{display:flex;gap:12px;align-items:baseline;margin:10px 0}.k{width:96px;color:#718096;font-size:13px}.v{font-size:20px;font-weight:700;letter-spacing:1px;font-family:ui-monospace,Menlo,monospace}
.url{font-size:15px;word-break:break-all}ol{font-size:14px;line-height:1.8;padding-left:20px}.note{font-size:12px;color:#718096;margin-top:20px}</style></head><body>
<h1>樂活眼鏡 會計師入口 登入資料</h1><div class="sub">${esc(name)}　列印日期：${new Date().toLocaleDateString('zh-TW')}</div>
<div class="box"><div class="row"><span class="k">登入網址</span><span class="url">${ACCOUNTANT_LOGIN}</span></div>
<div class="row"><span class="k">帳號</span><span class="v">${esc(username)}</span></div><div class="row"><span class="k">密碼</span><span class="v">${esc(password)}</span></div></div>
<div class="box"><b>負責的投保單位</b><div style="font-size:14px;margin-top:6px">${(units || []).map(esc).join('、') || '（尚未指定）'}</div></div>
<div class="box"><b>使用方式</b><ol><li>在瀏覽器輸入上方網址，用帳號密碼登入。</li><li>選年度，勾選要的投保單位／月份，可列印（存 PDF）或下載 CSV。</li><li>「勞保 e化網檔案」可下載我們上傳的原始檔。</li><li>只會出現營運部主管已確認鎖定的月份。</li><li>「扣繳憑單」區可依投保單位上傳每年度的扣繳憑單。</li></ol></div>
<div class="note">此文件含登入密碼，請妥善保管，勿轉傳。有問題請聯絡樂活眼鏡營運部。</div>
<script>setTimeout(function(){window.print()},400)</script></body></html>`);
  w.document.close();
}

function UnitPicker({ units, value, onChange }) {
  const set = new Set(value || []);
  const extra = (value || []).filter((u) => !units.some((x) => x.name === u));
  return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
    {[...units.map((u) => u.name), ...extra].map((n) => { const u = units.find((x) => x.name === n); return <label key={n} style={{ fontSize: 12, border: `1px solid ${set.has(n) ? C.primary : C.border}`, background: set.has(n) ? '#f5f0ea' : '#fff', borderRadius: 6, padding: '4px 8px', cursor: 'pointer' }}>
      <input type="checkbox" checked={set.has(n)} onChange={(e) => { const s = new Set(set); if (e.target.checked) s.add(n); else s.delete(n); onChange([...s]); }} style={{ marginRight: 4 }} />{n}{u && u.cert_no ? <span style={{ color: C.muted }}>（{u.cert_no}）</span> : null}</label>; })}
    {!units.length && <span style={{ fontSize: 12, color: C.muted }}>讀取投保單位中…</span>}
  </div>;
}

const empty = { name: '', tax_id: '', contact_name: '', contact_phone: '', contact_email: '', notes: '', insure_units: [], username: '', password: '' };
function Field({ label, children, wide }) { return <label style={{ fontSize: 12, color: C.muted, gridColumn: wide ? '1 / -1' : undefined }}>{label}<br />{children}</label>; }

function Form({ init, units, onSave, onCancel, creating }) {
  const [f, setF] = useState(init); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => { setBusy(true); setMsg(''); try { await onSave(f); } catch (e) { setMsg('⚠ ' + (e.message || '失敗')); } finally { setBusy(false); } };
  return <div>
    <div style={card}><b>① 基本資料</b>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 8, marginTop: 8 }}>
        <Field label="事務所名稱 *"><input value={f.name} onChange={set('name')} style={input} /></Field>
        <Field label="統一編號"><input value={f.tax_id || ''} onChange={set('tax_id')} style={input} /></Field>
        <Field label="聯絡人（會計師）"><input value={f.contact_name || ''} onChange={set('contact_name')} style={input} /></Field>
        <Field label="電話"><input value={f.contact_phone || ''} onChange={set('contact_phone')} style={input} /></Field>
        <Field label="Email"><input value={f.contact_email || ''} onChange={set('contact_email')} style={input} /></Field>
        <Field label="備註" wide><input value={f.notes || ''} onChange={set('notes')} style={input} /></Field>
      </div></div>
    <div style={card}><b>② 負責的投保單位</b><div style={{ fontSize: 12, color: C.muted }}>會計師只看得到勾選的投保單位（人資系統的投保單位名稱）</div>
      <UnitPicker units={units} value={f.insure_units} onChange={(v) => setF({ ...f, insure_units: v })} /></div>
    {creating && <div style={card}><b>③ 會計師入口登入帳號</b>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 8, marginTop: 8 }}>
        <Field label="帳號（英數字）"><input value={f.username} onChange={set('username')} autoComplete="off" style={input} /></Field>
        <Field label="密碼（至少 8 碼）"><input value={f.password} onChange={set('password')} autoComplete="new-password" style={input} /></Field>
      </div><div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>登入網址：{ACCOUNTANT_LOGIN}</div></div>}
    <button style={btn(C.primary)} disabled={busy} onClick={save}>{busy ? '儲存中…' : creating ? '建立會計事務所' : '儲存'}</button>
    {onCancel && <button style={{ ...ghost, marginLeft: 8 }} onClick={onCancel}>取消</button>}
    {msg && <span style={{ marginLeft: 10, color: C.danger, fontSize: 13 }}>{msg}</span>}
  </div>;
}

function AccountCard({ firm, reload }) {
  const a = (firm.accounts || [])[0];
  const [u, setU] = useState(a ? a.username : ''); const [p, setP] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { setU(a ? a.username : ''); setP(''); setMsg(''); }, [firm.id]);
  const save = async (extra) => { setBusy(true); setMsg(''); try { await accountingFirmsApi.account(firm.id, { username: u, password: p || undefined, ...(extra || {}) }); if (p) printCredentials({ name: firm.name, username: u, password: p, units: firm.insure_units }); setP(''); setMsg('✅ 已更新'); await reload(); } catch (e) { setMsg('⚠ ' + (e.message || '失敗')); } finally { setBusy(false); } };
  return <div style={card}><b>會計師入口帳號</b>{a && <span style={{ fontSize: 12, color: C.muted, marginLeft: 8 }}>{a.is_active ? '啟用中' : '已停用'}・最後登入 {dt(a.last_login_at) || '還沒登入過'}</span>}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 8, marginTop: 8 }}>
      <Field label="帳號"><input value={u} onChange={(e) => setU(e.target.value)} autoComplete="off" style={input} /></Field>
      <Field label={a ? '新密碼（空白＝不改）' : '密碼（至少 8 碼）'}><input value={p} onChange={(e) => setP(e.target.value)} autoComplete="new-password" style={input} /></Field>
    </div>
    <div style={{ marginTop: 8 }}>
      <button style={btn(C.primary)} disabled={busy} onClick={() => save()}>{a ? '更新帳號／密碼' : '建立帳號'}</button>
      {a && <button style={{ ...ghost, marginLeft: 8 }} disabled={busy} onClick={() => save({ is_active: !a.is_active })}>{a.is_active ? '停用帳號' : '重新啟用'}</button>}
      {msg && <span style={{ marginLeft: 10, fontSize: 13 }}>{msg}</span>}
    </div>
    <div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>登入網址：{ACCOUNTANT_LOGIN}　改密碼時會自動跳出列印頁（密碼只有當下看得到）</div>
  </div>;
}

function Logs({ id }) {
  const [rows, setRows] = useState(null);
  useEffect(() => { setRows(null); accountingFirmsApi.logs(id).then((r) => setRows(r.data || [])).catch(() => setRows([])); }, [id]);
  return <div style={card}><b>會計師使用紀錄</b>
    {rows == null ? <div style={{ fontSize: 12, color: C.muted }}>讀取中…</div> : !rows.length ? <div style={{ fontSize: 12, color: C.muted }}>還沒有紀錄</div>
      : <div style={{ fontSize: 12, marginTop: 6, maxHeight: 220, overflowY: 'auto' }}>{rows.map((r) => <div key={r.id}>{dt(r.at)}　{ACT[r.action] || r.action}{r.target ? `　${r.target}` : ''}</div>)}</div>}
  </div>;
}

export default function AccountingFirms({ autoCreate }) {
  const [list, setList] = useState([]); const [units, setUnits] = useState([]); const [sel, setSel] = useState(null);
  const [creating, setCreating] = useState(!!autoCreate); const [created, setCreated] = useState(null); const [err, setErr] = useState('');
  const load = useCallback(async () => { setErr(''); try { const r = await accountingFirmsApi.list(); setList(r.data || []); } catch (e) { setErr(e.message || '讀取失敗'); } }, []);
  useEffect(() => { load(); accountingFirmsApi.units().then((r) => setUnits(r.data || [])).catch((e) => setErr(`讀不到人資系統的投保單位：${e.message || ''}`)); }, [load]);
  const cur = list.find((f) => f.id === sel);
  return <div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
      <div style={{ fontSize: 13, color: C.muted, flex: 1 }}>會計師用 <b>{ACCOUNTANT_LOGIN}</b> 登入，只看得到負責的投保單位、營運部主管已確認鎖定的工資清冊，以及人資上傳的勞保 e化網檔案。</div>
      <button style={btn(C.primary)} onClick={() => { setCreating(true); setSel(null); setCreated(null); }}>＋ 新增會計事務所</button>
    </div>
    {err && <div style={{ ...card, color: C.danger }}>⚠ {err}</div>}
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 360px) 1fr', gap: 14, alignItems: 'start' }}>
      <div style={card}>
        {list.map((f) => <div key={f.id} onClick={() => { setSel(f.id); setCreating(false); setCreated(null); }} style={{ padding: '10px 8px', borderRadius: 8, cursor: 'pointer', background: sel === f.id ? '#f5f0ea' : 'transparent', borderBottom: `1px solid ${C.border}`, opacity: f.is_active ? 1 : 0.5 }}>
          <b>{f.name}</b>{!f.is_active && <span style={{ fontSize: 11, marginLeft: 6 }}>停用</span>}
          <div style={{ fontSize: 12, color: C.muted }}>{(f.accounts || [])[0] ? `帳號 ${f.accounts[0].username}` : <span style={{ color: C.danger }}>沒有登入帳號</span>}・{(f.insure_units || []).length} 個投保單位</div>
        </div>)}
        {!list.length && <div style={{ color: C.muted, fontSize: 13 }}>還沒有會計事務所</div>}
      </div>
      <div>
        {created ? <div style={{ ...card, borderColor: C.ok }}>
          <b style={{ fontSize: 16 }}>✅ 會計事務所「{created.name}」已建立</b>
          <div style={{ fontSize: 13, color: C.muted, margin: '6px 0 12px' }}>密碼只有現在看得到，請現在列印或抄下來給會計師。</div>
          <div style={{ fontSize: 14, lineHeight: 1.9 }}>登入網址：{ACCOUNTANT_LOGIN}<br />帳號：<b>{created.username}</b><br />密碼：<b>{created.password}</b></div>
          <div style={{ marginTop: 12 }}><button style={btn(C.primary)} onClick={() => printCredentials(created)}>🖨️ 列印帳號密碼＋登入網址</button><button style={{ ...ghost, marginLeft: 8 }} onClick={() => { setSel(created.id); setCreated(null); }}>完成</button></div>
        </div>
          : creating ? <Form creating init={empty} units={units} onCancel={() => setCreating(false)} onSave={async (f) => { const r = await accountingFirmsApi.create(f); await load(); setCreating(false); if (f.username && f.password) setCreated({ id: r.data.id, name: f.name, username: f.username, password: f.password, units: f.insure_units }); else setSel(r.data.id); }} />
          : cur ? <div>
            <Form key={cur.id} init={{ ...cur }} units={units} onSave={async (f) => { await accountingFirmsApi.update(cur.id, f); await load(); alert('已儲存'); }} />
            <div style={{ marginTop: 12 }}><AccountCard firm={cur} reload={load} /></div>
            <div style={card}><button style={ghost} onClick={async () => { await accountingFirmsApi.update(cur.id, { is_active: !cur.is_active }); await load(); }}>{cur.is_active ? '停用這家事務所' : '重新啟用'}</button></div>
            <Logs id={cur.id} />
          </div>
          : <div style={{ ...card, color: C.muted }}>點左邊一家事務所修改，或按「＋ 新增會計事務所」</div>}
      </div>
    </div>
  </div>;
}
