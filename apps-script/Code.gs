/**
 * Lịch thu âm – Tổ Đội Vô Tri (phần máy chủ, chạy bằng tài khoản Google của chủ kênh)
 *
 * Cài lần đầu: chọn hàm `caiDat` rồi bấm Chạy, sau đó Triển khai dạng "Ứng dụng web".
 * KHÔNG ghi mật khẩu/token vào file này. Token GitHub đặt ở: Cài đặt dự án → Thuộc tính tập lệnh.
 *
 * Thuộc tính tập lệnh:
 *   SHEET_ID, FOLDER_ID, ADMIN_EMAILS   (caiDat tự tạo; ADMIN_EMAILS thêm người bằng dấu phẩy)
 *   GITHUB_REPO   vd: ten-github/lich-thu-am-du-lieu   (tùy chọn)
 *   GITHUB_TOKEN  fine-grained token, quyền Contents: Read and write   (tùy chọn)
 */

const TEN_KENH = 'Tổ Đội Vô Tri';
const MB = 1024 * 1024;
const GIOI_HAN = {
  moiFile: 500 * MB,        // dung lượng tối đa mỗi file
  moiNgay: 3 * 1024 * MB,   // tổng dung lượng khách được upload mỗi ngày (chống phá)
  linkMoiNgay: 300,         // số link khách được gửi mỗi ngày
};
const DUOI_FILE = {
  thu: ['wav', 'mp3', 'm4a', 'aac', 'flac', 'ogg', 'opus', 'aif', 'aiff', 'wma', 'mp4', 'zip', 'rar', '7z'],
  sub: ['srt', 'ass', 'ssa', 'vtt', 'txt', 'doc', 'docx', 'xls', 'xlsx', 'pdf', 'zip', 'rar', '7z'],
};
const TIEN_TRINH = ['thu', 'dung', 'xong']; // Đang thu âm / Đang dựng / Đã xuất bản
const BANG = {
  Lich: ['id', 'phim', 'tap', 'subLink', 'subTen', 'tienTrinh', 'ngayDang', 'hanChot', 'capNhat'],
  PhanCong: ['id', 'lichId', 'ten', 'daThu'],
  FileThu: ['id', 'lichId', 'phanCongId', 'ten', 'loai', 'tenFile', 'link', 'driveId', 'thoiGian'],
};

/* ───────────── Cài đặt ───────────── */

function caiDat() {
  const p = props_();
  if (!p.getProperty('SHEET_ID')) {
    p.setProperty('SHEET_ID', SpreadsheetApp.create('Lịch thu âm – ' + TEN_KENH).getId());
  }
  if (!p.getProperty('FOLDER_ID')) {
    p.setProperty('FOLDER_ID', DriveApp.createFolder('Lịch thu âm – ' + TEN_KENH).getId());
  }
  if (!p.getProperty('ADMIN_EMAILS')) {
    p.setProperty('ADMIN_EMAILS', Session.getEffectiveUser().getEmail());
  }
  const ss = SpreadsheetApp.openById(p.getProperty('SHEET_ID'));
  Object.keys(BANG).forEach(function (ten) {
    let sh = ss.getSheetByName(ten);
    if (!sh) {
      sh = ss.insertSheet(ten);
      sh.getRange(1, 1, sh.getMaxRows(), BANG[ten].length).setNumberFormat('@');
      sh.getRange(1, 1, 1, BANG[ten].length).setValues([BANG[ten]]);
      sh.setFrozenRows(1);
    }
  });
  const co = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'saoLuuDinhKy'; });
  if (!co) ScriptApp.newTrigger('saoLuuDinhKy').timeBased().everyHours(1).create();
  Logger.log('Xong! Bảng dữ liệu: ' + ss.getUrl());
  Logger.log('Email admin: ' + p.getProperty('ADMIN_EMAILS'));
}

/** Dự phòng khi không nhận được email: chạy hàm này rồi xem mã trong Nhật ký thực thi. */
function taoMaDangNhap() {
  adminEmails_().forEach(function (e) { Logger.log(e + ' → mã: ' + luuMa_(e)); });
}

/* ───────────── Cổng vào ───────────── */

function doGet() { return json_({ ok: true, data: { ten: TEN_KENH } }); }

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const congKhai = { list: list_, guiMa: guiMa_, xacNhanMa: xacNhanMa_, guiLink: guiLink_,
      uploadStart: uploadStart_, uploadChunk: uploadChunk_, uploadStatus: uploadStatus_ };
    const rieng = { adminList: adminList_, luu: luu_, xoa: xoa_, xoaFileThu: xoaFileThu_,
      saoLuu: saoLuu_, dangXuat: dangXuat_ };
    const ten = String(req.action);
    let fn;
    if (Object.prototype.hasOwnProperty.call(congKhai, ten)) fn = congKhai[ten];
    else if (Object.prototype.hasOwnProperty.call(rieng, ten)) { canAdmin_(req); fn = rieng[ten]; }
    else loi_('Yêu cầu không hợp lệ.');
    return json_({ ok: true, data: fn(req) });
  } catch (err) {
    if (!err.nguoiDung) console.error(err && err.stack || err);
    return json_({ ok: false, ma: err.ma || '', loi: err.nguoiDung ? err.message : 'Máy chủ gặp lỗi, vui lòng thử lại.' });
  }
}

/* ───────────── Xem dữ liệu ───────────── */

function docTatCa_() {
  const fileTheoPC = {}, pcTheoLich = {};
  doc_('FileThu').forEach(function (f) {
    (fileTheoPC[f.phanCongId] = fileTheoPC[f.phanCongId] || []).push(f);
  });
  doc_('PhanCong').forEach(function (p) {
    (pcTheoLich[p.lichId] = pcTheoLich[p.lichId] || []).push(
      { id: p.id, ten: p.ten, daThu: p.daThu === '1', files: fileTheoPC[p.id] || [] });
  });
  return doc_('Lich').map(function (l) { l.dvlt = pcTheoLich[l.id] || []; return l; });
}

/** Bản công khai: file thu chỉ có tên + thời gian, không lộ link bản thu chưa phát hành. */
function list_() {
  return docTatCa_().map(function (l) {
    l.dvlt.forEach(function (d) {
      d.files = d.files.map(function (f) { return { loai: f.loai, tenFile: f.tenFile, thoiGian: f.thoiGian }; });
    });
    return l;
  });
}

function adminList_() {
  const p = props_();
  return {
    lich: docTatCa_(),
    sheetUrl: 'https://docs.google.com/spreadsheets/d/' + p.getProperty('SHEET_ID'),
    folderUrl: 'https://drive.google.com/drive/folders/' + p.getProperty('FOLDER_ID'),
    github: { bat: !!(p.getProperty('GITHUB_REPO') && p.getProperty('GITHUB_TOKEN')),
      repo: p.getProperty('GITHUB_REPO') || '', lanCuoi: p.getProperty('SAO_LUU_LUC') || '',
      loi: p.getProperty('SAO_LUU_LOI') || '' },
  };
}

/* ───────────── Admin: thêm / sửa / xóa ───────────── */

function luu_(req) {
  const v = req.lich || {};
  const phim = chu_(v.phim, 200), tap = chu_(v.tap, 50);
  if (!phim) loi_('Chưa nhập tên phim.');
  if (!tap) loi_('Chưa nhập tập.');
  if (TIEN_TRINH.indexOf(v.tienTrinh) < 0) loi_('Tiến trình không hợp lệ.');
  const ngayDang = v.tienTrinh === 'xong' ? ngay_(v.ngayDang) : '';
  if (v.tienTrinh === 'xong' && !ngayDang) loi_('Đã xuất bản thì cần có ngày đăng.');
  const subLink = String(v.subLink || '').trim();
  if (subLink && !/^https:\/\/[^\s"'<>]+$/i.test(subLink)) loi_('Link file sub phải bắt đầu bằng https://');

  return khoa_(function () {
    const lichs = doc_('Lich');
    const id = v.id ? String(v.id) : Utilities.getUuid();
    if (v.id && !lichs.some(function (l) { return l.id === id; })) loi_('Tập này đã bị xóa. Hãy tải lại trang.');
    if (lichs.some(function (l) {
      return l.id !== id && l.phim.toLowerCase() === phim.toLowerCase() && l.tap.toLowerCase() === tap.toLowerCase();
    })) loi_('Đã có "' + phim + '" tập ' + tap + ' rồi.');

    const cu = doc_('PhanCong').filter(function (p) { return p.lichId === id; });
    const daCo = {}, giu = {};
    const moi = (v.dvlt || []).slice(0, 100).map(function (d) {
      const ten = chu_(d.ten, 80);
      if (!ten) loi_('Có DVLT chưa nhập tên.');
      if (daCo[ten.toLowerCase()]) loi_('DVLT "' + ten + '" bị trùng.');
      daCo[ten.toLowerCase()] = 1;
      const truoc = cu.filter(function (p) { return p.id === d.id; })[0];
      if (truoc) giu[truoc.id] = 1;
      // Client chỉ gửi daThu khi admin bấm đổi, nên không ghi đè bài DVLT vừa nộp.
      const daThu = typeof d.daThu === 'boolean' ? (d.daThu ? '1' : '0') : (truoc ? truoc.daThu : '0');
      return { id: truoc ? truoc.id : Utilities.getUuid(), lichId: id, ten: ten, daThu: daThu };
    });
    const bo = cu.filter(function (p) { return !giu[p.id]; }).map(function (p) { return p.id; });

    ghiDong_('Lich', { id: id, phim: phim, tap: tap, subLink: subLink,
      subTen: subLink ? chu_(v.subTen, 200) : '', tienTrinh: v.tienTrinh, ngayDang: ngayDang,
      hanChot: ngay_(v.hanChot), capNhat: new Date().toISOString() });
    if (bo.length) {
      xoaDong_('PhanCong', function (p) { return bo.indexOf(p.id) >= 0; });
      xoaDong_('FileThu', function (f) { return bo.indexOf(f.phanCongId) >= 0; });
    }
    moi.forEach(function (d) { ghiDong_('PhanCong', d); });
    danhDauThayDoi_();
    return { id: id };
  });
}

/** Xóa tập khỏi lịch. File trên Drive vẫn được giữ lại. */
function xoa_(req) {
  const id = String(req.id);
  return khoa_(function () {
    xoaDong_('FileThu', function (f) { return f.lichId === id; });
    xoaDong_('PhanCong', function (p) { return p.lichId === id; });
    xoaDong_('Lich', function (l) { return l.id === id; });
    danhDauThayDoi_();
    return {};
  });
}

function xoaFileThu_(req) {
  const id = String(req.id);
  return khoa_(function () {
    const f = doc_('FileThu').filter(function (x) { return x.id === id; })[0];
    if (!f) return {};
    if (f.driveId) try { DriveApp.getFileById(f.driveId).setTrashed(true); } catch (e) { console.warn(e); }
    xoaDong_('FileThu', function (x) { return x.id === id; });
    danhDauThayDoi_();
    return {};
  });
}

/* ───────────── DVLT nộp file ───────────── */

function timPhanCong_(req) {
  const pc = doc_('PhanCong').filter(function (p) { return p.id === String(req.phanCongId); })[0];
  const lich = pc && doc_('Lich').filter(function (l) { return l.id === pc.lichId; })[0];
  if (!lich) loi_('Không tìm thấy phân công này. Hãy tải lại trang.');
  if (lich.tienTrinh === 'xong') loi_('Tập này đã xuất bản, không nhận thêm file.');
  return { pc: pc, lich: lich };
}

function guiLink_(req) {
  const link = String(req.link || '').trim();
  if (link.length > 1000 || !/^https:\/\/(drive|docs)\.google\.com\/[^\s"'<>]+$/i.test(link)) {
    loi_('Hãy dán link Google Drive (bắt đầu bằng https://drive.google.com/).');
  }
  return khoa_(function () {
    const t = timPhanCong_(req);
    hanMuc_('LINK', 1, GIOI_HAN.linkMoiNgay);
    ghiFileThu_(t.pc, 'link', 'Link Drive', link, '');
    return {};
  });
}

/** Phải gọi khi đang giữ khóa. */
function ghiFileThu_(pc, loai, tenFile, link, driveId) {
  ghiDong_('FileThu', { id: Utilities.getUuid(), lichId: pc.lichId, phanCongId: pc.id, ten: pc.ten,
    loai: loai, tenFile: tenFile, link: link, driveId: driveId, thoiGian: new Date().toISOString() });
  pc.daThu = '1';
  ghiDong_('PhanCong', pc);
  danhDauThayDoi_();
}

/* ───────────── Upload lên Drive theo từng phần ───────────── */

function uploadStart_(req) {
  const kind = req.kind === 'sub' ? 'sub' : 'thu';
  if (kind === 'sub') canAdmin_(req);
  const tenGoc = chu_(req.name, 150).replace(/[\\\/:*?"<>|]/g, '_');
  const duoi = (tenGoc.match(/\.([a-z0-9]+)$/i) || ['', ''])[1].toLowerCase();
  if (DUOI_FILE[kind].indexOf(duoi) < 0) loi_('Chỉ nhận file: ' + DUOI_FILE[kind].join(', ') + '.');
  const size = Number(req.size);
  if (!(size > 0) || Math.floor(size) !== size) loi_('File rỗng hoặc không hợp lệ.');
  if (size > GIOI_HAN.moiFile) loi_('File quá lớn (tối đa ' + GIOI_HAN.moiFile / MB + ' MB). Hãy gửi link Drive.');

  let ten = tenGoc, phanCongId = '';
  const parent = khoa_(function () {
    if (kind === 'sub') return thuMucCon_('File sub');
    const t = timPhanCong_(req);
    hanMuc_('UPLOAD', size, GIOI_HAN.moiNgay);
    phanCongId = t.pc.id;
    ten = t.lich.phim + ' - Tập ' + t.lich.tap + ' - ' + t.pc.ten + ' - ' + tenGoc;
    return thuMucCon_('File thu');
  });
  const res = UrlFetchApp.fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,webViewLink', {
      method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
        'X-Upload-Content-Type': 'application/octet-stream', 'X-Upload-Content-Length': String(size) },
      payload: JSON.stringify({ name: ten, parents: [parent] }),
    });
  const h = res.getAllHeaders(), url = h.Location || h.location;
  if (res.getResponseCode() !== 200 || !url) throw new Error('Drive từ chối upload: ' + res.getContentText());
  const uploadId = Utilities.getUuid();
  luuUpload_(uploadId, { url: url, size: size, kind: kind, phanCongId: phanCongId, tenGoc: tenGoc });
  return { uploadId: uploadId, next: 0 };
}

function uploadChunk_(req) {
  const u = docUpload_(req.uploadId);
  if (u.xong) return u.xong;
  const bytes = Utilities.base64Decode(String(req.data));
  const dau = Number(req.offset), cuoi = dau + bytes.length - 1;
  if (!(dau >= 0) || !bytes.length || cuoi >= u.size) loi_('Dữ liệu upload không hợp lệ.');
  return tiepTheo_(req.uploadId, u, UrlFetchApp.fetch(u.url, {
    method: 'put', contentType: 'application/octet-stream', payload: bytes,
    headers: { 'Content-Range': 'bytes ' + dau + '-' + cuoi + '/' + u.size },
    muteHttpExceptions: true, followRedirects: false }));
}

/** Hỏi Drive đã nhận tới đâu, dùng khi mạng rớt giữa chừng. */
function uploadStatus_(req) {
  const u = docUpload_(req.uploadId);
  if (u.xong) return u.xong;
  return tiepTheo_(req.uploadId, u, UrlFetchApp.fetch(u.url, {
    method: 'put', payload: '', headers: { 'Content-Range': 'bytes */' + u.size },
    muteHttpExceptions: true, followRedirects: false }));
}

function tiepTheo_(uploadId, u, res) {
  const code = res.getResponseCode();
  if (code === 308) {
    const h = res.getAllHeaders(), m = /-(\d+)$/.exec(h.Range || h.range || '');
    return { next: m ? Number(m[1]) + 1 : 0 };
  }
  if (code !== 200 && code !== 201) throw new Error('Upload lỗi ' + code + ': ' + res.getContentText());
  const file = JSON.parse(res.getContentText());
  const link = file.webViewLink || 'https://drive.google.com/file/d/' + file.id + '/view';
  return khoa_(function () {
    const moi = docUpload_(uploadId);
    if (moi.xong) return moi.xong; // yêu cầu gửi lại, đã ghi rồi
    const xong = { done: true };
    if (u.kind === 'sub') {
      DriveApp.getFileById(file.id).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      xong.link = link; xong.ten = u.tenGoc;
    } else {
      ghiFileThu_(timPhanCong_(u).pc, 'file', u.tenGoc, link, file.id);
    }
    u.xong = xong;
    luuUpload_(uploadId, u);
    return xong;
  });
}

function luuUpload_(id, u) { CacheService.getScriptCache().put('up_' + id, JSON.stringify(u), 21600); }
function docUpload_(id) {
  const s = CacheService.getScriptCache().get('up_' + String(id));
  if (!s) loi_('Phiên upload đã hết hạn, hãy chọn lại file.');
  return JSON.parse(s);
}
function thuMucCon_(ten) {
  const goc = DriveApp.getFolderById(props_().getProperty('FOLDER_ID'));
  const it = goc.getFoldersByName(ten);
  return (it.hasNext() ? it.next() : goc.createFolder(ten)).getId();
}

/* ───────────── Đăng nhập admin bằng mã gửi về Gmail ───────────── */

function guiMa_(req) {
  const email = String(req.email || '').trim().toLowerCase();
  // Trả lời như nhau dù email đúng hay sai, để người lạ không dò được email admin.
  if (adminEmails_().indexOf(email) < 0) return {};
  khoa_(function () {
    const c = CacheService.getScriptCache();
    if (c.get('cho_' + email)) loi_('Vừa gửi mã rồi, chờ 1 phút rồi thử lại.');
    hanMuc_('MA', 1, 30);
    c.put('cho_' + email, '1', 60);
    MailApp.sendEmail(email, 'Mã đăng nhập Lịch thu âm',
      'Mã đăng nhập trang admin ' + TEN_KENH + ': ' + luuMa_(email) +
      '\n\nMã có hiệu lực 10 phút. Nếu không phải bạn yêu cầu, hãy bỏ qua email này.');
  });
  return {};
}

function luuMa_(email) {
  // Lấy số ngẫu nhiên từ UUID (nguồn ngẫu nhiên an toàn hơn Math.random).
  const ma = String(parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 12), 16) % 1000000).padStart(6, '0');
  CacheService.getScriptCache().put('ma_' + email, JSON.stringify({ h: bam_(email + ma), lan: 0 }), 600);
  return ma;
}

function xacNhanMa_(req) {
  const email = String(req.email || '').trim().toLowerCase();
  return khoa_(function () {
    const c = CacheService.getScriptCache(), k = 'ma_' + email;
    const s = JSON.parse(c.get(k) || 'null');
    if (!s || s.lan >= 5) loi_('Mã sai hoặc đã hết hạn.');
    if (s.h !== bam_(email + String(req.ma || '').trim())) {
      s.lan++; c.put(k, JSON.stringify(s), 600);
      loi_('Mã sai hoặc đã hết hạn.');
    }
    c.remove(k);
    const p = props_(), tat = p.getProperties();
    Object.keys(tat).forEach(function (x) { // dọn phiên cũ
      if (x.indexOf('phien_') === 0 && JSON.parse(tat[x]).het < Date.now()) p.deleteProperty(x);
    });
    const token = Utilities.getUuid() + Utilities.getUuid();
    p.setProperty('phien_' + bam_(token), JSON.stringify({ email: email, het: Date.now() + 30 * 864e5 }));
    return { token: token };
  });
}

function canAdmin_(req) {
  const s = JSON.parse((req.token && props_().getProperty('phien_' + bam_(String(req.token)))) || 'null');
  if (!s || s.het < Date.now() || adminEmails_().indexOf(s.email) < 0) loi_('Phiên đăng nhập đã hết, hãy đăng nhập lại.', 'DANG_NHAP');
}
function dangXuat_(req) { props_().deleteProperty('phien_' + bam_(String(req.token))); return {}; }
function adminEmails_() {
  return (props_().getProperty('ADMIN_EMAILS') || '').split(',')
    .map(function (e) { return e.trim().toLowerCase(); }).filter(String);
}
function bam_(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8));
}

/* ───────────── Sao lưu GitHub ───────────── */

function danhDauThayDoi_() { props_().setProperty('CAN_SAO_LUU', String(Date.now())); }

function saoLuuDinhKy() {
  const p = props_();
  if (p.getProperty('CAN_SAO_LUU') && p.getProperty('GITHUB_REPO') && p.getProperty('GITHUB_TOKEN')) saoLuu_();
}

function saoLuu_() {
  const p = props_(), repo = p.getProperty('GITHUB_REPO'), token = p.getProperty('GITHUB_TOKEN');
  if (!repo || !token) loi_('Chưa cài GITHUB_REPO và GITHUB_TOKEN trong Thuộc tính tập lệnh.');
  const dauMoc = p.getProperty('CAN_SAO_LUU');
  const url = 'https://api.github.com/repos/' + repo + '/contents/du-lieu/lich-thu-am.json';
  const opt = { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' } };
  const cu = UrlFetchApp.fetch(url, opt);
  const body = { message: 'Sao lưu lịch thu âm',
    content: Utilities.base64Encode(JSON.stringify(docTatCa_(), null, 2), Utilities.Charset.UTF_8) };
  if (cu.getResponseCode() === 200) body.sha = JSON.parse(cu.getContentText()).sha;
  const res = UrlFetchApp.fetch(url, Object.assign({ method: 'put', contentType: 'application/json', payload: JSON.stringify(body) }, opt));
  const code = res.getResponseCode();
  if (code !== 200 && code !== 201) {
    const loi = 'GitHub từ chối (mã ' + code + '). Kiểm tra lại tên repo, quyền và hạn của token.';
    p.setProperty('SAO_LUU_LOI', loi);
    loi_(loi);
  }
  const luc = new Date().toISOString();
  p.setProperty('SAO_LUU_LUC', luc);
  p.deleteProperty('SAO_LUU_LOI');
  if (p.getProperty('CAN_SAO_LUU') === dauMoc) p.deleteProperty('CAN_SAO_LUU');
  return { luc: luc };
}

/* ───────────── Đọc / ghi Google Sheet ───────────── */

let ss_;
function sheet_(ten) {
  ss_ = ss_ || SpreadsheetApp.openById(props_().getProperty('SHEET_ID'));
  return ss_.getSheetByName(ten);
}
function doc_(ten) {
  return sheet_(ten).getDataRange().getValues().slice(1).filter(function (r) { return r[0]; }).map(function (r) {
    const o = {};
    BANG[ten].forEach(function (k, i) {
      const v = r[i];
      o[k] = v instanceof Date ? Utilities.formatDate(v, 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd') : String(v === undefined ? '' : v);
    });
    return o;
  });
}
/** Ghi đè dòng cùng id, hoặc thêm dòng mới. */
function ghiDong_(ten, o) {
  const sh = sheet_(ten);
  const ids = sh.getDataRange().getValues().map(function (r) { return String(r[0]); });
  const i = ids.indexOf(o.id);
  sh.getRange(i > 0 ? i + 1 : ids.length + 1, 1, 1, BANG[ten].length).setNumberFormat('@')
    .setValues([BANG[ten].map(function (k) { return o[k] || ''; })]);
}
function xoaDong_(ten, dieuKien) {
  const sh = sheet_(ten), rows = sh.getDataRange().getValues();
  for (let i = rows.length - 1; i > 0; i--) {
    const o = {};
    BANG[ten].forEach(function (k, j) { o[k] = String(rows[i][j]); });
    if (dieuKien(o)) sh.deleteRow(i + 1);
  }
}

/* ───────────── Tiện ích ───────────── */

function props_() { return PropertiesService.getScriptProperties(); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function loi_(msg, ma) { const e = new Error(msg); e.nguoiDung = true; e.ma = ma; throw e; }
function khoa_(fn) {
  const l = LockService.getScriptLock();
  if (!l.tryLock(20000)) loi_('Đang có nhiều người thao tác, vui lòng thử lại.');
  try { const kq = fn(); SpreadsheetApp.flush(); return kq; } finally { l.releaseLock(); }
}
/** Chuỗi 1 dòng; bỏ dấu = + ở đầu để Sheet không hiểu thành công thức. */
function chu_(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().replace(/^[=+\s]+/, '').slice(0, max);
}
function ngay_(v) {
  if (!v) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(new Date(v + 'T00:00:00Z'))) loi_('Ngày không hợp lệ.');
  return v;
}
/** Hạn mức cộng dồn theo ngày. Phải gọi khi đang giữ khóa. */
function hanMuc_(loai, them, max) {
  const p = props_(), k = 'HAN_MUC_' + loai, hn = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
  const s = JSON.parse(p.getProperty(k) || '{}');
  const dung = s.ngay === hn ? s.dung : 0;
  if (dung + them > max) loi_('Hôm nay đã đạt giới hạn, vui lòng thử lại vào ngày mai hoặc báo admin.');
  p.setProperty(k, JSON.stringify({ ngay: hn, dung: dung + them }));
}
