import asyncio, sys, time
from playwright.async_api import async_playwright
WAV=sys.argv[1]; LEVEL=sys.argv[2] if len(sys.argv)>2 else 'balanced'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+WAV+'%noloop'])
        ctx = await b.new_context(viewport={'width':1280,'height':820}, permissions=['microphone'])
        pg = await ctx.new_page()
        logs=[]
        pg.on('console', lambda m: logs.append(m.type+': '+m.text))
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        await pg.goto('http://localhost:8765/index.html?dev')
        await pg.evaluate(f"localStorage.clear(); localStorage.setItem('fe.settings', JSON.stringify({{level:'{LEVEL}',overrides:{{}}}}))")
        await pg.reload(); await pg.wait_for_timeout(6000)
        print('before:', await pg.inner_text('#devStats'))
        t0=time.time()
        await pg.click('#listen')
        for i in range(120):
            await pg.wait_for_timeout(500)
            if await pg.query_selector('.stop') or await pg.query_selector('.report'): break
            if i%6==0: print(round(time.time()-t0,1), await pg.inner_text('#devStats'), '| live bar highlights:', await pg.evaluate("document.querySelectorAll('.barlive').length"))
        print('elapsed', round(time.time()-t0,1))
        await pg.wait_for_timeout(1500)
        print('after:', await pg.inner_text('#devStats'))
        print((await pg.inner_text('#log'))[-700:])
        print('\n'.join([l for l in logs if 'fonts' not in l and '404' not in l and 'TUNNEL' not in l][-10:]))
        await pg.screenshot(path='/home/claude/piano-coach/test/live2.png')
        await b.close()
asyncio.run(main())
