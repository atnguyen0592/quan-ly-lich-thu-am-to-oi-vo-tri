'use strict';
let lich = [], dangNop = null;
const LOC = ['f-dvlt', 'f-phim', 'f-tap', 'f-tt', 'f-sub', 'f-thu', 'f-han'];

async function tai() {
  try {
    lich = sapXep(await goi('list'));
    napLoc(); ve();
  } catch (e) {
    $('tom-tat').textContent = '';
    $('bang').innerHTML = `<div class="rong-tuech"><p>${esc(e.message)}</p><button class="nut phu" id="lai">Tải lại</button></div>`;
    $('lai').onclick = () => { $('bang').innerHTML = '<p class="mo">Đang tải lịch…</p>'; tai(); };
  }
}

function napLoc() {
  const cap = ds => duyNhat(ds).map(x => [x, x]);
  doiSelect($('f-dvlt'), cap(lich.flatMap(l => l.dvlt.map(d => d.ten))), 'Tất cả DVLT');
  doiSelect($('f-phim'), cap(lich.map(l => l.phim)));
  napTap();
  doiSelect($('f-tt'), Object.entries(TT));
  $('o-han').hidden = !lich.some(l => l.hanChot);
}
function napTap() {
  const p = $('f-phim').value;
  doiSelect($('f-tap'), duyNhat(lich.filter(l => !p || l.phim === p).map(l => l.tap)).map(x => [x, 'Tập ' + x]));
}

function loc() {
  const [dv, phim, tap, tt, sub, thu, han] = LOC.map(i => $(i).value);
  return lich.map(l => {
    if (phim && l.phim !== phim || tap && l.tap !== tap || tt && l.tienTrinh !== tt) return null;
    if (sub && !!l.subLink !== (sub === '1')) return null;
    if (han) {
      if (!l.hanChot) return null;
      const n = conNgay(l.hanChot);
      if (han !== 'co' && l.tienTrinh === 'xong') return null;
      if (han === 'tre' && n >= 0 || han === '7' && (n < 0 || n > 7)) return null;
    }
    const hien = l.dvlt.filter(d => (!dv || d.ten === dv) && (!thu || d.daThu === (thu === '1')));
    return (dv || thu) && !hien.length ? null : { l, hien };
  }).filter(Boolean);
}

function ve() {
  const ds = loc(), coHan = ds.some(x => x.l.hanChot);
  const chua = ds.reduce((n, x) => n + (x.l.tienTrinh === 'thu' ? x.hien.filter(d => !d.daThu).length : 0), 0);
  $('xoa-loc').hidden = !LOC.some(i => $(i).value);
  $('tom-tat').textContent = ds.length ? `${ds.length} tập, ${chua} lượt thu còn thiếu` : '';
  if (!ds.length) {
    $('bang').innerHTML = `<div class="rong-tuech">${lich.length ? 'Không có tập nào khớp bộ lọc.' : 'Chưa có lịch thu âm nào.'}</div>`;
    return;
  }
  $('bang').innerHTML = `<table><thead><tr><th>Phim</th><th>Tập</th><th>File sub</th><th>Tiến trình</th>${coHan ? '<th>Hạn chót</th>' : ''}<th>DVLT</th><th>File thu</th></tr></thead>` +
    ds.map(({ l, hien }) => {
      const r = `rowspan="${hien.length || 1}"`;
      const dau = `<td class="phim" ${r}>${esc(l.phim)}</td><td class="tap" data-c="Tập" ${r}>${esc(l.tap)}</td><td data-c="File sub" ${r}>${subHTML(l)}</td><td ${r}>${ttHTML(l)}</td>${coHan ? `<td ${l.hanChot ? 'data-c="Hạn chót"' : ''} ${r}>${hanHTML(l)}</td>` : ''}`;
      const dong = hien.map(d => `<td class="o-dv"><div class="dv"><span class="cham ${d.daThu ? 'roi' : ''}"></span><span>${esc(d.ten)} <span class="trang-thai">${d.daThu ? 'đã thu' : 'chưa thu'}</span></span></div></td>
        <td><div class="o-nop"><ul>${d.files.map(f => `<li>${esc(f.tenFile)} <span class="phu-chu">Nộp ${esc(lucVN(f.thoiGian))}</span></li>`).join('') || '<li class="mo">Chưa có file</li>'}</ul>
        ${l.tienTrinh === 'xong' ? '' : `<button class="nut nho ${d.daThu ? 'phu' : ''}" data-nop="${esc(d.id)}" aria-label="Nộp file cho ${esc(d.ten)}, ${esc(l.phim)} tập ${esc(l.tap)}">${d.files.length ? 'Nộp thêm' : 'Nộp file'}</button>`}</div></td>`);
      if (!dong.length) dong.push('<td class="mo" colspan="2">Chưa phân công DVLT</td>');
      return '<tbody>' + dong.map((x, i) => `<tr>${i ? '' : dau}${x}</tr>`).join('') + '</tbody>';
    }).join('') + '</table>';
}

LOC.forEach(i => $(i).addEventListener('change', () => { if (i === 'f-phim') napTap(); ve(); }));
$('xoa-loc').onclick = () => { LOC.forEach(i => $(i).value = ''); napTap(); ve(); };

$('bang').addEventListener('click', e => {
  const id = e.target.closest('[data-nop]')?.dataset.nop;
  if (!id) return;
  const l = lich.find(x => x.dvlt.some(d => d.id === id));
  dangNop = id;
  $('nop-cho').textContent = `${l.dvlt.find(d => d.id === id).ten}, ${l.phim} tập ${l.tap}`;
  $('nop-file').value = $('nop-link').value = $('nop-loi').textContent = '';
  tenFile(); tienDo(null);
  $('nop').showModal();
});
const tenFile = () => $('ten-file').textContent = $('nop-file').files[0]?.name || 'Chọn file hoặc kéo thả vào đây';
$('nop-file').onchange = tenFile;
['dragover', 'dragleave', 'drop'].forEach(k => $('tha').addEventListener(k, () => $('tha').classList.toggle('keo', k === 'dragover')));
$('nop-huy').onclick = () => $('nop').close();
$('nop').addEventListener('cancel', e => { if (window.dangGui) e.preventDefault(); });
$('nop').querySelector('form').addEventListener('submit', e => { e.preventDefault(); $('nop-gui').click(); });

$('nop-gui').onclick = async () => {
  if (window.dangGui) return;
  const file = $('nop-file').files[0], link = $('nop-link').value.trim();
  if (!file && !link) { $('nop-loi').textContent = 'Hãy chọn file hoặc dán link Drive.'; return; }
  if (file && link) { $('nop-loi').textContent = 'Chỉ chọn một cách: upload file hoặc dán link.'; return; }
  khoaNop(true);
  try {
    if (file) await taiLen(file, { kind: 'thu', phanCongId: dangNop }, tienDo);
    else await goi('guiLink', { phanCongId: dangNop, link });
    $('nop').close();
    baoTin('Đã nộp file thu. Cảm ơn bạn!');
    tai();
  } catch (e) { $('nop-loi').textContent = e.message; tienDo(null); }
  khoaNop(false);
};
function khoaNop(b) {
  window.dangGui = b;
  ['nop-gui', 'nop-huy', 'nop-file', 'nop-link'].forEach(i => $(i).disabled = b);
  $('nop-gui').textContent = b ? 'Đang gửi…' : 'Nộp';
  if (b) $('nop-loi').textContent = '';
}

$('bang').innerHTML = '<p class="mo">Đang tải lịch…</p>';
tai();
