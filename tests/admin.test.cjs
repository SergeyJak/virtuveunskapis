const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
let auth = {}, store = {}, projects = {}, analytics = {}, http = {};
try { auth = require('../.test-build/lib/admin-auth.js'); store = require('../.test-build/lib/admin-store.js'); projects = require('../.test-build/lib/admin-projects.js'); analytics = require('../.test-build/lib/admin-analytics.js'); http = require('../.test-build/lib/admin-http.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
let dir;
beforeEach(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'portfolio-admin-')); process.env.ADMIN_DATA_DIR = dir; process.env.ADMIN_SESSION_SECRET = 'a'.repeat(48); process.env.ADMIN_PASSWORD_HASH = auth.hashPassword?.('correct-password'); });
afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }); });
test('passwords require configured scrypt hashes and session signatures expire', () => {
  assert.equal(typeof auth.hashPassword, 'function');
  assert.equal(auth.checkPassword('correct-password'), true);
  assert.equal(auth.checkPassword('wrong'), false);
  const token = auth.createSession(1000);
  assert.equal(auth.verifySession(token, 1001), true);
  assert.equal(auth.verifySession(token + 'x', 1001), false);
  assert.equal(auth.verifySession(token, 1000 + 9 * 3600 * 1000), false);
  delete process.env.ADMIN_SESSION_SECRET;
  assert.equal(auth.verifySession(token, 1001), false);
  delete process.env.ADMIN_PASSWORD_HASH;
  assert.equal(auth.checkPassword(''), false);
});
test('projects preserve original slugs and support drafts, edits, ordering and publication', async () => {
  assert.equal(typeof projects.saveProject, 'function');
  const base = await projects.getProjects();
  assert.ok(base.length > 0);
  const p = await projects.saveProject({ title: 'Новая кухня', description: 'Описание', categorySlug: 'kitchens', images: [base[0].cover], published: false });
  assert.equal((await projects.getProjects()).some(x => x.slug === p.slug), false);
  await projects.saveProject({ ...p, published: true, order: -1 });
  assert.equal((await projects.getProjects())[0].title, 'Новая кухня');
  await projects.saveProject({ ...(await projects.listAdminProjects()).find(x => x.slug === base[0].slug), published: false });
  assert.equal((await projects.getProjects()).some(x => x.slug === base[0].slug), false);
  assert.equal((await projects.getProjects()).length, base.length);
});
test('concurrent mutations persist both projects and invalid input cannot overwrite data', async () => {
  assert.equal(typeof projects.saveProject, 'function');
  const cover = (await projects.getProjects())[0].cover;
  await Promise.all(['A', 'B'].map(title => projects.saveProject({ title, categorySlug: 'bathrooms', images: [cover], published: true })));
  const rows = await projects.listAdminProjects();
  assert.equal(rows.filter(x => x.managed && ['A','B'].includes(x.title)).length, 2);
  await assert.rejects(() => projects.saveProject({ title: 'Bad', categorySlug: '../../', images: [cover] }));
  await assert.rejects(() => projects.saveProject({ title: 'Bad', categorySlug: 'kitchens', images: ['https://evil.test/x.svg'] }));
  await assert.rejects(() => projects.saveProject({ slug: '../../oops', title: 'Bad', categorySlug: 'kitchens', images: [cover] }));
});
test('corrupt saved data throws and is never replaced with an empty catalog', async () => {
  assert.equal(typeof store.readDocument, 'function');
  await fs.writeFile(path.join(dir, 'projects.json'), '{broken');
  await assert.rejects(() => projects.listAdminProjects());
  assert.equal(await fs.readFile(path.join(dir, 'projects.json'), 'utf8'), '{broken');
});
test('events validate types and aggregate sessions, returns, contacts, sources and history', async () => {
  assert.equal(typeof analytics.recordEvent, 'function');
  const headers = new Headers({ 'user-agent': 'Mozilla/5.0 Chrome/120.0', 'x-forwarded-for': '203.0.113.8' });
  const event = { visitorId: 'visitor-12345678', sessionId: 'session-12345678', eventType: 'page_view', page: '/portfolio?category=kitchens&secret=hidden&utm_source=google', referrer: 'https://google.com/search?q=private', locale: 'ru' };
  await analytics.recordEvent(event, headers);
  await analytics.recordEvent({ ...event, sessionId: 'session-87654321', eventType: 'contact_click', target: 'tel' }, headers);
  await analytics.recordEvent({ ...event, visitorId: 'visitor-87654321', eventType: 'page_view' }, headers);
  const result = await analytics.listVisitors(new URLSearchParams('days=7'));
  assert.equal(result.summary.uniqueVisitors, 2);
  assert.equal(result.summary.returningVisitors, 1);
  assert.equal(result.summary.pageViews, 2);
  assert.equal(result.summary.contactClicks, 1);
  const detail = await analytics.visitorDetail('visitor-12345678', new URLSearchParams('days=7'));
  assert.equal(detail.events.length, 2);
  assert.ok(detail.events.every(x => !x.page.includes('secret')));
  assert.ok(detail.events.every(x => !x.referrer.includes('private')));
  assert.equal(detail.visitor.ip, '', 'untrusted proxy headers are ignored');
  await assert.rejects(() => analytics.recordEvent({ ...event, eventType: 'execute' }, headers));
  assert.equal((await analytics.listVisitors(new URLSearchParams('search=nomatch'))).total, 0);
});
test('image validation rejects SVG, traversal and incompatible magic; safe images get generated names', async () => {
  assert.equal(typeof projects.uploadImages, 'function');
  await assert.rejects(() => projects.uploadImages([new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' })]));
  await assert.rejects(() => projects.uploadImages([new File(['not png'], 'x.png', { type: 'image/png' })]));
  const data = await sharp({ create: { width: 2600, height: 1300, channels: 3, background: '#aabbcc' } }).png().toBuffer();
  const [url] = await projects.uploadImages([new File([data], '../../x.png', { type: 'image/png' })]);
  assert.match(url, /^\/media\/[a-f0-9-]+\.webp$/);
  const saved = await projects.readMedia(url.slice(7));
  const meta = await sharp(saved.data).metadata();
  assert.equal(saved.contentType, 'image/webp');
  assert.equal(meta.width, 2200);
  assert.equal(meta.height, 1100);
  assert.equal(meta.format, 'webp');
  const before = await fs.readdir(path.join(dir, 'uploads'));
  await assert.rejects(() => projects.uploadImages([new File([data], 'good.png'), new File(['broken'], 'bad.png')]));
  assert.deepEqual(await fs.readdir(path.join(dir, 'uploads')), before);
  await assert.rejects(() => projects.uploadImages([new File([Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0])], 'bad.png')]));
  await assert.rejects(() => projects.readMedia('../projects.json'));
});
test('same-origin requests and bounded bodies reject cross-site and oversized submissions', async () => {
  assert.equal(typeof http.assertOrigin, 'function');
  assert.doesNotThrow(() => http.assertOrigin(new Request('https://site.test/api', { headers: { origin: 'https://site.test' } })));
  assert.throws(() => http.assertOrigin(new Request('https://site.test/api', { headers: { origin: 'https://evil.test' } })));
  await assert.rejects(() => http.readJson(new Request('https://site.test/api', { method: 'POST', body: 'x'.repeat(100) }), 20));
});

test('structurally corrupt project rows cannot be overwritten during save', async () => {
  const cover = (await projects.getProjects())[0].cover;
  const broken = JSON.stringify([{ slug: 'broken-project', images: [] }]);
  await fs.writeFile(path.join(dir, 'projects.json'), broken);
  await assert.rejects(() => projects.saveProject({ title: 'New', categorySlug: 'kitchens', images: [cover], published: true }));
  assert.equal(await fs.readFile(path.join(dir, 'projects.json'), 'utf8'), broken);
});
test('bad dates are rejected; expiry filters retained analytics; rate limits block excess requests', async () => {
  await assert.rejects(() => analytics.listVisitors(new URLSearchParams('from=bad-date')));
  await assert.rejects(() => analytics.listVisitors(new URLSearchParams('from=2026-12-01&to=2026-01-01')));
  const key = 'test-' + Date.now();
  http.rateLimit(key, 1);
  assert.throws(() => http.rateLimit(key, 1), /Слишком много/);
  await fs.writeFile(path.join(dir, 'analytics.json'), JSON.stringify([{ id: 'old-event', timestamp: '2020-01-01T00:00:00.000Z', visitorId: 'old-visitor', sessionId: 'old-session', eventType: 'page_view', page: '/', referrer: '', locale: '', target: '', device: '', browser: '', ip: '', source: '', bot: false }]));
  assert.equal((await analytics.listVisitors(new URLSearchParams('from=2020-01-01'))).total, 0);
});
test('production writes require explicit durable storage configuration', async () => {
  const old = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  delete process.env.ADMIN_DATA_DIR;
  try { assert.throws(() => store.dataDir(true), /ADMIN_DATA_DIR/); }
  finally { process.env.ADMIN_DATA_DIR = dir; if (old === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = old; }
});
test('structurally corrupt analytics rows fail on read and remain untouched on event write', async () => {
  const broken = '[{}]';
  await fs.writeFile(path.join(dir, 'analytics.json'), broken);
  await assert.rejects(() => analytics.listVisitors(new URLSearchParams()));
  await assert.rejects(() => analytics.recordEvent({ visitorId: 'visitor-12345678', sessionId: 'session-12345678', eventType: 'page_view', page: '/' }, new Headers()));
  assert.equal(await fs.readFile(path.join(dir, 'analytics.json'), 'utf8'), broken);
});
test('admin login requires the correct username as well as the password', () => {
  assert.equal(typeof auth.checkCredentials, 'function');
  assert.equal(auth.checkCredentials('admin', 'correct-password'), true);
  assert.equal(auth.checkCredentials('other', 'correct-password'), false);
  assert.equal(auth.checkCredentials(undefined, 'correct-password'), false);
  assert.equal(auth.checkCredentials('admin', 'wrong-password'), false);
});
test('configured primary and exact Railway public domains accept same-site events behind a proxy', () => {
  const oldSite = process.env.SITE_ORIGIN;
  const oldRailway = process.env.RAILWAY_PUBLIC_DOMAIN;
  process.env.SITE_ORIGIN = 'https://primary.example';
  process.env.RAILWAY_PUBLIC_DOMAIN = 'portfolio-production.up.railway.app';
  const request = (origin, extra = {}) => new Request('http://internal:8080/api/public/analytics/event', { headers: { ...(origin ? { origin } : {}), ...extra } });
  try {
    assert.doesNotThrow(() => http.assertOrigin(request('https://primary.example')));
    assert.doesNotThrow(() => http.assertOrigin(request('https://portfolio-production.up.railway.app')));
    assert.throws(() => http.assertOrigin(request('https://other.up.railway.app')));
    assert.throws(() => http.assertOrigin(request('http://portfolio-production.up.railway.app')));
    assert.throws(() => http.assertOrigin(request('https://evil.example', { 'x-forwarded-host': 'portfolio-production.up.railway.app' })));
    assert.throws(() => http.assertOrigin(request(undefined)));
  } finally {
    if (oldSite === undefined) delete process.env.SITE_ORIGIN; else process.env.SITE_ORIGIN = oldSite;
    if (oldRailway === undefined) delete process.env.RAILWAY_PUBLIC_DOMAIN; else process.env.RAILWAY_PUBLIC_DOMAIN = oldRailway;
  }
});
test('three public page visits from one browser count as three views and one visitor', async () => {
  for (const page of ['/', '/portfolio', '/partners']) {
    await analytics.recordEvent({ visitorId: 'same-browser-123', sessionId: 'same-session-123', eventType: 'page_view', page }, new Headers({ 'user-agent': 'Mozilla/5.0 Chrome/131.0' }));
  }
  const result = await analytics.listVisitors(new URLSearchParams());
  assert.equal(result.summary.uniqueVisitors, 1);
  assert.equal(result.summary.sessions, 1);
  assert.equal(result.summary.pageViews, 3);
});
test('explicit additional origins work without relying on Railway runtime hostname metadata', () => {
  const previous = { site: process.env.SITE_ORIGIN, railway: process.env.RAILWAY_PUBLIC_DOMAIN, additional: process.env.ADDITIONAL_SITE_ORIGINS };
  process.env.SITE_ORIGIN = 'https://primary.example';
  delete process.env.RAILWAY_PUBLIC_DOMAIN;
  process.env.ADDITIONAL_SITE_ORIGINS = 'https://secondary.example, https://portfolio-production.up.railway.app';
  const request = origin => new Request('http://internal:8080/api/public/analytics/event', { headers: { origin } });
  try {
    for (const origin of ['https://primary.example', 'https://secondary.example', 'https://portfolio-production.up.railway.app']) assert.doesNotThrow(() => http.assertOrigin(request(origin)));
    for (const origin of ['https://evil.example', 'https://other.up.railway.app', 'http://secondary.example']) assert.throws(() => http.assertOrigin(request(origin)));
  } finally {
    for (const [name, value] of [['SITE_ORIGIN', previous.site], ['RAILWAY_PUBLIC_DOMAIN', previous.railway], ['ADDITIONAL_SITE_ORIGINS', previous.additional]]) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});

test('storage exhaustion returns an actionable 507 response', async () => {
  const response = http.apiError(Object.assign(new Error('disk full'), { code: 'ENOSPC' }));
  assert.equal(response.status, 507);
  assert.match((await response.json()).error, /Хранилище заполнено/);
});

test('original photos up to 100 MiB are accepted for browser compression', () => {
  const limits = require('../.test-build/lib/admin-upload-limits.js');
  const file = size => ({ size, type: 'image/jpeg' });
  for (const size of [8, 9, 40, 41, 100]) assert.doesNotThrow(() => limits.validateOriginalPhoto(file(size * 1024 * 1024)));
  assert.throws(() => limits.validateOriginalPhoto(file(100 * 1024 * 1024 + 1)), /100/);
  assert.throws(() => limits.validateOriginalPhoto(file(0)));
  assert.throws(() => limits.validateOriginalPhoto({ size: 10, type: 'image/svg+xml' }));
});

test('bulk publication changes only selected drafts and preserves their metadata', async () => {
  const base = (await projects.getProjects())[0];
  const a = await projects.saveProject({ title: 'A', description: 'Details', categorySlug: 'kitchens', images: [base.cover], published: false, order: 10 });
  const b = await projects.saveProject({ title: 'B', categorySlug: 'bathrooms', images: [base.cover], published: false, order: 20 });
  const c = await projects.saveProject({ title: 'C', categorySlug: 'wardrobes', images: [base.cover], published: false });
  await projects.saveProject({ ...base, published: false });
  const selected = await projects.publishProjects([a.slug, b.slug, base.slug]);
  assert.equal(selected.length, 3);
  assert.deepEqual(selected.find(p => p.slug === a.slug), { ...a, published: true });
  assert.deepEqual(selected.find(p => p.slug === b.slug), { ...b, published: true });
  const live = await projects.getProjects();
  assert.ok([a, b, base].every(p => live.some(row => row.slug === p.slug)));
  assert.ok(!live.some(p => p.slug === c.slug));
  assert.deepEqual(await projects.publishProjects([a.slug]), [{ ...a, published: true }]);
});
test('bulk publication rejects invalid and missing selections without partial writes', async () => {
  const cover = (await projects.getProjects())[0].cover;
  const draft = await projects.saveProject({ title: 'Draft', categorySlug: 'kitchens', images: [cover], published: false });
  const before = await fs.readFile(path.join(dir, 'projects.json'), 'utf8');
  for (const invalid of [null, [], [draft.slug, draft.slug], [draft.slug, '../bad'], [draft.slug, 'unknown-project'], [false]]) {
    await assert.rejects(() => projects.publishProjects(invalid));
    assert.equal(await fs.readFile(path.join(dir, 'projects.json'), 'utf8'), before);
  }
  assert.ok(!(await projects.getProjects()).some(p => p.slug === draft.slug));
});
test('bulk publication preserves concurrent edits and rejects missing media atomically', async () => {
  const cover = (await projects.getProjects())[0].cover;
  const a = await projects.saveProject({ title: 'Draft A', categorySlug: 'kitchens', images: [cover], published: false });
  const raw = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#ffffff' } }).png().toBuffer();
  const [image] = await projects.uploadImages([new File([raw], 'photo.png')]);
  const b = await projects.saveProject({ title: 'Draft B', categorySlug: 'bathrooms', images: [image], published: false });
  await fs.unlink(path.join(dir, 'uploads', image.slice(7)));
  const before = await fs.readFile(path.join(dir, 'projects.json'), 'utf8');
  await assert.rejects(() => projects.publishProjects([a.slug, b.slug]));
  assert.equal(await fs.readFile(path.join(dir, 'projects.json'), 'utf8'), before);
  await projects.saveProject({ ...a, title: 'Edited title', description: 'New description' });
  await projects.publishProjects([a.slug]);
  const saved = (await projects.getProjects()).find(p => p.slug === a.slug);
  assert.equal(saved.title, 'Edited title');
  assert.equal(saved.description, 'New description');
});

test('hero settings preserve photo order and mobile crop, reject invalid selections and hide unpublished or removed photos', async () => {
  const hero = require('../.test-build/lib/admin-hero.js');
  const cover = (await projects.getProjects())[0].cover;
  const kitchen = await projects.saveProject({ title: 'Featured kitchen', categorySlug: 'kitchens', images: [cover], published: true });
  const raw = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#aabbcc' } }).png().toBuffer();
  const [image] = await projects.uploadImages([new File([raw], 'hero.png')]);
  const second = await projects.saveProject({ title: 'Second kitchen', categorySlug: 'kitchens', images: [image], published: true });
  const bathroom = await projects.saveProject({ title: 'Bathroom', categorySlug: 'bathrooms', images: [cover], published: true });
  const first = { slug: kitchen.slug, image: cover, mobilePosition: 'left' };
  const last = { slug: second.slug, image, mobilePosition: 'right' };
  assert.deepEqual(await hero.getHeroPhotos(await projects.getProjects()), []);
  await hero.saveHeroPhotos([last, first]);
  assert.deepEqual(await hero.readHeroPhotos(), [last, first]);
  assert.deepEqual(await hero.getHeroPhotos(await projects.getProjects()), [last, first]);
  for (const invalid of [[first, first], [first, { ...last, mobilePosition: 'invalid' }], [{ ...first, slug: bathroom.slug }], [{ ...last, image: 'https://external.test/photo.jpg' }], [{ ...first, slug: 'missing' }], null]) {
    await assert.rejects(() => hero.saveHeroPhotos(invalid));
    assert.deepEqual(await hero.readHeroPhotos(), [last, first]);
  }
  await projects.saveProject({ ...kitchen, published: false });
  assert.deepEqual(await hero.getHeroPhotos(await projects.getProjects()), [last]);
  await assert.rejects(() => hero.saveHeroPhotos([first]));
  await projects.saveProject({ ...second, images: [cover] });
  assert.deepEqual(await hero.getHeroPhotos(await projects.getProjects()), []);
  await hero.saveHeroPhotos([]);
  assert.deepEqual(await hero.readHeroPhotos(), []);
});
test('corrupt hero settings do not break public homepage and are not overwritten', async () => {
  const hero = require('../.test-build/lib/admin-hero.js');
  const broken = '[{"slug":"bad"}]';
  await fs.writeFile(path.join(dir, 'hero.json'), broken);
  assert.deepEqual(await hero.getHeroPhotos(await projects.getProjects()), []);
  await assert.rejects(() => hero.saveHeroPhotos([]));
  assert.equal(await fs.readFile(path.join(dir, 'hero.json'), 'utf8'), broken);
});

test('featured homepage settings preserve order and exclude drafts after publication changes', async () => {
  const featured = require('../.test-build/lib/admin-featured.js');
  const cover = (await projects.getProjects())[0].cover;
  const a = await projects.saveProject({ title: 'Featured A', categorySlug: 'kitchens', images: [cover], published: true });
  const b = await projects.saveProject({ title: 'Featured B', categorySlug: 'wardrobes', images: [cover], published: true });
  const draft = await projects.saveProject({ title: 'Hidden', categorySlug: 'bathrooms', images: [cover], published: false });
  assert.deepEqual(await featured.readFeaturedProjects(), []);
  const defaults = await featured.getFeaturedProjects(await projects.getProjects());
  assert.equal(new Set(defaults.map(p => p.categorySlug)).size, defaults.length);
  assert.ok(!defaults.some(p => p.slug === draft.slug));
  await featured.saveFeaturedProjects([b.slug, a.slug]);
  assert.deepEqual((await featured.getFeaturedProjects(await projects.getProjects())).map(p => p.slug), [b.slug, a.slug]);
  for (const invalid of [null, [a.slug, a.slug], [draft.slug], ['missing'], Array(7).fill(a.slug)]) {
    await assert.rejects(() => featured.saveFeaturedProjects(invalid));
    assert.deepEqual(await featured.readFeaturedProjects(), [b.slug, a.slug]);
  }
  await projects.saveProject({ ...b, published: false });
  assert.deepEqual((await featured.getFeaturedProjects(await projects.getProjects())).map(p => p.slug), [a.slug]);
  await featured.saveFeaturedProjects([]);
  assert.deepEqual(await featured.readFeaturedProjects(), []);
});
test('corrupt featured settings fall back safely without overwriting existing data', async () => {
  const featured = require('../.test-build/lib/admin-featured.js');
  const broken = '{"bad":true}';
  await fs.writeFile(path.join(dir, 'featured-projects.json'), broken);
  const published = await projects.getProjects();
  assert.deepEqual(await featured.getFeaturedProjects(published), featured.resolveFeaturedProjects([], published));
  await assert.rejects(() => featured.saveFeaturedProjects([]));
  assert.equal(await fs.readFile(path.join(dir, 'featured-projects.json'), 'utf8'), broken);
});

test('homepage photos are independent of featured projects and other photo slots', async () => {
  const home = require('../.test-build/lib/admin-home-photos.js');
  const featured = require('../.test-build/lib/admin-featured.js');
  const cover = (await projects.getProjects())[0].cover;
  const a = await projects.saveProject({ title: 'Kitchen', categorySlug: 'kitchens', images: [cover], published: true });
  const b = await projects.saveProject({ title: 'Wardrobe', categorySlug: 'wardrobes', images: [cover], published: true });
  const first = { slug: a.slug, image: cover, mobilePosition: 'center' };
  const second = { slug: b.slug, image: cover, mobilePosition: 'center' };
  await home.saveHomePhoto('about', [second]);
  await home.saveHomePhoto('kitchens', [first]);
  await featured.saveFeaturedProjects([a.slug]);
  assert.deepEqual(await home.getHomePhotos(await projects.getProjects()), { about: second, kitchens: first });
  await featured.saveFeaturedProjects([b.slug]);
  assert.deepEqual(await home.getHomePhotos(await projects.getProjects()), { about: second, kitchens: first });
  for (const invalid of [[second], [first, first], [{ ...first, image: 'https://external.test/photo.jpg' }], null]) {
    await assert.rejects(() => home.saveHomePhoto('kitchens', invalid));
    assert.deepEqual(await home.readHomePhoto('kitchens'), [first]);
  }
  await projects.saveProject({ ...b, published: false });
  assert.deepEqual(await home.getHomePhotos(await projects.getProjects()), { kitchens: first });
  await home.saveHomePhoto('kitchens', []);
  assert.deepEqual(await home.getHomePhotos(await projects.getProjects()), {});
  assert.deepEqual(await home.readHomePhoto('about'), [second]);
});
test('invalid homepage photo slot names and corrupt settings do not leak into public display', async () => {
  const home = require('../.test-build/lib/admin-home-photos.js');
  assert.equal(home.isHomePhotoSlot('../bad'), false);
  assert.equal(home.isHomePhotoSlot('about'), true);
  const broken = '{"invalid":true}';
  await fs.writeFile(path.join(dir, 'home-photo-about.json'), broken);
  assert.deepEqual(await home.getHomePhotos(await projects.getProjects()), {});
  await assert.rejects(() => home.saveHomePhoto('about', []));
  assert.equal(await fs.readFile(path.join(dir, 'home-photo-about.json'), 'utf8'), broken);
});

test('mixed furniture project remains one published project and appears in each selected category', async () => {
  const cat = require('../.test-build/data/project-categories.js');
  const originals = await projects.getProjects();
  const first = originals[0].cover;
  const second = originals.flatMap(p => p.images).find(image => image !== first);
  assert.ok(second);
  const draft = await projects.saveProject({ title: 'Kitchen and wardrobe', categorySlug: 'kitchens', categorySlugs: ['kitchens','wardrobes'], images: [first, second], photoCategories: { [second]: 'wardrobes' }, published: false });
  assert.ok(!(await projects.getProjects()).some(p => p.slug === draft.slug));
  await projects.publishProjects([draft.slug]);
  const published = await projects.getProjects();
  const mixed = published.find(p => p.slug === draft.slug);
  assert.deepEqual(cat.projectCategories(mixed), ['kitchens','wardrobes']);
  assert.deepEqual(cat.categoryPhotos(mixed,'kitchens'), [first]);
  assert.deepEqual(cat.categoryPhotos(mixed,'wardrobes'), [second]);
  assert.equal(cat.categoryCover(mixed,'wardrobes'), second);
  assert.ok(cat.filterPortfolio(published,'kitchens').some(p => p.slug === draft.slug));
  assert.ok(cat.filterPortfolio(published,'wardrobes').some(p => p.slug === draft.slug));
  assert.ok(!cat.filterPortfolio(published,'bathrooms').some(p => p.slug === draft.slug));
  assert.equal(cat.filterPortfolio(published,'').filter(p => p.slug === draft.slug).length, 1);
  assert.equal(cat.orderPortfolio(published,[draft.slug])[0].slug, draft.slug);
  assert.deepEqual(cat.projectCategories(originals[0]), [originals[0].categorySlug]);
  const edited = await projects.saveProject({ ...mixed, title: 'Edited mixed order', categorySlugs: undefined, photoCategories: undefined });
  assert.equal(edited.slug,draft.slug);
  assert.deepEqual(edited.categorySlugs,['kitchens','wardrobes']);
  assert.deepEqual(edited.photoCategories,{ [second]: 'wardrobes' });
  assert.deepEqual(edited.images,[first,second]);
});
test('mixed category validation rejects invalid category and image assignments without changing the catalog', async () => {
  const cover = (await projects.getProjects())[0].cover;
  const p = await projects.saveProject({ title: 'Mixed', categorySlug: 'kitchens', categorySlugs: ['kitchens','wardrobes'], images: [cover], photoCategories: { [cover]: 'wardrobes' }, published: true });
  const before = await fs.readFile(path.join(dir,'projects.json'),'utf8');
  for (const patch of [{categorySlugs: []},{categorySlugs: ['wardrobes']},{categorySlugs: ['kitchens','kitchens']},{categorySlugs: ['kitchens','invalid']},{photoCategories: {[cover]:'bathrooms'}},{photoCategories: {'/unknown.jpg':'kitchens'}}]) {
    await assert.rejects(() => projects.saveProject({...p,...patch}));
    assert.equal(await fs.readFile(path.join(dir,'projects.json'),'utf8'),before);
  }
  const hero = require('../.test-build/lib/admin-hero.js');
  const home = require('../.test-build/lib/admin-home-photos.js');
  const photo = {slug:p.slug,image:cover,mobilePosition:'center'};
  await home.saveHomePhoto('wardrobes',[photo]);
  await assert.rejects(() => hero.saveHeroPhotos([photo]));
  await assert.rejects(() => home.saveHomePhoto('kitchens',[photo]));
  assert.deepEqual((await home.getHomePhotos(await projects.getProjects())).wardrobes,photo);
  await projects.saveProject({...p,categorySlugs:['kitchens'],photoCategories:{}});
  assert.equal((await home.getHomePhotos(await projects.getProjects())).wardrobes,undefined);
});

test('portfolio navigation keeps category, language, layout and return anchor for mixed projects', () => {
  const nav = require('../.test-build/data/portfolio-navigation.js');
  const project = { slug: 'mixed-1', categorySlug: 'kitchens', categorySlugs: ['kitchens','wardrobes'] };
  assert.equal(nav.portfolioHref('wardrobes','compact','ru'), '/portfolio?category=wardrobes&view=compact&lang=ru');
  assert.equal(nav.portfolioHref('','compact','lv'), '/portfolio?view=compact');
  assert.equal(nav.portfolioHref('invalid','invalid','lv'), '/portfolio');
  assert.equal(nav.projectReturnHref(project,'wardrobes','compact','en'), '/portfolio?category=wardrobes&view=compact&lang=en#project-mixed-1');
  assert.equal(nav.projectReturnHref(project,'all','large','lv'), '/portfolio#project-mixed-1');
  assert.equal(nav.projectReturnHref(project,'bathrooms','large','lv'), '/portfolio?category=kitchens#project-mixed-1');
  assert.equal(nav.languageHref('/portfolio','category=wardrobes&view=compact&lang=ru','lv','#project-mixed-1'), '/portfolio?category=wardrobes&view=compact#project-mixed-1');
  assert.equal(nav.languageHref('/projects/mixed-1','from=wardrobes&view=compact','en'), '/projects/mixed-1?from=wardrobes&view=compact&lang=en');
});

test('portfolio carousel snaps to valid slides and distinguishes drags from clicks', () => {
  const { slideIndex, dragSlide } = require('../.test-build/data/portfolio-carousel.js');
  assert.equal(slideIndex(220, 320, 3), 1);
  assert.equal(slideIndex(-100, 320, 3), 0);
  assert.equal(slideIndex(10000, 320, 3), 2);
  assert.equal(slideIndex(100, 0, 3), 0);
  assert.equal(dragSlide(320, -15, 320, 3), 1);
  assert.equal(dragSlide(320, -80, 320, 3), 2);
  assert.equal(dragSlide(320, 80, 320, 3), 0);
  assert.equal(dragSlide(640, -200, 320, 3), 2);
  assert.equal(dragSlide(0, 200, 320, 3), 0);
  assert.equal(dragSlide(0, -200, 320, 1), 0);
});

test('fullscreen photo zoom preserves focal point, clamps scale and prevents overscroll', () => {
  const { clampTransform, zoomAt, initialTransform } = require('../.test-build/data/photo-zoom.js');
  const bounds = { width: 400, height: 600, imageWidth: 800, imageHeight: 600 };
  assert.deepEqual(clampTransform({ scale: .5, x: 100, y: 100 }, bounds), initialTransform);
  const zoomed = zoomAt(initialTransform, 3, { x: 40, y: 30 }, { x: 40, y: 30 }, bounds);
  assert.deepEqual(zoomed, { scale: 3, x: -80, y: -60 });
  assert.deepEqual(clampTransform({ scale: 3, x: 999, y: -999 }, bounds), { scale: 3, x: 400, y: -150 });
  assert.deepEqual(zoomAt(zoomed, 1/3, { x: 40, y: 30 }, { x: 40, y: 30 }, bounds), initialTransform);
  assert.equal(clampTransform({ scale: 10, x: 0, y: 0 }, bounds).scale, 5);
});

test('shared project links preserve language without portfolio filters or preview state', () => {
  const { projectShareUrl } = require('../.test-build/data/project-share.js');
  const origin = 'https://virtuves.heysmart.lv';
  assert.equal(projectShareUrl(origin, 'kitchen-1', 'lv'), origin + '/projects/kitchen-1');
  assert.equal(projectShareUrl(origin, 'kitchen-1', 'ru'), origin + '/projects/kitchen-1?lang=ru');
  assert.equal(projectShareUrl(origin, 'kitchen-1', 'en'), origin + '/projects/kitchen-1?lang=en');
  assert.equal(projectShareUrl(origin, 'a?view=compact#x', 'lv'), origin + '/projects/a%3Fview%3Dcompact%23x');
});

test('fullscreen swipe follows the finger and snaps only to available neighboring photos', () => {
  const { swipeOffset, swipeDirection } = require('../.test-build/data/photo-zoom.js');
  assert.equal(swipeOffset(-110, 400, 1, 3), -110);
  assert.equal(swipeOffset(500, 400, 1, 3), 400);
  assert.equal(swipeOffset(100, 400, 0, 3), 22);
  assert.equal(swipeOffset(-100, 400, 2, 3), -22);
  assert.equal(swipeOffset(100, 400, 0, 1), 0);
  assert.equal(swipeDirection(-120, 10, 400, 1, 3), 1);
  assert.equal(swipeDirection(120, 10, 400, 1, 3), -1);
  assert.equal(swipeDirection(-30, 0, 400, 1, 3), 0);
  assert.equal(swipeDirection(-120, 140, 400, 1, 3), 0);
  assert.equal(swipeDirection(-120, 0, 400, 2, 3), 0);
  assert.equal(swipeDirection(120, 0, 400, 0, 3), 0);
  assert.equal(swipeDirection(-120, 0, 400, 0, 1), 0);
});

test('optional project details are trimmed, preserved by older clients and explicitly clearable', async () => {
  const cover = (await projects.getProjects())[0].cover;
  const p = await projects.saveProject({ title: 'Details test', categorySlug: 'kitchens', images: [cover], published: true, details: { materials: ' Oak ', price: ' ', duration: '6 weeks' } });
  assert.deepEqual(p.details, { materials: 'Oak', duration: '6 weeks' });
  const oldClient = await projects.saveProject({ ...p, details: undefined });
  assert.deepEqual(oldClient.details, p.details);
  const before = await fs.readFile(path.join(dir, 'projects.json'), 'utf8');
  for (const invalid of [null, [], { unknown: 'x' }, { price: 100 }, { materials: 'x'.repeat(301) }]) {
    await assert.rejects(() => projects.saveProject({ ...p, details: invalid }));
    assert.equal(await fs.readFile(path.join(dir, 'projects.json'), 'utf8'), before);
  }
  const cleared = await projects.saveProject({ ...p, details: {} });
  assert.equal(cleared.details, undefined);
});
test('related projects use overlapping categories and inquiry resolves only the published snapshot', () => {
  const { relatedProjects, inquiryProject, cleanProjectDetails } = require('../.test-build/data/project-details.js');
  const current = { slug: 'current', categorySlug: 'kitchens', categorySlugs: ['kitchens', 'wardrobes'] };
  const wardrobe = { slug: 'wardrobe', categorySlug: 'wardrobes' };
  const mixed = { slug: 'mixed', categorySlug: 'kitchens', categorySlugs: ['kitchens', 'wardrobes'] };
  const kitchen = { slug: 'kitchen', categorySlug: 'kitchens' };
  const bath = { slug: 'bath', categorySlug: 'bathrooms' };
  const list = [current, wardrobe, bath, mixed, kitchen, { ...kitchen, slug: 'another' }];
  assert.deepEqual(relatedProjects(current, list).map(p => p.slug), ['mixed','kitchen','another']);
  assert.deepEqual(relatedProjects(bath, list), []);
  assert.equal(inquiryProject(list,'mixed'), mixed);
  assert.equal(inquiryProject(list,'unpublished'), undefined);
  assert.equal(inquiryProject(list,['mixed']), undefined);
  assert.deepEqual(cleanProjectDetails({ materials: '  ', features: ' detail ' }), { features: 'detail' });
});

test('public titles localize independently and preserve internal names, URLs and photos', async () => {
  const { localizeProject } = require('../.test-build/data/project-i18n.js');
  const { projectPublicTitles } = require('../.test-build/data/project-public-titles.js');
  const base = (await projects.getProjects()).find(p => p.slug === 'wardrobes-skapis-13');
  assert.equal(localizeProject(base, 'lv').title, 'Nakts atspulgs');
  assert.equal(localizeProject(base, 'ru').title, 'Ночное отражение');
  assert.equal(localizeProject(base, 'en').title, 'Night Reflection');
  const edited = await projects.saveProject({ ...base, publicTitles: { lv: ' Jauns nosaukums ', ru: 'Новое название', en: 'New Name' } });
  assert.deepEqual([edited.title,edited.sourceName,edited.slug,edited.images,edited.cover], [base.title,base.sourceName,base.slug,base.images,base.cover]);
  assert.equal(localizeProject(edited,'lv').title,'Jauns nosaukums');
  const oldClient = await projects.saveProject({ ...edited, publicTitles: undefined });
  assert.deepEqual(oldClient.publicTitles, edited.publicTitles);
  assert.equal(localizeProject((await projects.getProjects()).find(p => p.slug === base.slug),'en').title,'New Name');
  const partial = await projects.saveProject({ ...edited, publicTitles: { en: 'Only English', ru: ' ' } });
  assert.equal(localizeProject(partial,'en').title,'Only English');
  assert.equal(localizeProject(partial,'ru').title,base.title);
  const cleared = await projects.saveProject({ ...partial, publicTitles: {} });
  assert.deepEqual(projectPublicTitles(cleared),{});
  assert.equal(localizeProject(cleared,'en').title,base.title);
  for (const invalid of [null, [], 'title', { de:'No' }, { lv:42 }, { en:'x'.repeat(161) }]) {
    await assert.rejects(() => projects.saveProject({ ...edited, publicTitles: invalid }));
  }
  // Uploaded records get defaults without needing a copy of their production data.
  const uploaded = { ...base, slug:'kitchens-88375f64-5af2-4fc7-a1c6-0c8f9c694068', publicTitles:undefined, title:'Internal upload', managed:true };
  assert.equal(localizeProject(uploaded,'en').title,'Light Frame');
  assert.equal(uploaded.title,'Internal upload');
});

test('review seed covers every audited live project without importing production records', async () => {
  const audit = require('../docs/project-title-photo-audit.json');
  const seeds = require('../data/project-public-titles.json');
  const { localizeProject } = require('../.test-build/data/project-i18n.js');
  const base = (await projects.getProjects())[0];
  assert.equal(audit.projects.length,73);
  assert.equal(audit.projects.reduce((n,p) => n+p.photos.length,0),320);
  assert.deepEqual(Object.keys(seeds).sort(),audit.projects.map(p => p.slug).sort());
  for (const lang of ['lv','ru','en']) {
    assert.equal(new Set(Object.values(seeds).map(t => t[lang])).size,73);
    for (const p of audit.projects) assert.equal(localizeProject({ ...base,slug:p.slug,title:p.internalTitle,publicTitles:undefined },lang).title,p.publicTitles[lang]);
  }
  assert.equal((await projects.getProjects()).length,30);
  // Exercise the runtime merge of an existing uploaded record, not only direct localization.
  const uploaded = { ...base, slug:audit.projects[0].slug,title:audit.projects[0].internalTitle,managed:true,publicTitles:undefined };
  await fs.writeFile(path.join(dir,'projects.json'),JSON.stringify([uploaded]));
  const merged = (await projects.listAdminProjects()).find(p => p.slug===uploaded.slug);
  assert.deepEqual(merged.publicTitles,seeds[uploaded.slug]);
  await projects.saveProject({...merged, publicTitles:undefined});
  const stored = JSON.parse(await fs.readFile(path.join(dir,'projects.json'),'utf8'))[0];
  assert.deepEqual(stored.publicTitles,seeds[uploaded.slug]);
  assert.equal(stored.title,uploaded.title);
});
