import asyncio, sys
from playwright.async_api import async_playwright
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']
async def wait_report(pg, n):
    for i in range(150):
        await pg.wait_for_timeout(2000)
        if len(await pg.query_selector_all('.report')) >= n: return
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS+['--use-file-for-fake-audio-capture=/home/claude/piano-teacher-project-beta-testing/test/a4_-45.wav'])
        ctx = await b.new_context(viewport={'width':1280,'height':820}, permissions=['microphone'])
        pg = await ctx.new_page(); logs=[]
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        pg.on('console', lambda m: logs.append(m.type+': '+m.text) if m.type=='error' else None)
        await pg.goto('http://localhost:8765/index.html?dev'); await pg.evaluate("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(5000)
        # 1) upload detuned take without tuning
        await pg.set_input_files('#file', 'test/flat45.wav'); await wait_report(pg, 1); await pg.wait_for_timeout(2500)
        log = await pg.inner_text('#log'); i = log.find('Take 1'); print('--- TAKE 1 (no tuning):', log[i:i+500].replace('\n',' | '))
        btn = pg.locator('button', has_text='Use ')
        print('tuning suggestion buttons:', await btn.count())
        if await btn.count(): await btn.first.click(); await pg.wait_for_timeout(500)
        await pg.set_input_files('#file', 'test/flat45.wav'); await wait_report(pg, 2); await pg.wait_for_timeout(2500)
        log = await pg.inner_text('#log'); i = log.find('Take 2'); print('--- TAKE 2 (tuned):', log[i:i+400].replace('\n',' | '))
        # 2) chat scroll
        sc = await pg.evaluate("(()=>{const l=document.querySelector('#log'); const h=[l.scrollHeight,l.clientHeight]; l.scrollTop=0; const a=l.scrollTop; l.scrollTop=99999; return [...h,a,l.scrollTop]})()")
        print('log scrollHeight, clientHeight, top-after-reset, top-after-scroll:', sc)
        # 3) you vs score
        cmp = pg.locator('.report >> text=You vs. score')
        if await cmp.count(): await cmp.first.click(); await pg.wait_for_timeout(1500); print('playing label:', await pg.inner_text('#playing'))
        # 4) tap a bar -> start chip
        box = await pg.evaluate("(()=>{const r=document.querySelector('#n'+document.querySelector('.nh').id.slice(1)).getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height/2]})()")
        await pg.locator('#stopPlay').click() if await pg.locator('#playing').is_visible() else None
        await pg.mouse.click(box[0]+40, box[1]); await pg.wait_for_timeout(300)
        print('start chip:', await pg.inner_text('#startChip') if await pg.locator('#startChip').is_visible() else 'hidden')
        # 5) quick tune with fake mic playing A4 45 cents flat
        await pg.evaluate("document.querySelector('#calDlg').showModal()")
        await pg.click('#calTune'); await pg.wait_for_timeout(6000)
        print('tune result:', await pg.inner_text('#tuneRes'))
        await pg.screenshot(path='test/v4_cal.png')
        print('\n'.join(logs[-8:]))
        await b.close()
asyncio.run(main())
