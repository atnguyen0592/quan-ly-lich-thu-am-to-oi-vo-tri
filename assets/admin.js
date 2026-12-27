'use strict';
const KHOA = 'lta_token';
let kho = null, sua = null; // sua: { id, dvlt: [{id, ten, daThu, doi, files}], subCu }

const goiAD = async (a, d) => {
  try { return await goi(a, { ...d, token: localStorage.getItem(KHOA) }); }
  catch (e) {
    if (e.ma === 'DANG_NHAP') { localStorage.removeItem(KHOA); if ($('sua').open) $('sua').close(); moDangNhap(e.message); }
    throw e;
  }
};

/* Đăng nhập */
function moDangNhap(loi = '') {
  $('quan-ly').hidden = $('dang-xuat').hidden = true;
  $('dang-nhap').hidden = false;
  $('form-email').hidden = false; $('form-ma').hidden = true;
  $('dn-loi').textContent = loi;
}
async function chay(nut, fn, loiEl) {
  nut.disabled = true; loiEl.textContent = '';
  try { await fn(); } catch (e) { loiEl.textContent = e.message; }
  nut.disabled = false;
}
$('form-email').onsubmit = e => {
  e.preventDefault();
  chay(e.submitter, async () => {
    await goi('guiMa', { email: $('email').value });
    $('form-email').hidden = true; $('form-ma').hidden = false; $('ma').value = ''; $('ma').focus();
  }, $('dn-loi'));
};
$('form-ma').onsubmit = e => {
  e.preventDefault();
  chay(e.submitter, async () => {
    const { token } = await goi('xacNhanMa', { email: $('email').value, ma: $('ma').value });
    localStorage.setItem(KHOA, token);
    await tai();
  }, $('dn-loi'));
};
$('doi-email').onclick = () => moDangNhap();
$('dang-xuat').onclick = async () => { await goiAD('dangXuat').catch(() => {}); localStorage.removeItem(KHOA); moDangNhap(); };

/* Danh sách */
async function tai() {
  kho = await goiAD('adminList');
  sapXep(kho.lich);
  $('dang-nhap').hidden = true; $('quan-ly').hidden = $('dang-xuat').hidden = false;
  $('l-sheet').href = kho.sheetUrl; $('l-folder').href = kho.folderUrl;
  veGitHub(); ve();
}
function veGitHub() {
  const g = kho.github;
  $('sao-luu').hidden = !g.bat;
  $('gh').textContent = !g.bat ? 'GitHub: chưa liên kết. Xem mục "Sao lưu GitHub" trong README.'
    : g.loi ? g.loi : `GitHub: ${g.repo}, ${g.lanCuoi ? 'sao lưu lần cuối ' + lucVN(g.lanCuoi) : 'chưa sao lưu lần nào'}. Tự sao lưu mỗi giờ khi có thay đổi.`;
  $('gh').className = g.loi ? 'loi' : 'mo';
}
function ve() {
  const q = $('tim').value.trim().toLowerCase(), tt = $('f-tt').value;
  const ds = kho.lich.filter(l => (!tt || l.tienTrinh === tt) &&
    (!q || [l.phim, 'tập ' + l.tap, ...l.dvlt.map(d => d.ten)].join('\n').toLowerCase().includes(q)));
  if (!ds.length) {
    $('bang').innerHTML = `<div class="rong-tuech" style="margin-top:20px">${kho.lich.length ? 'Không có tập nào khớp.' : 'Chưa có tập nào. Bấm "Thêm tập" để bắt đầu.'}</div>`;
    return;
  }
  $('bang').innerHTML = '<table><thead><tr><th>Phim</th><th>Tập</th><th>File sub</th><th>Tiến trình</th><th>Hạn chót</th><th>DVLT và file thu</th><th></th></tr></thead>' +
    ds.map(l => `<tbody><tr><td class="phim">${esc(l.phim)}</td><td class="tap" data-c="Tập">${esc(l.tap)}</td><td data-c="File sub">${subHTML(l)}</td><td>${ttHTML(l)}</td>
      <td ${l.hanChot ? 'data-c="Hạn chót"' : ''}>${hanHTML(l)}</td>
      <td>${l.dvlt.map(d => `<div class="dv"><span class="cham ${d.daThu ? 'roi' : ''}"></span><span>${esc(d.ten)} <span class="trang-thai">${d.daThu ? 'đã thu' : 'chưa thu'}</span>${d.files.map(f => ` <a class="phu-chu" href="${linkAnToan(f.link)}" target="_blank" rel="noopener noreferrer">${esc(f.tenFile)}</a>`).join('')}</span></div>`).join('') || '<span class="mo">Chưa phân công</span>'}</td>
      <td><button class="nut phu nho" data-sua="${esc(l.id)}" aria-label="Sửa ${esc(l.phim)} tập ${esc(l.tap)}">Sửa</button></td></tr></tbody>`).join('') + '</table>';
}
$('tim').oninput = $('f-tt').onchange = () => ve();
$('bang').onclick = e => { const id = e.target.closest('[data-sua]')?.dataset.sua; if (id) moSua(kho.lich.find(l => l.id === id)); };
$('them').onclick = () => moSua(null);

/* Form thêm / sửa */
function moSua(l) {
  sua = { id: l?.id, subCu: l && { link: l.subLink, ten: l.subTen }, dvlt: (l?.dvlt || []).map(d => ({ ...d, files: [...d.files] })) };
  $('sua-td').textContent = l ? `Sửa ${l.phim} tập ${l.tap}` : 'Thêm tập';
  $('s-phim').value = l?.phim || ''; $('s-tap').value = l?.tap || '';
  $('s-sub').value = l?.subLink || ''; $('s-subfile').value = ''; $('s-ten').value = '';
  $('s-tt').value = l?.tienTrinh || 'thu'; $('s-ngay').value = l?.ngayDang || ''; $('s-han').value = l?.hanChot || '';
  $('ds-phim').innerHTML = duyNhat(kho.lich.map(x => x.phim)).map(x => `<option value="${esc(x)}">`).join('');
  $('ds-dvlt').innerHTML = duyNhat(kho.lich.flatMap(x => x.dvlt.map(d => d.ten))).map(x => `<option value="${esc(x)}">`).join('');
  $('s-xoa').hidden = !l; $('s-loi').textContent = '';
  tienDo(null); hienNgay(); veDvlt();
  $('sua').showModal();
}
function hienNgay() {
  const x = $('s-tt').value === 'xong';
  $('o-ngay').hidden = !x; $('s-ngay').required = x;
  if (x && !$('s-ngay').value) $('s-ngay').value = homNay();
}
$('s-tt').onchange = hienNgay;
function veDvlt() {
  $('s-dvlt').innerHTML = sua.dvlt.map((d, i) => `<li><div class="dong"><b>${esc(d.ten)}</b><label><input type="checkbox" data-thu="${i}" ${d.daThu ? 'checked' : ''}> Đã thu</label><button type="button" class="chu-nut" data-bo="${i}" aria-label="Bỏ ${esc(d.ten)}">Bỏ</button></div>
    ${d.files.length ? `<ul class="files">${d.files.map(f => `<li><a href="${linkAnToan(f.link)}" target="_blank" rel="noopener noreferrer">${esc(f.tenFile)}</a><button type="button" class="chu-nut" data-xf="${esc(f.id)}" aria-label="Xóa file ${esc(f.tenFile)}">Xóa file</button></li>`).join('')}</ul>` : ''}</li>`).join('');
}
$('s-dvlt').onchange = e => { const d = sua.dvlt[e.target.dataset.thu]; if (d) { d.daThu = e.target.checked; d.doi = true; } };
$('s-dvlt').onclick = async e => {
  const { bo, xf } = e.target.dataset;
  if (bo !== undefined) {
    const d = sua.dvlt[bo];
    if (d.files.length && !confirm(`Bỏ ${d.ten} khỏi tập này? Danh sách file đã nộp sẽ mất khỏi lịch, file trên Drive vẫn còn.`)) return;
    sua.dvlt.splice(bo, 1); veDvlt();
  } else if (xf && confirm('Xóa file thu này? File đã upload sẽ vào thùng rác Drive.')) {
    e.target.disabled = true;
    try {
      await goiAD('xoaFileThu', { id: xf });
      sua.dvlt.forEach(d => d.files = d.files.filter(f => f.id !== xf));
      veDvlt(); tai().catch(() => {});
    } catch (er) { $('s-loi').textContent = er.message; e.target.disabled = false; }
  }
};
function themDvlt() {
  $('s-ten').value.split(',').map(x => x.trim()).filter(Boolean).forEach(ten => {
    if (!sua.dvlt.some(d => d.ten.toLowerCase() === ten.toLowerCase())) sua.dvlt.push({ ten, daThu: false, files: [] });
  });
  $('s-ten').value = ''; veDvlt();
}
$('s-them').onclick = () => { themDvlt(); $('s-ten').focus(); };
$('s-ten').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); themDvlt(); } };
$('s-huy').onclick = () => $('sua').close();
$('sua').addEventListener('cancel', e => { if (window.dangGui) e.preventDefault(); });

function khoaForm(b) {
  window.dangGui = b;
  ['s-luu', 's-huy', 's-xoa'].forEach(i => $(i).disabled = b);
  $('s-luu').textContent = b ? 'Đang lưu…' : 'Lưu';
  if (b) $('s-loi').textContent = '';
}
$('form-sua').onsubmit = async e => {
  e.preventDefault();
  if (window.dangGui) return;
  themDvlt(); // tên đang gõ dở mà chưa bấm Thêm
  khoaForm(true);
  try {
    const f = $('s-subfile').files[0];
    if (f) {
      const kq = await taiLen(f, { kind: 'sub', token: localStorage.getItem(KHOA) }, tienDo);
      sua.subCu = { link: kq.link, ten: kq.ten };
      $('s-sub').value = kq.link; $('s-subfile').value = '';
    }
    const link = $('s-sub').value.trim();
    await goiAD('luu', { lich: {
      id: sua.id, phim: $('s-phim').value, tap: $('s-tap').value, subLink: link,
      subTen: sua.subCu?.link === link ? sua.subCu.ten : '',
      tienTrinh: $('s-tt').value, ngayDang: $('s-ngay').value, hanChot: $('s-han').value,
      dvlt: sua.dvlt.map(d => ({ id: d.id, ten: d.ten, daThu: d.doi ? d.daThu : undefined })),
    } });
    $('sua').close(); baoTin('Đã lưu.');
    tai().catch(er => baoTin(er.message));
  } catch (er) { $('s-loi').textContent = er.message; tienDo(null); }
  khoaForm(false);
};
$('s-xoa').onclick = async () => {
  if (!confirm('Xóa tập này khỏi lịch? File trên Drive vẫn được giữ.')) return;
  khoaForm(true);
  try { await goiAD('xoa', { id: sua.id }); $('sua').close(); baoTin('Đã xóa.'); tai().catch(er => baoTin(er.message)); }
  catch (er) { $('s-loi').textContent = er.message; }
  khoaForm(false);
};
$('sao-luu').onclick = async () => {
  $('sao-luu').disabled = true;
  try { await goiAD('saoLuu'); baoTin('Đã sao lưu lên GitHub.'); } catch (e) { baoTin(e.message); }
  await tai().catch(() => {});
  $('sao-luu').disabled = false;
};

doiSelect($('f-tt'), Object.entries(TT));
$('s-tt').innerHTML = Object.entries(TT).map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
if (localStorage.getItem(KHOA)) tai().catch(e => moDangNhap(e.message)); else moDangNhap();
