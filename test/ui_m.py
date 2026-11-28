import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        logs=[]
        pg.on('console', lambda m: logs.append(m.type+': '+m.text))
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        await pg.goto('http://localhost:8765/index.html')
        await pg.wait_for_timeout(2000)
        await pg.screenshot(path='/home/claude/test/m1.png')
        await pg.set_input_files('#file', sys.argv[1])
        for i in range(150):
            await pg.wait_for_timeout(2000)
            if await pg.query_selector('.report'): break
        await pg.wait_for_timeout(1000)
        # click first priority's "You vs. score" and "Hear it slower"
        btns = await pg.query_selector_all('.report .pri .btn')
        await btns[2].click(); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/home/claude/test/m2.png')
        await btns[0].click(); await pg.wait_for_timeout(2500)
        await pg.screenshot(path='/home/claude/test/m3.png')
        await pg.click('#gear'); await pg.wait_for_timeout(400)
        await pg.screenshot(path='/home/claude/test/m4.png')
        await pg.click('#closeSettings')
        await pg.fill('#input','can you play bar 5 slowly?'); await pg.press('#input','Enter'); await pg.wait_for_timeout(800)
        print((await pg.inner_text('#log'))[-400:])
        print('\n'.join([l for l in logs if 'fonts' not in l][-15:]))
        await b.close()
asyncio.run(main())
