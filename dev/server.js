// Chạy thử trên máy: node dev/server.js → http://localhost:8080
// Chạy đúng file Code.gs, chỉ giả lập các dịch vụ Google (dữ liệu nằm trong bộ nhớ).
const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const goc = path.join(__dirname, '..');
const props = new Map(), cache = new Map(), sheets = {}, drive = {}, phien = {}, mail = [], github = {};
const gt = { ngatMang: 0 }; // giả lập rớt mạng: phần dữ liệu tới Drive nhưng phản hồi bị mất

class Sheet {
  constructor() { this.r = []; }
  getMaxRows() { return 1000; } setFrozenRows() {}
  getDataRange() { return { getValues: () => this.r.map(x => [...x]) }; }
  getRange(d, c) { const s = this, o = { setNumberFormat: () => o, setValues: v => { v.forEach((x, i) => s.r[d - 1 + i] = [...x]); return o; } }; return o; }
  deleteRow(n) { this.r.splice(n - 1, 1); }
}
const ss = { getId: () => 'SHEET', getUrl: () => 'https://docs.google.com/spreadsheets/d/SHEET', getSheetByName: n => sheets[n] || null, insertSheet: n => sheets[n] = new Sheet() };
const folder = id => ({ getId: () => id, getFoldersByName: () => ({ hasNext: () => false }), createFolder: n => folder(n) });
const phanHoi = (code, body = '', h = {}) => ({ getResponseCode: () => code, getContentText: () => typeof body === 'string' ? body : JSON.stringify(body), getAllHeaders: () => h });
function fetchGia(url, o = {}) {
  const h = o.headers || {};
  if (url.includes('uploadType=resumable')) {
    const id = crypto.randomUUID();
    phien[id] = { meta: JSON.parse(o.payload), size: +h['X-Upload-Content-Length'], buf: Buffer.alloc(0) };
    return phanHoi(200, '', { Location: 'https://upload.test/' + id });
  }
  if (url.startsWith('https://upload.test/')) {
    const s = phien[url.split('/').pop()], m = /bytes (\d+)-(\d+)\//.exec(h['Content-Range']);
    if (m) {
      if (+m[1] !== s.buf.length || o.payload.length !== m[2] - m[1] + 1) return phanHoi(400, 'sai offset');
      if (+m[2] + 1 < s.size && o.payload.length % 262144) return phanHoi(400, 'sai bội số');
      s.buf = Buffer.concat([s.buf, Buffer.from(o.payload)]);
    }
    if (s.buf.length === s.size) {
      s.id = s.id || crypto.randomUUID();
      drive[s.id] = { ...s.meta, sha: crypto.createHash('sha256').update(s.buf).digest('hex'), size: s.size };
      return phanHoi(200, { id: s.id, webViewLink: 'https://drive.google.com/file/d/' + s.id + '/view' });
    }
    return phanHoi(308, '', s.buf.length ? { Range: 'bytes=0-' + (s.buf.length - 1) } : {});
  }
  if (url.startsWith('https://api.github.com/')) {
    if ((o.method || 'get') === 'get') return github.sha ? phanHoi(200, { sha: github.sha }) : phanHoi(404, {});
    const b = JSON.parse(o.payload);
    if (github.sha !== b.sha) return phanHoi(409, {});
    github.noiDung = Buffer.from(b.content, 'base64').toString(); github.sha = crypto.randomUUID();
    return phanHoi(201, {});
  }
  throw new Error('URL lạ ' + url);
}
const ctx = vm.createContext({
  console, Logger: { log() {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.has(k) ? props.get(k) : null, setProperty: (k, v) => props.set(k, String(v)), deleteProperty: k => props.delete(k), getProperties: () => Object.fromEntries(props) }) },
  CacheService: { getScriptCache: () => ({ get: k => { const x = cache.get(k); return x && x.het > Date.now() ? x.v : null; }, put: (k, v, s) => cache.set(k, { v, het: Date.now() + s * 1000 }), remove: k => cache.delete(k) }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  SpreadsheetApp: { create: () => ss, openById: () => ss, flush() {} },
  DriveApp: { Access: {}, Permission: {}, createFolder: folder, getFolderById: folder, getFileById: id => ({ setSharing() { drive[id].congKhai = true; }, setTrashed() { drive[id].rac = true; } }) },
  Session: { getEffectiveUser: () => ({ getEmail: () => 'admin@example.com' }) },
  ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyHours: () => ({ create() {} }) }) }), getOAuthToken: () => 'x' },
  MailApp: { sendEmail: (a, b, c) => { mail.push(c); console.log('[email tới ' + a + '] ' + c.split('\n')[0]); } },
  UrlFetchApp: { fetch: fetchGia },
  ContentService: { MimeType: {}, createTextOutput: s => ({ setMimeType: () => s }) },
  Utilities: {
    getUuid: () => crypto.randomUUID(), DigestAlgorithm: {}, Charset: {},
    computeDigest: (a, s) => crypto.createHash('sha256').update(s).digest(),
    base64Encode: s => Buffer.from(s).toString('base64'), base64EncodeWebSafe: b => Buffer.from(b).toString('base64url'),
    base64Decode: s => Buffer.from(s, 'base64'), formatDate: d => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }),
  },
});
vm.runInContext(fs.readFileSync(path.join(goc, 'apps-script/Code.gs'), 'utf8'), ctx);
ctx.caiDat();
const goi = (action, d = {}) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ action, ...d }) } }));

function dangNhap() {
  goi('guiMa', { email: 'admin@example.com' });
  return goi('xacNhanMa', { email: 'admin@example.com', ma: /: (\d{6})/.exec(mail.at(-1))[1] }).data.token;
}
function duLieuMau() {
  const token = dangNhap(); cache.clear();
  const ngay = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const sub = 'https://drive.google.com/file/d/sub/view';
  [
    { phim: 'Phim mẫu A', tap: '12', subLink: sub, subTen: 'tap12.srt', tienTrinh: 'thu', hanChot: ngay(2), dvlt: [{ ten: 'Mai', daThu: true }, { ten: 'Khoa' }, { ten: 'Bống' }] },
    { phim: 'Phim mẫu A', tap: '11', subLink: sub, subTen: 'tap11.srt', tienTrinh: 'dung', dvlt: [{ ten: 'Mai', daThu: true }, { ten: 'Khoa', daThu: true }] },
    { phim: 'Phim mẫu B', tap: '1', tienTrinh: 'thu', dvlt: [{ ten: 'Bống' }, { ten: 'Tí' }] },
    { phim: 'Phim mẫu A', tap: '10', subLink: sub, subTen: 'tap10.srt', tienTrinh: 'xong', ngayDang: ngay(-5), dvlt: [{ ten: 'Mai', daThu: true }, { ten: 'Khoa', daThu: true }] },
  ].forEach(lich => goi('luu', { token, lich }));
}

const LOAI = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = http.createServer((q, s) => {
  if (q.method === 'POST') {
    const p = []; q.on('data', x => p.push(x)).on('end', () => {
      const body = Buffer.concat(p).toString(), kq = ctx.doPost({ postData: { contents: body } });
      if (gt.ngatMang && body.includes('"uploadChunk"')) { gt.ngatMang--; return q.socket.destroy(); }
      s.setHeader('content-type', 'application/json'); s.end(kq);
    });
    return;
  }
  let f = decodeURIComponent(q.url.split('?')[0]); if (f === '/') f = '/index.html';
  if (f === '/config.js') { s.setHeader('content-type', LOAI.js); return s.end("window.CAU_HINH={API_URL:'/api'};"); }
  const that = path.join(goc, path.normalize(f));
  fs.readFile(that, (e, b) => { s.statusCode = e ? 404 : 200; s.setHeader('content-type', LOAI[f.split('.').pop()] || 'text/plain'); s.end(e ? '' : b); });
});
module.exports = { server, goi, props, cache, sheets, drive, mail, github, gt, duLieuMau, dangNhap, ctx };
if (require.main === module) { duLieuMau(); server.listen(8080, () => console.log('http://localhost:8080 (admin: admin@example.com, mã đăng nhập in ra tại đây)')); }
