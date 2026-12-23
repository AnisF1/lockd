// Ukur kelancaran browser Lockd (DEV, tanpa kunci): putar video YouTube 20 dtk lalu catat
// lag event loop proses utama, long task halaman, frame video yang jatuh, jumlah request, status GPU.
// Pemakaian: node scripts/demo/perf-browser.mjs <label>
import { launch, sleep, PROFILE } from './lib.mjs'
const label = process.argv[2] ?? 'run'
const { app, page } = await launch()
await sleep(2000)
const gpu = await app.evaluate(({ app }) => app.getGPUFeatureStatus())
await page.evaluate(() => window.fortress.invoke('browser:open', `https://www.youtube.com/@${PROFILE.web.channels[0]?.handle ?? 'khanacademy'}/videos`))
await sleep(9000)
// buka video pertama dari halaman channel
const yt = async (js) => app.evaluate(async ({ webContents }, js) => {
  const w = webContents.getAllWebContents().find((x) => /youtube\.com/.test(x.getURL()) && x.getType() === 'webview')
  return w ? w.executeJavaScript(js, true) : null
}, js)
const href = await yt(`(document.querySelector('a[href*="/watch?v="]')||{}).href||null`)
console.log(`[perf] video: ${href}`)
if (href) await yt(`location.href=${JSON.stringify(href)}`)
await sleep(8000)
await yt(`(()=>{const v=document.querySelector('video'); if(v){v.muted=true; v.play().catch(()=>{});} return !!v})()`)
// mulai pengukuran
await app.evaluate(({ session }) => {
  const g = globalThis
  g.__perf = { req: 0, lags: [], t: Date.now() }
  session.fromPartition('persist:fortress-web').webRequest.onCompleted(() => { g.__perf.req++ })
  const req = process.mainModule ? process.mainModule.require : globalThis.require
  const { monitorEventLoopDelay } = req('node:perf_hooks')
  g.__h = monitorEventLoopDelay({ resolution: 10 }); g.__h.enable()
})
await yt(`(()=>{window.__lt=0;window.__ltn=0;window.__ltmax=0;new PerformanceObserver(l=>{for(const e of l.getEntries()){window.__lt+=e.duration;window.__ltn++;window.__ltmax=Math.max(window.__ltmax,e.duration)}}).observe({type:'longtask'});const v=document.querySelector('video');window.__q0=v&&v.getVideoPlaybackQuality();return true})()`)
await sleep(20000)
const main = await app.evaluate(({ session }) => {
  const g = globalThis; g.__h.disable()
  session.fromPartition('persist:fortress-web').webRequest.onCompleted(null)
  const ms = (n) => +(n / 1e6).toFixed(1)
  return { requests: g.__perf.req, loopDelayMeanMs: ms(g.__h.mean), loopDelayP99Ms: ms(g.__h.percentile(99)), loopDelayMaxMs: ms(g.__h.max) }
})
const pg = await yt(`(()=>{const v=document.querySelector('video');const q=v&&v.getVideoPlaybackQuality();const q0=window.__q0||{droppedVideoFrames:0,totalVideoFrames:0};return {longTasks:window.__ltn,longTaskMs:Math.round(window.__lt),longTaskMaxMs:Math.round(window.__ltmax),videoPlaying:!!v&&!v.paused,currentTime:v?+v.currentTime.toFixed(1):null,framesDecoded:q?q.totalVideoFrames-q0.totalVideoFrames:null,framesDropped:q?q.droppedVideoFrames-q0.droppedVideoFrames:null}})()`)
console.log(`[perf] ${label} GPU: video_decode=${gpu.video_decode} gpu_compositing=${gpu.gpu_compositing} rasterization=${gpu.rasterization}`)
console.log(`[perf] ${label} MAIN ${JSON.stringify(main)}`)
console.log(`[perf] ${label} PAGE ${JSON.stringify(pg)}`)
await app.close()
