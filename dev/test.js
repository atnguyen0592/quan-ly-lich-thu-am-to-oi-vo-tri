// node dev/test.js [thư-mục-lưu-ảnh]   (cần Playwright)
const assert = require('assert'), crypto = require('crypto'), { chromium } = require('playwright');
const m = require('./server'); const anh = process.argv[2];
(async () => {
  // --- API
  for (const a of ['adminList', 'luu', 'xoa', 'xoaFileThu', 'saoLuu']) assert.equal(m.goi(a).ma, 'DANG_NHAP', a);
  assert(!m.goi('uploadStart', { kind: 'sub', name: 'a.srt', size: 3 }).ok);
  assert(!m.goi('constructor').ok);
  assert(m.goi('guiMa', { email: 'la@example.com' }).ok); assert.equal(m.mail.length, 0);
  m.goi('guiMa', { email: 'admin@example.com' });
  const ma = /: (\d{6})/.exec(m.mail[0])[1], sai = ma === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert(!m.goi('xacNhanMa', { email: 'admin@example.com', ma: sai }).ok);
  assert(!m.goi('xacNhanMa', { email: 'admin@example.com', ma }).ok, 'khóa sau 5 lần sai');
  m.cache.clear(); m.duLieuMau();
  const pc = m.goi('list').data[0].dvlt[1];
  assert(!m.goi('guiLink', { phanCongId: pc.id, link: 'javascript:alert(1)' }).ok);
  assert(!m.goi('guiLink', { phanCongId: pc.id, link: 'https://evil.com/drive.google.com/' }).ok);
  assert(!m.goi('uploadStart', { phanCongId: pc.id, name: 'x.html', size: 3 }).ok);
  assert(!m.goi('uploadStart', { phanCongId: pc.id, name: 'x.wav', size: 6e8 }).ok);

  // --- Giao diện
  await new Promise(r => m.server.listen(8099, r));
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  const p = await c.newPage(), loi = []; p.on('pageerror', e => loi.push(e.message));
  const chup = async (t, o) => anh && p.screenshot({ path: `${anh}/${t}.png`, ...o });
  await p.goto('http://localhost:8099/'); await p.waitForSelector('table');
  assert.equal(await p.locator('tbody').count(), 4);
  await chup('user');
  // upload 20 MB, rớt mạng giữa chừng
  const buf = crypto.randomBytes(20 * 1024 * 1024 + 123); m.gt.ngatMang = 1;
  await p.selectOption('#f-dvlt', 'Khoa'); assert.equal(await p.locator('tbody').count(), 3);
  await p.click('[data-nop] >> nth=0'); await p.setInputFiles('#nop-file', { name: 'khoa.wav', mimeType: 'audio/wav', buffer: buf });
  await chup('nop'); await p.click('#nop-gui'); await p.waitForSelector('text=Đã nộp file thu', { timeout: 60000 });
  const d = Object.values(m.drive); assert.equal(d.length, 1);
  assert.equal(d[0].sha, crypto.createHash('sha256').update(buf).digest('hex')); assert(!d[0].congKhai);
  // nộp link
  await p.selectOption('#f-dvlt', 'Bống'); await p.click('[data-nop] >> nth=0');
  await p.fill('#nop-link', 'https://drive.google.com/file/d/bimat/view'); await p.press('#nop-link', 'Enter');
  await p.waitForSelector('#nop', { state: 'hidden' }); await p.waitForSelector('text=Link Drive');
  assert(!JSON.stringify(m.goi('list')).includes('bimat'), 'không lộ link thu');
  assert(m.goi('list').data[0].dvlt.every(x => x.daThu));
  // hạn chót không set thì ẩn cột
  await p.click('#xoa-loc'); await p.selectOption('#f-phim', 'Phim mẫu B');
  assert.equal(await p.locator('th:has-text("Hạn chót")').count(), 0);
  // admin
  m.cache.clear(); await p.goto('http://localhost:8099/admin.html');
  await p.fill('#email', 'admin@example.com'); await p.click('text=Gửi mã'); await p.waitForSelector('#ma', { state: 'visible' });
  await p.fill('#ma', /: (\d{6})/.exec(m.mail.at(-1))[1]); await p.click('#form-ma button:has-text("Đăng nhập")'); await p.waitForSelector('table');
  await p.click('#them'); await p.fill('#s-phim', '=Phim <img src=x onerror=alert(1)>'); await p.fill('#s-tap', '2');
  await p.setInputFiles('#s-subfile', { name: 'tap2.srt', mimeType: 'text/plain', buffer: Buffer.from('1') });
  await p.fill('#s-ten', 'Lan, Hùng'); await p.click('#s-luu'); await p.waitForSelector('text=Đã lưu.'); await p.waitForSelector('text=tap2.srt');
  assert.equal(await p.locator('td img').count(), 0);
  let l = m.goi('list').data.find(x => x.tap === '2'); assert.equal(l.dvlt.length, 2); assert(l.phim.startsWith('Phim'));
  assert(Object.values(m.drive).find(x => x.name === 'tap2.srt').congKhai);
  await chup('admin');
  // DVLT nộp trong lúc admin đang mở form: không bị ghi đè
  await p.click('[data-sua="' + l.id + '"]'); m.goi('guiLink', { phanCongId: l.dvlt[0].id, link: 'https://drive.google.com/x' });
  await p.selectOption('#s-tt', 'xong'); await chup('form'); await p.click('#s-luu'); await p.waitForSelector('#sua', { state: 'hidden' });
  l = m.goi('list').data.find(x => x.tap === '2'); assert(l.dvlt[0].daThu && l.dvlt[0].files.length === 1); assert(l.ngayDang);
  assert(!m.goi('guiLink', { phanCongId: l.dvlt[1].id, link: 'https://drive.google.com/x' }).ok, 'đã xuất bản thì khóa nộp');
  // GitHub
  m.props.set('GITHUB_REPO', 'a/b'); m.props.set('GITHUB_TOKEN', 't'); m.ctx.saoLuuDinhKy();
  assert.equal(JSON.parse(m.github.noiDung).length, 5); assert(!m.props.has('CAN_SAO_LUU'));
  await p.reload(); await p.click('#sao-luu'); await p.waitForSelector('text=Đã sao lưu lên GitHub.');
  // xóa
  p.on('dialog', x => x.accept()); await p.click('[data-sua="' + l.id + '"]'); await p.click('#s-xoa'); await p.waitForSelector('text=Đã xóa.');
  assert.equal(m.goi('list').data.length, 4);
  // điện thoại
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto('http://localhost:8099/'); await p.waitForSelector('table'); await chup('mobile');
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.emulateMedia({ colorScheme: 'dark' }); await p.setViewportSize({ width: 1280, height: 900 }); await chup('toi');
  assert.deepEqual(loi, []);
  await b.close(); m.server.close(); console.log('TẤT CẢ ĐẠT');
})().catch(e => { console.error(e); process.exit(1); });
