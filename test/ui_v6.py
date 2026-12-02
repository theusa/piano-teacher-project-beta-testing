import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture=/home/claude/piano-teacher-project-beta-testing/test/cal_loud.wav'])
        ctx = await b.new_context(viewport={'width':1280,'height':900}, permissions=['microphone'])
        pg = await ctx.new_page(); logs=[]
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(5000)
        await pg.click('#gear'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='test/v6_settings.png')
        await pg.click('#openVol'); await pg.wait_for_timeout(300)
        await pg.click('#calLoud'); await pg.wait_for_timeout(25000)
        print('vol result:', await pg.inner_text('#volRes'))
        await pg.screenshot(path='test/v6_cal.png')
        await pg.click('#closeCal')
        # mark bar 5 as f via the chip
        r = await pg.evaluate("(()=>{const g=[...document.querySelectorAll('.nh')][25]; const r=g.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]})()")
        await pg.mouse.click(r[0]+3, r[1]+2); await pg.wait_for_timeout(300)
        lab = await pg.inner_text('#startLabel'); await pg.select_option('#markSel','f'); await pg.wait_for_timeout(300)
        print('chip', lab, '| marks', await pg.evaluate("localStorage.getItem('fe.marks')"), '| drawn', await pg.evaluate("document.querySelectorAll('.dynmark').length"))
        print((await pg.inner_text('#log'))[-200:])
        print(logs)
        await b.close()
asyncio.run(main())
