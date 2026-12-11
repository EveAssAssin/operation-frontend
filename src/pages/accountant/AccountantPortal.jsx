// pages/accountant/AccountantPortal.jsx —— 會計師入口（2026-12-11 Louis；後端 routes/accountant.js）
//   /accountant/login 登入（帳密在「廠商管理 → 會計事務所」建立）→ /accountant：
//   選年度 → 列出負責的投保單位 × 月份（只有營運部主管已確認鎖定的）→ 勾選後列印（存 PDF）或下載 CSV；
//   下面列出人資上傳的勞保 e化網檔案，可直接下載。
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { accountantApi } from '../../services/api';

const C = { primary: '#50422d', bg: '#faf8f5', border: '#e0d5c8', muted: '#8a7a66', ok: '#2d6a4f', danger: '#c53030' };
const card = { background: '#fff', border: `1px solid ${C.border}`, borderRadius: 10, padding: 16, marginBottom: 14 };
const btn = (bg, fg) => ({ border: 'none', borderRadius: 6, padding: '8px 16px', fontSize: 14, cursor: 'pointer', fontWeight: 600, background: bg, color: fg || '#fff' });
const ghost = btn('#edf2f7', '#4a5568');
const input = { border: '1px solid #cbd5e0', borderRadius: 6, padding: '10px 12px', fontSize: 15, width: '100%', boxSizing: 'border-box' };
const fmt = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('en-US'));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dt = (s) => (s ? new Date(s).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }).slice(0, 16) : '');
const kb = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// 版面照勞保局 e化服務系統「投保單位被保險人名冊」（跟人資系統工資清冊同一套）
function pageHtml(pg, i, n, printedAt) {
  const rows = pg.rows.map((r) => `<tr><td class="c">${r.seq}</td><td>${esc(r.name)}</td><td class="c">${esc(r.id_no)}</td><td class="c">${esc(r.birthday)}</td><td class="n">${fmt(r.labor_salary)}</td><td class="n">${fmt(r.occ_salary)}</td><td class="c">${esc(r.change_type)}</td><td class="c">${esc(r.change_date)}</td><td class="sp">${esc(r.special)}${r.days && r.days < 30 ? `<br>（當月 ${r.days} 天）` : ''}</td><td class="n">${fmt(r.fee_personal)}</td><td class="n">${fmt(r.fee_unit)}</td><td class="n">${fmt(r.arrears_salary)}</td></tr>`).join('');
  return `<section class="pg"><div class="top"><span>樂活眼鏡 工資清冊（${esc(pg.locked_by_name || '')} ${esc(dt(pg.locked_at))} 確認）</span><span>第 ${i + 1} 頁，共 ${n} 頁<br>列印日期：${esc(printedAt)}</span></div>
  <h1>投保單位被保險人名冊</h1>
  <div class="meta"><div><b>保險證號：</b>${esc(pg.cert_no)}</div><div><b>保費年月：</b>${esc(pg.ym_roc)}</div></div>
  <div class="meta"><div><b>單位名稱：</b>${esc(pg.unit)}</div><div><b>經辦人：</b>${esc(pg.handler || '')}</div></div>
  <table><thead><tr><th rowspan="2">序號</th><th rowspan="2">姓　名</th><th rowspan="2">身分證號</th><th rowspan="2">出生<br>日期</th><th rowspan="2">勞保<br>投保<br>薪資</th><th rowspan="2">災保<br>投保<br>薪資</th><th rowspan="2">最近<br>異動<br>別</th><th rowspan="2">最近<br>異動<br>日期</th><th rowspan="2">特殊<br>身分別</th><th colspan="2">保費</th><th rowspan="2">墊償<br>提繳<br>薪資</th></tr><tr><th>個人<br>負擔</th><th>單位<br>負擔</th></tr></thead>
  <tbody>${rows}<tr class="sum"><td colspan="9" class="c">合計 ${pg.total.count} 人</td><td class="n">${fmt(pg.total.fee_personal)}</td><td class="n">${fmt(pg.total.fee_unit)}</td><td></td></tr></tbody></table></section>`;
}
function printPages(pages) {
  const now = new Date(Date.now() + 8 * 3600e3); const p2 = (x) => String(x).padStart(2, '0');
  const printedAt = `民國 ${now.getUTCFullYear() - 1911} 年 ${p2(now.getUTCMonth() + 1)} 月 ${p2(now.getUTCDate())} 日 ${p2(now.getUTCHours())} 時 ${p2(now.getUTCMinutes())} 分`;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>工資清冊</title><style>
  @page { size: A4 portrait; margin: 12mm 10mm; } body { font-family: "PMingLiU","Noto Serif TC","Songti TC",serif; color:#111; margin:0; font-size:12px; }
  .pg { page-break-after: always; padding: 4px 0; } .pg:last-child { page-break-after: auto; }
  .top { display:flex; justify-content:space-between; font-size:11px; color:#333; } .top span:last-child { text-align:right; }
  h1 { text-align:center; font-size:18px; margin:10px 0 8px; letter-spacing:2px; } .meta { display:flex; justify-content:space-between; margin:2px 6px; font-size:13px; }
  table { width:100%; border-collapse:collapse; margin-top:6px; } th, td { border:1px solid #111; padding:4px 3px; } th { font-weight:normal; font-size:12px; line-height:1.25; }
  td.c { text-align:center; } td.n { text-align:right; white-space:nowrap; } td.sp { font-size:10.5px; width:70px; } tr.sum td { font-weight:bold; }
  </style></head><body>${pages.map((pg, i) => pageHtml(pg, i, pages.length, printedAt)).join('')}</body></html>`;
  const w = window.open('', '_blank'); if (!w) { alert('瀏覽器擋了新視窗，請允許彈出視窗'); return; }
  w.document.write(html); w.document.close(); setTimeout(() => w.print(), 400);
}
function downloadCsv(pages) {
  const head = ['保費年月', '投保單位', '保險證號', '經辦人', '序號', '姓名', '身分證號', '出生日期', '勞保投保薪資', '災保投保薪資', '最近異動別', '最近異動日期', '特殊身分別', '個人負擔', '單位負擔', '墊償提繳薪資'];
  const lines = [head];
  for (const pg of pages) for (const r of pg.rows) lines.push([pg.ym_roc, pg.unit, pg.cert_no, pg.handler, r.seq, r.name, r.id_no, r.birthday, r.labor_salary, r.occ_salary, r.change_type, r.change_date, r.special, r.fee_personal, r.fee_unit, r.arrears_salary]);
  const csv = '﻿' + lines.map((l) => l.map((c) => `"${String(c == null ? '' : c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `工資清冊_${pages.length === 1 ? `${pages[0].unit}_${pages[0].ym}` : `${pages.length}頁`}.csv`; document.body.appendChild(a); a.click(); a.remove();
}

export function AccountantLogin() {
  const nav = useNavigate();
  const [u, setU] = useState(''); const [p, setP] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (localStorage.getItem('accountant_token')) nav('/accountant', { replace: true }); }, [nav]);
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await accountantApi.login(u.trim(), p); localStorage.setItem('accountant_token', r.data.token); nav('/accountant', { replace: true }); }
    catch (x) { setErr(x.message || '登入失敗'); } finally { setBusy(false); }
  };
  return <div style={{ minHeight: '100vh', background: C.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: '"Noto Sans TC",system-ui,sans-serif', padding: 16 }}>
    <form onSubmit={go} style={{ ...card, width: 360, padding: 28 }}>
      <div style={{ fontSize: 20, fontWeight: 800, color: C.primary }}>樂活眼鏡 會計師入口</div>
      <div style={{ fontSize: 13, color: C.muted, margin: '4px 0 20px' }}>工資清冊與勞保 e化網檔案</div>
      <label style={{ fontSize: 13, color: C.muted }}>帳號</label><input value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" style={{ ...input, margin: '4px 0 12px' }} />
      <label style={{ fontSize: 13, color: C.muted }}>密碼</label><input type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" style={{ ...input, margin: '4px 0 16px' }} />
      <button type="submit" disabled={busy || !u || !p} style={{ ...btn(C.primary), width: '100%', padding: 12, fontSize: 15 }}>{busy ? '登入中…' : '登入'}</button>
      {err && <div style={{ color: C.danger, fontSize: 13, marginTop: 10 }}>⚠ {err}</div>}
      <div style={{ fontSize: 12, color: C.muted, marginTop: 16 }}>帳號密碼由樂活眼鏡營運部提供；忘記密碼請聯絡營運部。</div>
    </form>
  </div>;
}

const readFile = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('讀檔失敗')); r.readAsDataURL(f); });

// 扣繳憑單：每個投保單位每年一份，重新上傳＝取代舊的（2026-12-11 Louis）
function Withholding({ units, year }) {
  const [rows, setRows] = useState(null); const [busy, setBusy] = useState('');
  const thisYear = new Date().getFullYear();
  const load = () => accountantApi.whList(year).then((r) => setRows(r.data || [])).catch(() => setRows([]));
  useEffect(() => { setRows(null); load(); }, [year]);
  const up = (unit) => {
    const el = document.createElement('input'); el.type = 'file'; el.accept = '.pdf,.xls,.xlsx,.csv,.jpg,.jpeg,.png,.zip';
    el.onchange = async () => {
      const f = el.files && el.files[0]; if (!f) return;
      if (f.size > 10 * 1024 * 1024) return alert('檔案太大（10MB 以內；多個檔可以壓成 ZIP）');
      const cur = (rows || []).find((w) => w.unit === unit);
      if (cur && !window.confirm(`「${unit}」${year - 1911} 年度已經有一份（${cur.file_name}），要用新檔取代嗎？`)) return;
      setBusy(unit);
      try { await accountantApi.whUpload({ unit, year, file: { name: f.name, data: await readFile(f) } }); await load(); alert('已上傳'); }
      catch (e) { alert(e.message || '上傳失敗'); } finally { setBusy(''); }
    };
    el.click();
  };
  return <div style={card}>
    <b>扣繳憑單上傳</b><span style={{ fontSize: 12, color: C.muted, marginLeft: 8 }}>{year - 1911} 年度・每個投保單位一份（PDF／Excel／圖片／ZIP，10MB 以內），重新上傳會取代舊的</span>
    {year > thisYear ? null : !units.length ? <div style={{ color: C.muted, fontSize: 13, marginTop: 6 }}>還沒有指定負責的投保單位</div> :
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginTop: 8 }}><tbody>
        {units.map((u) => { const w = (rows || []).find((x) => x.unit === u); return <tr key={u} style={{ borderTop: `1px solid ${C.border}` }}>
          <td style={{ padding: 6, whiteSpace: 'nowrap' }}>{u}</td>
          <td style={{ padding: 6 }}>{rows == null ? '…' : w ? <span>✅ {w.file_name} <span style={{ color: C.muted }}>（{dt(w.created_at)}{w.uploaded_by ? `・${w.uploaded_by}` : ''}）</span></span> : <span style={{ color: C.muted }}>還沒上傳</span>}</td>
          <td style={{ padding: 6, textAlign: 'right', whiteSpace: 'nowrap' }}>
            {w && <button style={{ ...ghost, marginRight: 6 }} onClick={async () => { try { const r = await accountantApi.whUrl(w.id); window.open(r.data.url, '_blank'); } catch (e) { alert(e.message || '下載失敗'); } }}>下載</button>}
            <button style={btn(C.primary)} disabled={!!busy} onClick={() => up(u)}>{busy === u ? '上傳中…' : w ? '重新上傳' : '⬆ 上傳'}</button>
          </td></tr>; })}
      </tbody></table>}
  </div>;
}

export default function AccountantPortal() {
  const nav = useNavigate();
  const [me, setMe] = useState(null); const [year, setYear] = useState(new Date().getFullYear());
  const [d, setD] = useState(null); const [pick, setPick] = useState(new Set()); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { if (!localStorage.getItem('accountant_token')) { nav('/accountant/login', { replace: true }); return; } accountantApi.me().then((r) => setMe(r.data)).catch(() => {}); }, [nav]);
  useEffect(() => { if (!me) return; setD(null); setPick(new Set()); setErr(''); accountantApi.locked(year).then((r) => setD(r.data)).catch((e) => setErr(e.message || '讀取失敗')); }, [me, year]);
  const byUnit = useMemo(() => { const m = {}; for (const r of (d && d.months) || []) (m[r.unit] = m[r.unit] || {})[r.ym] = r; return m; }, [d]);
  const units = (me && me.firm.insure_units) || [];
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
  const toggle = (k) => { const s = new Set(pick); if (s.has(k)) s.delete(k); else s.add(k); setPick(s); };
  const run = async (purpose) => {
    if (!pick.size) return alert('請先勾選要的月份');
    setBusy(true);
    try { const r = await accountantApi.roster([...pick], purpose); const pages = r.data.pages || []; if (!pages.length) return alert('沒有資料（可能剛被解鎖）'); if (purpose === 'print') printPages(pages); else downloadCsv(pages); }
    catch (e) { alert(e.message || '失敗'); } finally { setBusy(false); }
  };
  const logout = () => { localStorage.removeItem('accountant_token'); nav('/accountant/login', { replace: true }); };
  const years = Array.from({ length: 4 }, (_, i) => new Date().getFullYear() - i);
  return <div style={{ minHeight: '100vh', background: C.bg, fontFamily: '"Noto Sans TC",system-ui,sans-serif', padding: 20 }}>
    <div style={{ maxWidth: 1100, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: C.primary }}>樂活眼鏡 會計師入口</div>
        <div style={{ fontSize: 13, color: C.muted, flex: 1 }}>{me ? `${me.firm.name}・${me.username}` : ''}</div>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} style={{ ...input, width: 140, padding: 8 }}>{years.map((y) => <option key={y} value={y}>{y - 1911} 年（{y}）</option>)}</select>
        <button style={ghost} onClick={logout}>登出</button>
      </div>
      {err && <div style={{ ...card, color: C.danger }}>⚠ {err}</div>}
      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <b>工資清冊（已確認鎖定）</b><span style={{ fontSize: 12, color: C.muted, flex: 1 }}>勾選月份後列印或下載；灰色＝還沒確認</span>
          <button style={ghost} disabled={!d} onClick={() => setPick(new Set(((d && d.months) || []).map((r) => `${r.unit}|${r.ym}`)))}>全選</button>
          <button style={ghost} onClick={() => setPick(new Set())}>清除</button>
          <button style={btn(C.primary)} disabled={busy || !pick.size} onClick={() => run('print')}>🖨 列印／存 PDF（{pick.size}）</button>
          <button style={ghost} disabled={busy || !pick.size} onClick={() => run('csv')}>⬇ CSV</button>
        </div>
        {!d ? <div style={{ color: C.muted, fontSize: 13 }}>讀取中…</div> : !units.length ? <div style={{ color: C.muted, fontSize: 13 }}>還沒有指定負責的投保單位，請聯絡營運部。</div> :
          <div style={{ overflowX: 'auto' }}><table style={{ borderCollapse: 'collapse', fontSize: 13, minWidth: 900 }}><thead><tr><th style={{ textAlign: 'left', padding: 6 }}>投保單位</th>{months.map((m) => <th key={m} style={{ padding: 6 }}>{Number(m.slice(5))}月</th>)}</tr></thead><tbody>
            {units.map((u) => <tr key={u} style={{ borderTop: `1px solid ${C.border}` }}><td style={{ padding: 6, whiteSpace: 'nowrap' }}>{u}</td>
              {months.map((m) => { const r = byUnit[u] && byUnit[u][m]; const k = `${u}|${m}`; return <td key={m} style={{ textAlign: 'center', padding: 4 }}>
                {r ? <label title={`${r.count} 人・個人 ${fmt(r.fee_personal)}・單位 ${fmt(r.fee_unit)}・${r.locked_by_name || ''} ${dt(r.locked_at)} 確認`} style={{ cursor: 'pointer', display: 'inline-block', padding: '3px 6px', borderRadius: 6, background: pick.has(k) ? '#dcfce7' : '#f0fdf4', border: `1px solid ${pick.has(k) ? C.ok : '#bbf7d0'}` }}>
                  <input type="checkbox" checked={pick.has(k)} onChange={() => toggle(k)} style={{ marginRight: 3 }} />{r.count}人</label> : <span style={{ color: '#cbd5e0' }}>—</span>}
              </td>; })}</tr>)}
          </tbody></table></div>}
      </div>
      {me && <Withholding units={units} year={year} />}
      <div style={card}>
        <b>勞保 e化網檔案</b><span style={{ fontSize: 12, color: C.muted, marginLeft: 8 }}>人資上傳的原始檔（{year - 1911} 年）</span>
        {!d ? null : !(d.files || []).length ? <div style={{ color: C.muted, fontSize: 13, marginTop: 6 }}>這個年度還沒有檔案</div>
          : <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginTop: 8 }}><tbody>
            {d.files.map((f) => <tr key={f.id} style={{ borderTop: `1px solid ${C.border}` }}>
              <td style={{ padding: 6 }}>{f.unit}</td>
              <td style={{ padding: 6 }}>{(f.months || []).length ? f.months.map((x) => `${Number(x.slice(5))}月`).join('、') : f.ym ? `${Number(f.ym.slice(5))}月` : '整年'}</td>
              <td style={{ padding: 6 }}>{f.kind === 'roster' ? '📄' : '📎'} {f.file_name}</td>
              <td style={{ padding: 6, color: C.muted }}>{kb(f.size || 0)}・{dt(f.created_at)}</td>
              <td style={{ padding: 6, textAlign: 'right' }}><button style={ghost} onClick={async () => { try { const r = await accountantApi.fileUrl(f.id); window.open(r.data.url, '_blank'); } catch (e) { alert(e.message || '下載失敗'); } }}>下載</button></td>
            </tr>)}
          </tbody></table>}
      </div>
    </div>
  </div>;
}
