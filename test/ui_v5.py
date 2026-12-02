import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':900}); logs=[]
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.evaluate("localStorage.setItem('fe.ctx', JSON.stringify({'x':3})); localStorage.setItem('fe.ver', JSON.stringify('0.4.0'))"); await pg.reload(); await pg.wait_for_timeout(4000)
        print('ctx after upgrade:', await pg.evaluate("localStorage.getItem('fe.ctx')"))
        await pg.set_input_files('#file', 'test/skip.wav')
        for i in range(150):
            await pg.wait_for_timeout(2000)
            if await pg.query_selector('.report'): break
        await pg.wait_for_timeout(2500)
        t = await pg.inner_text('.report'); print(t[:1400])
        el = await pg.query_selector('.report'); await el.screenshot(path='test/v5_report.png')
        print(logs)
        await b.close()
asyncio.run(main())
