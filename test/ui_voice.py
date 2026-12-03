import asyncio, time, json
from playwright.async_api import async_playwright
W='/home/claude/piano-teacher-project-beta-testing/test/'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+W+'ch_mist18.wav%noloop'])
        ctx = await b.new_context(viewport={'width':1280,'height':900}, permissions=['microphone'])
        pg = await ctx.new_page(); logs=[]
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        pg.on('console', lambda m: logs.append(m.type+' '+m.text) if m.type in ('error','warning') and 'TUNNEL' not in m.text else None)
        await pg.goto('http://localhost:8765/index.html?piece=chopin-10-3'); await pg.evaluate('localStorage.clear()')
        await pg.evaluate("""localStorage.setItem('fe.settings', JSON.stringify({level:'auto',overrides:{},voice:true,stopSound:true}));
          localStorage.setItem('fe.ver', JSON.stringify('0.8.0'));
          localStorage.setItem('p.chopin-10-3.journey', JSON.stringify({declared:'new',bars:{},secTakes:{},done:{listen:1,map:1,hard:1,fingering:1},skipped:{},goalBpm:null,days:[],startedAt:1}));""")
        # count what the coach says out loud
        await pg.add_init_script("""window.__said=[]; const _s=speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak=(u)=>{window.__said.push(u.text); setTimeout(()=>u.onend&&u.onend(), 300);};""")
        await pg.reload(); await pg.wait_for_timeout(5000)
        print('PLAN', (await pg.inner_text('#plan .pt')))
        t0=time.time(); await pg.click('#listen')
        for i in range(60):
            await pg.wait_for_timeout(1000)
            if await pg.query_selector('.stop'): break
        print('STOPPED after', round(time.time()-t0), 's:', (await pg.inner_text('.stop'))[:300] if await pg.query_selector('.stop') else None)
        for i in range(30):
            await pg.wait_for_timeout(1000)
            if await pg.locator('#practice').is_visible(): break
        print('PRACTICE VISIBLE', await pg.locator('#practice').is_visible(), (await pg.inner_text('#practice')).split('\n')[:2] if await pg.locator('#practice').is_visible() else '')
        said = await pg.evaluate('window.__said')
        for s in said: print('SAID:', s[:220])
        await pg.screenshot(path=W+'voice.png')
        print('ERR', [l for l in logs if 'error' in l.lower()][-5:])
        await b.close()
asyncio.run(main())
