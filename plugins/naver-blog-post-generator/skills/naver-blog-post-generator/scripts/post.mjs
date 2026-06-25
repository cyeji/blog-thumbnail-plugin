/**
 * Auto-publish a Naver blog post via a PERSISTENT Playwright session.
 *
 * Philosophy: the copy-paste .md is ALWAYS the primary deliverable. This script
 * is a best-effort "full auto attempt" — if anything goes wrong it stops with the
 * browser left open at the editor so you can paste the saved text manually.
 * It NEVER fails silently.
 *
 * Login model — NO password is stored:
 *   - First run: a headed Chrome opens Naver login. YOU log in by hand (captcha /
 *     2FA included). The session is saved into the user-data dir.
 *   - Later runs: the saved session is reused, login is skipped, posting is auto.
 *     When the session expires, just log in by hand once more.
 *
 * Usage:
 *   node post.mjs post.json [--profile ./.naver-profile] [--draft] [--timeout 180]
 *
 * post.json shape:
 *   {
 *     "blogId":  "myNaverId",          // your blog id (blog.naver.com/<blogId>)
 *     "title":   "...",                 // post title (plain text)
 *     "body":    "line1\nline2\n...",   // post body, \n = line break
 *     "tags":    ["tag1", "tag2"],      // optional hashtags (no #)
 *     "images":  ["/abs/path/a.jpg"],   // optional; inserted at the TOP of the body
 *     "mdPath":  "./post.md"            // optional; shown in the fallback message
 *   }
 *
 * Flags:
 *   --profile <dir>  user-data dir for the persistent session (default ./.naver-profile)
 *   --draft          fill everything but STOP before the final publish click
 *   --timeout <sec>  how long to wait for manual login on first run (default 180)
 *
 * SmartEditor ONE is an iframe-heavy WYSIWYG and Naver changes its DOM often, so
 * the selectors live in SEL below — update them in one place when they break.
 */
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join, resolve, isAbsolute } from 'path';
import { homedir } from 'os';
import { pathToFileURL } from 'url';
import { execSync } from 'child_process';

// ---- selectors (update here when Naver changes the editor) -------------------
const SEL = {
  editorFrame: 'mainFrame',                   // iframe name holding SmartEditor ONE
  // click the SECTION containers (real hit area); the inner placeholder <span>
  // is pointer-events:none and makes clicks time out, so we avoid it.
  titleClick: '.se-section-documentTitle',
  bodyClick: '.se-section-text',
  imageBtn: 'button[data-name="image"], button.se-image-toolbar-button',
  imageInput: '.se-image-file-input input[type=file], input[type=file]',
  publishBtn: 'button.publish_btn__m9KHH, button[data-click-area="tpb.publish"], .btn_publish, button[data-log="rgh.publish"]',
  confirmPublishBtn: 'button.confirm_btn__WEaBq, button[data-testid="seOnePublishBtn"], .layer_btn_area button.btn_ok, button[data-log="rpb.publish"]',
};

// ---- args --------------------------------------------------------------------
const args = process.argv.slice(2);
const postArg = args.find(a => !a.startsWith('--')) || 'post.json';
const flag = (name, def) => {
  const i = args.indexOf(`--${name}`);
  if (i === -1) return def;
  const next = args[i + 1];
  return next && !next.startsWith('--') ? next : true;
};
const profileDir = resolve(process.cwd(), String(flag('profile', './.naver-profile')));
const draftOnly = flag('draft', false) === true;
const loginTimeout = Number(flag('timeout', 180)) * 1000;

const postPath = isAbsolute(postArg) ? postArg : resolve(process.cwd(), postArg);
if (!existsSync(postPath)) {
  console.error(`✗ post file not found: ${postPath}`);
  console.error('  Create a post.json (see this script\'s header for the shape).');
  process.exit(1);
}
let post;
try {
  post = JSON.parse(readFileSync(postPath, 'utf8'));
} catch (e) {
  console.error(`✗ could not parse ${postPath}: ${e.message}`);
  process.exit(1);
}
if (!post.blogId || !post.title || !post.body) {
  console.error('✗ post.json needs at least: blogId, title, body');
  process.exit(1);
}

// ---- locate Playwright (local / npx cache / global) --------------------------
function findPlaywright() {
  const hits = [];
  const add = (p) => { if (p && existsSync(p)) hits.push(p); };
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    add(join(dir, 'node_modules', 'playwright', 'index.js'));
    const up = resolve(dir, '..');
    if (up === dir) break;
    dir = up;
  }
  const npx = join(homedir(), '.npm', '_npx');
  if (existsSync(npx)) {
    for (const h of readdirSync(npx)) add(join(npx, h, 'node_modules', 'playwright', 'index.js'));
  }
  try {
    const groot = execSync('npm root -g', { encoding: 'utf8' }).trim();
    add(join(groot, 'playwright', 'index.js'));
  } catch { /* npm may be unavailable; ignore */ }
  return hits[0] || null;
}

const pwPath = findPlaywright();
if (!pwPath) {
  console.error('✗ Playwright not found. Install it once with:\n    npx playwright install chromium');
  process.exit(1);
}
const { chromium } = (await import(pathToFileURL(pwPath).href)).default;

// fallback helper: print where the text lives, leave browser open, never die clean
function fallback(ctx, why) {
  console.error(`\n✗ 자동 발행 중단: ${why}`);
  console.error('  → 복붙용 글로 마무리하세요:');
  if (post.mdPath) console.error(`    저장된 글: ${resolve(process.cwd(), post.mdPath)}`);
  console.error('    브라우저는 글쓰기 화면에 열어둡니다. 본문을 직접 붙여넣고 발행하세요.');
  console.error('    (완료 후 이 터미널에서 Ctrl+C 로 종료)');
}

let context;
try {
  context = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    viewport: { width: 1280, height: 900 },
    args: ['--disable-blink-features=AutomationControlled'],
  });
} catch (e) {
  console.error('✗ Chromium 실행 실패. 한 번만:  npx playwright install chromium');
  console.error(String(e.message || e).split('\n')[0]);
  process.exit(1);
}

const page = context.pages()[0] || await context.newPage();

// Reliable login check: Naver sets NID_SES / NID_AUT cookies when logged in.
// This is far more stable than scraping a logout link whose class names churn.
async function isLoggedIn() {
  const cookies = await context.cookies(['https://naver.com', 'https://blog.naver.com']);
  return cookies.some(c => c.name === 'NID_SES' || c.name === 'NID_AUT');
}

try {
  // 1) ensure logged in -------------------------------------------------------
  await page.goto('https://www.naver.com', { waitUntil: 'domcontentloaded' });

  if (await isLoggedIn()) {
    console.log('· 저장된 세션으로 로그인 상태입니다.');
  } else {
    console.log('· 로그인 세션이 없습니다. 브라우저에서 직접 로그인해 주세요 (캡차·2단계인증 포함).');
    await page.goto('https://nid.naver.com/nidlogin.login', { waitUntil: 'domcontentloaded' });
    console.log(`· 최대 ${loginTimeout / 1000}초 동안 로그인을 기다립니다... (로그인하면 자동 진행)`);
    const deadline = Date.now() + loginTimeout;
    let ok = false;
    // poll the auth cookie every 2s instead of betting on one URL transition
    while (Date.now() < deadline) {
      await page.waitForTimeout(2000);
      if (await isLoggedIn()) { ok = true; break; }
    }
    if (!ok) throw new Error('로그인이 확인되지 않았습니다 (시간 초과/취소).');
    console.log('· 로그인 확인됨. 세션이 저장되었습니다.');
  }

  // 2) open the editor --------------------------------------------------------
  const writeUrl = `https://blog.naver.com/${post.blogId}?Redirect=Write&`;
  console.log('· 글쓰기 에디터 진입:', writeUrl);
  await page.goto(writeUrl, { waitUntil: 'domcontentloaded' });

  // SmartEditor ONE loads inside the `mainFrame` iframe, which navigates to
  // PostWriteForm.naver AFTER the outer page's domcontentloaded. Poll until that
  // inner frame exists AND its editor DOM has rendered, or the title locator
  // will attach to a doc that gets replaced mid-load and detach (timeout).
  let frame = null;
  const fdeadline = Date.now() + 30000;
  while (Date.now() < fdeadline) {
    await page.waitForTimeout(500);
    const f = page.frames().find(x => /PostWriteForm/i.test(x.url()))
      || page.frame({ name: SEL.editorFrame });
    if (!f) continue;
    const ready = await f.locator(SEL.titleClick).count().then(c => c > 0).catch(() => false);
    if (ready) { frame = f; break; }
  }
  if (!frame) throw new Error('에디터(SmartEditor ONE) 로딩을 확인하지 못했습니다.');

  // dismiss any "이어쓰기/임시저장" popup if present (취소/새로작성)
  await frame.locator('button.se-popup-button-cancel, .se-popup-button-cancel, .se-popup-button[data-name="cancel"]')
    .first().click({ timeout: 3000 }).catch(() => {});

  await frame.locator(SEL.titleClick).first().waitFor({ state: 'visible', timeout: 20000 });

  // 3) title ------------------------------------------------------------------
  console.log('· 제목 입력');
  await frame.locator(SEL.titleClick).first().click({ timeout: 15000 });
  await page.keyboard.type(post.title, { delay: 10 });

  // 4) body + inline images ---------------------------------------------------
  // The body carries `[이미지N: 설명]` markers. Each maps to post.images[N-1].
  // When an image file exists, we upload it AT that spot (the marker text is
  // dropped); otherwise the marker text stays so the user sees where to add it.
  console.log('· 본문 입력');
  const imgPaths = (Array.isArray(post.images) ? post.images : [])
    .map(p => (isAbsolute(p) ? p : resolve(process.cwd(), p)));

  async function uploadImageAt(filePath) {
    // Naver opens a native file chooser from the toolbar image button. Race the
    // chooser against the click; if no chooser fires, fall back to a hidden input.
    try {
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser', { timeout: 6000 }),
        frame.locator(SEL.imageBtn).first().click({ timeout: 6000 }),
      ]);
      await chooser.setFiles(filePath);
    } catch {
      await frame.locator(SEL.imageInput).first().setInputFiles(filePath, { timeout: 8000 });
    }
    await page.waitForTimeout(2500); // let the upload render
  }

  await frame.locator(SEL.bodyClick).first().click({ timeout: 15000 });
  const lines = String(post.body).split('\n');
  let uploaded = 0, missing = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s*\[이미지\s*(\d+)\s*:[^\]]*\]\s*$/);
    if (m) {
      const file = imgPaths[Number(m[1]) - 1];
      if (file && existsSync(file)) {
        try { await uploadImageAt(file); uploaded++; }
        catch { console.warn(`  ! 이미지${m[1]} 업로드 실패 — 마커 텍스트로 남깁니다.`); await page.keyboard.type(lines[i], { delay: 5 }); missing++; }
      } else {
        await page.keyboard.type(lines[i], { delay: 5 }); // no file for this marker
        missing++;
      }
    } else if (lines[i]) {
      await page.keyboard.type(lines[i], { delay: 5 });
    }
    if (i < lines.length - 1) await page.keyboard.press('Enter');
  }
  console.log(`· 이미지 ${uploaded}장 첨부${missing ? `, ${missing}개 자리는 마커로 남김` : ''}`);

  if (draftOnly) {
    console.log('\n✓ 본문 작성 완료 (--draft). 발행 버튼은 누르지 않았습니다.');
    console.log('  브라우저를 열어둡니다 — 내용을 검토하고 직접 발행하거나, 이 터미널에서 Ctrl+C 로 종료하세요.');
    await page.waitForTimeout(600000); // keep editor open ~10min for manual review
    await context.close();
    process.exit(0);
  }

  // 6) publish ----------------------------------------------------------------
  console.log('· 발행');
  await frame.locator(SEL.publishBtn).first().click({ timeout: 10000 });
  await page.waitForTimeout(1000);

  // tags in the publish layer
  if (Array.isArray(post.tags) && post.tags.length) {
    const tagInput = frame.locator('input#tag-input, input.tag_input__rmc5W, input[placeholder*="태그"]').first();
    if (await tagInput.count()) {
      for (const t of post.tags) {
        await tagInput.fill(String(t).replace(/^#/, ''));
        await page.keyboard.press('Enter');
      }
    }
  }

  await frame.locator(SEL.confirmPublishBtn).first().click({ timeout: 10000 });
  await page.waitForTimeout(3000);
  console.log('\n✓ 발행 완료(추정). 브라우저에서 실제 게시 여부를 꼭 확인하세요.');
  await context.close();
  process.exit(0);

} catch (e) {
  fallback(context, String(e.message || e).split('\n')[0]);
  // intentionally do NOT close the browser — leave it open for manual paste.
  process.exitCode = 0;
}
