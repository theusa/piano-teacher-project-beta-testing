import asyncio, time
from playwright.async_api import async_playwright
W='/home/claude/piano-teacher-project-beta-testing/test/'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+W+'ch_rh18.wav%noloop'])
        ctx = await b.new_context(viewport={'width':1280,'height':900}, permissions=['microphone'])
        pg = await ctx.new_page(); logs=[]
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        pg.on('console', lambda m: logs.append('ERR '+m.text) if m.type=='error' and '404' not in m.text else None)
        await pg.goto('http://localhost:8765/index.html'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(4000)
        print('TITLE', await pg.inner_text('#pieceTitle'), '|', await pg.inner_text('#pieceBy'))
        print('GREETING', (await pg.inner_text('#log'))[:300])
        await pg.click("text=It's new to me"); await pg.wait_for_timeout(500)
        print('PLAN', (await pg.inner_text('#plan'))[:500])
        await pg.screenshot(path=W+'plan1.png')
        await pg.click('#plan >> text=See all steps'); await pg.wait_for_timeout(500)
        rows = await pg.locator('#planBody .srowd').count(); print('ALL STEPS', rows)
        await pg.screenshot(path=W+'plan_all.png', full_page=True)
        await pg.click('#closePlan')
        for i in range(4):
            t = await pg.inner_text('#plan .pt'); await pg.click('#plan >> text=Skip'); await pg.wait_for_timeout(300); print('SKIPPED', t)
        print('NOW', await pg.inner_text('#plan .pt'))
        await pg.click('#gear'); await pg.wait_for_timeout(300)
        print('LEVEL', await pg.get_attribute('#level button[data-v=auto]', 'aria-pressed'), '|', await pg.inner_text('#levelNote'))
        await pg.screenshot(path=W+'plan_settings.png'); await pg.click('#closeSettings')
        t0=time.time()
        await pg.click('#plan >> text=Start')
        last=''
        for i in range(90):
            await pg.wait_for_timeout(1000)
            if await pg.locator('#practice').is_visible():
                st = (await pg.inner_text('#practice')).split('\n')[0:3]
                if str(st)!=last: print(round(time.time()-t0), st); last=str(st)
        log = await pg.inner_text('#log'); i=log.find('right hand alone'); print('LOG', log[i-20:i+900])
        await pg.screenshot(path=W+'plan_prac.png')
        await pg.click('#pracDone'); await pg.wait_for_timeout(800)
        # a recording, judged against this stage
        await pg.set_input_files('#file', W+'ch_mist18.wav')
        for i in range(150):
            await pg.wait_for_timeout(2000)
            if await pg.query_selector('.report'): break
        await pg.wait_for_timeout(1500)
        print('REPORT', (await pg.inner_text('.report'))[:900])
        print('PLAN AFTER', (await pg.inner_text('#plan'))[:200])
        await pg.screenshot(path=W+'plan_report.png')
        # switch piece
        await pg.click('#pieces'); await pg.wait_for_timeout(300); await pg.click('#pieceList >> text=Für Elise'); await pg.wait_for_timeout(5000)
        print('SWITCHED', await pg.inner_text('#pieceTitle'), '|', (await pg.inner_text('#log'))[:200], '| bars', await pg.evaluate('Object.keys(app?.bars||{}).length') if False else '')
        print('ERRORS', logs[-8:])
        await b.close()
asyncio.run(main())
