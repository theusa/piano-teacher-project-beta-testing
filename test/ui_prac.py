import asyncio, time
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture=/home/claude/piano-teacher-project-beta-testing/test/prac.wav%noloop'])
        ctx = await b.new_context(viewport={'width':1280,'height':900}, permissions=['microphone'])
        pg = await ctx.new_page(); logs=[]
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        pg.on('console', lambda m: logs.append('ERR '+m.text) if m.type=='error' and 'TUNNEL' not in m.text and '404' not in m.text else None)
        await pg.goto('http://localhost:8765/index.html?piece=fur-elise'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(5000)
        await pg.set_input_files('#file', 'test/mist.wav')
        for i in range(120):
            await pg.wait_for_timeout(2000)
            if await pg.query_selector('.report'): break
        await pg.wait_for_timeout(2000)
        print('first priority:', (await pg.inner_text('.report .pri')).split('\n')[1:3])
        t0=time.time()
        await pg.locator('.report .pri').first.locator('text=Practice with me').click()
        last=''
        for i in range(200):
            await pg.wait_for_timeout(1000)
            if await pg.locator('#practice').is_visible():
                st = await pg.inner_text('#practice'); st=st.split('\n')[0:3]
                if str(st)!=last: print(round(time.time()-t0), st); last=str(st)
            log = await pg.inner_text('#log')
            if 'are solid' in log or 'Practice summary' in log: break
        log = await pg.inner_text('#log'); i=log.find("Let's fix"); print(log[i:i+1500])
        await pg.screenshot(path='test/prac.png')
        print(logs[-6:])
        await b.close()
asyncio.run(main())
