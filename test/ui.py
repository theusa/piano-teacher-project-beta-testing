import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width':1280,'height':820})
        logs=[]
        pg.on('console', lambda m: logs.append(m.type+': '+m.text))
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        await pg.goto('http://localhost:8765/index.html')
        await pg.wait_for_timeout(2500)
        await pg.screenshot(path='/home/claude/test/ui1.png')
        await pg.set_input_files('#file', sys.argv[1])
        for i in range(120):
            await pg.wait_for_timeout(2000)
            if await pg.query_selector('.report'): break
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/home/claude/test/ui2.png')
        txt = await pg.inner_text('#log')
        print(txt[:3000])
        print('\n'.join(logs[-20:]))
        await b.close()
asyncio.run(main())
