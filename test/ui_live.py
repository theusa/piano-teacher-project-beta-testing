import asyncio, sys, time
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture=/home/claude/test/live.wav'])
        ctx = await b.new_context(viewport={'width':1280,'height':820}, permissions=['microphone'])
        pg = await ctx.new_page()
        logs=[]
        pg.on('console', lambda m: logs.append(m.type+': '+m.text))
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        await pg.goto('http://localhost:8765/index.html')
        await pg.wait_for_timeout(3000)
        # set strict? default balanced: misread should stop
        t0=time.time()
        await pg.click('#listen')
        for i in range(90):
            await pg.wait_for_timeout(1000)
            if await pg.query_selector('.stop') or await pg.query_selector('.report'): break
        print('elapsed', time.time()-t0)
        await pg.wait_for_timeout(1000)
        await pg.screenshot(path='/home/claude/test/live1.png')
        print((await pg.inner_text('#log'))[-1500:])
        print('\n'.join([l for l in logs if 'fonts' not in l and '404' not in l][-15:]))
        await b.close()
asyncio.run(main())
