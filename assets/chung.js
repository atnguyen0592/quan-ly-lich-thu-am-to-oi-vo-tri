'use strict';
const $ = id => document.getElementById(id);
const TT = { thu: 'Đang thu âm', dung: 'Đang dựng', xong: 'Đã xuất bản' };
const PHAN = 8 * 1024 * 1024; // mỗi phần upload 8 MB (Drive yêu cầu bội số của 256 KB)

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const linkAnToan = u => /^https:\/\//i.test(u) ? esc(u) : '#';
const vn = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' });
const duyNhat = ds => [...new Set(ds)].sort(vn.compare);
const ngayVN = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); return m ? `${m[3]}/${m[2]}/${m[1]}` : s; };
const lucVN = s => new Date(s).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const homNay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
const conNgay = s => Math.round((Date.parse(s) - Date.parse(homNay())) / 864e5);

function hanHTML(l) {
  if (!l.hanChot) return '';
  if (l.tienTrinh === 'xong') return esc(ngayVN(l.hanChot));
  const n = conNgay(l.hanChot);
  const chu = n < 0 ? `Trễ ${-n} ngày` : n === 0 ? 'Hôm nay' : `Còn ${n} ngày`;
  return `${esc(ngayVN(l.hanChot))}<span class="phu-chu ${n <= 1 ? 'tre' : ''}">${chu}</span>`;
}
const ttHTML = l => {
  const roi = l.dvlt.filter(d => d.daThu).length;
  const phu = l.tienTrinh === 'xong' ? 'Đăng ' + ngayVN(l.ngayDang) : l.tienTrinh === 'thu' && l.dvlt.length ? `${roi}/${l.dvlt.length} DVLT đã thu` : '';
  return `<span class="nhan ${esc(l.tienTrinh)}">${esc(TT[l.tienTrinh] || l.tienTrinh)}</span>${phu ? `<span class="phu-chu">${esc(phu)}</span>` : ''}`;
};
const subHTML = l => l.subLink ? `<a href="${linkAnToan(l.subLink)}" target="_blank" rel="noopener noreferrer">${esc(l.subTen || 'Mở file sub')}</a>` : '<span class="mo">Chưa có</span>';

/** Chưa xuất bản lên trước, gần hạn trước, rồi theo phim và tập. */
const sapXep = ds => ds.sort((a, b) =>
  (a.tienTrinh === 'xong') - (b.tienTrinh === 'xong') ||
  (a.tienTrinh === 'xong' ? b.ngayDang.localeCompare(a.ngayDang) : (a.hanChot || '9').localeCompare(b.hanChot || '9')) ||
  vn.compare(a.phim, b.phim) || vn.compare(a.tap, b.tap));

async function goi(action, dl = {}) {
  const url = window.CAU_HINH.API_URL;
  if (!url) throw new Error('Trang chưa được kết nối dữ liệu. Admin cần điền API_URL trong config.js.');
  let kq;
  try {
    // Gửi dạng text/plain để trình duyệt không chặn khi gọi Apps Script.
    const r = await fetch(url, { method: 'POST', body: JSON.stringify({ action, ...dl }) });
    kq = await r.json();
  } catch { const e = new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'); e.mang = true; throw e; }
  if (!kq.ok) { const e = new Error(kq.loi); e.ma = kq.ma; e.mang = kq.loi.startsWith('Máy chủ gặp lỗi'); throw e; }
  return kq.data;
}

const docB64 = blob => new Promise((ok, hong) => {
  const r = new FileReader();
  r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1));
  r.onerror = () => hong(new Error('Không đọc được file trên máy.'));
  r.readAsDataURL(blob);
});

/** Upload từng phần; rớt mạng thì hỏi lại máy chủ đã nhận tới đâu rồi gửi tiếp. */
async function taiLen(file, thongTin, baoTienDo) {
  baoTienDo(0);
  const { uploadId } = await goi('uploadStart', { ...thongTin, name: file.name, size: file.size });
  let next = 0, hong = 0;
  for (;;) {
    try {
      const kq = hong
        ? await goi('uploadStatus', { uploadId })
        : await goi('uploadChunk', { uploadId, offset: next, data: await docB64(file.slice(next, next + PHAN)) });
      if (kq.done) { baoTienDo(100); return kq; }
      next = kq.next; hong = 0;
      baoTienDo(Math.floor(next / file.size * 100));
    } catch (e) {
      if (!e.mang || ++hong > 5) throw e;
      await new Promise(r => setTimeout(r, 1500 * hong));
    }
  }
}
function tienDo(p) {
  const o = $('tien-do');
  o.hidden = p === null;
  if (p !== null) { o.firstElementChild.value = p; o.lastElementChild.textContent = `Đang tải lên ${p}%`; }
}
let hen;
function baoTin(s) { $('thong-bao').textContent = s; clearTimeout(hen); hen = setTimeout(() => $('thong-bao').textContent = '', 4000); }
function doiSelect(el, ds, nhan = 'Tất cả') {
  const cu = el.value;
  el.innerHTML = `<option value="">${esc(nhan)}</option>` + ds.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('');
  el.value = ds.some(d => d[0] === cu) ? cu : '';
}
window.addEventListener('beforeunload', e => { if (window.dangGui) e.preventDefault(); });
