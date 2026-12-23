// Demo antrean per app (DEV, tanpa kunci, data dev): matikan WhatsApp & Claude, nyalakan Claude (klik 3x),
// nyalakan WhatsApp, batalkan Claude. Pemakaian: node scripts/demo/v9-app-queue.mjs
import { launch, shot, sleep } from './lib.mjs'
const { app, page } = await launch()
const say = (...a) => console.log('[v9]', ...a)
await page.getByRole('navigation', { name: 'Navigasi utama' }).waitFor()
// mulai bersih: semua antrean dev dibatalkan, WhatsApp & Claude dimatikan
const d0 = await page.evaluate(() => window.fortress.invoke('settings:get'))
for (const p of d0.pending) await page.evaluate((id) => window.fortress.invoke('settings:cancel', id), p.id)
await page.evaluate(() => window.fortress.invoke('settings:update', 'disabledApps', ['whatsapp', 'claude']))
await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: 'Pengaturan' }).first().click()
await sleep(1500)
const toggle = (name) => page.locator(`input[aria-label^="${name}"], input[aria-label="Izinkan ${name}"]`).first()
const state = async () => page.evaluate(() => window.fortress.invoke('settings:get').then((d) => ({ mati: d.settings.disabledApps, antrean: d.pending.map((p) => ({ v: p.value, jam: new Date(p.effectiveAt).toLocaleTimeString('id-ID') })) })))
for (let i = 0; i < 3; i++) { await toggle('Claude').click({ force: true }); await sleep(500) }
say('Claude diklik 3x:', JSON.stringify(await state()))
await toggle('WhatsApp').click({ force: true }); await sleep(700)
say('WhatsApp dinyalakan:', JSON.stringify(await state()))
await page.evaluate(() => document.querySelector('input[aria-label^="WhatsApp"]')?.closest('li')?.scrollIntoView({ block: 'center' }))
await sleep(400)
await shot(page, '96-antrean-app')
say('label di UI:', JSON.stringify(await page.locator('[role="status"]').allInnerTexts()))
await toggle('Claude').click({ force: true }); await sleep(700)
say('Claude dibatalkan:', JSON.stringify(await state()))
await page.evaluate(() => window.fortress.invoke('settings:get').then(async (d) => { for (const p of d.pending) await window.fortress.invoke('settings:cancel', p.id) }))
await app.close()
