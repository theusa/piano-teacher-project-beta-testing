import asyncio, time
from playwright.async_api import async_playwright
W='/home/claude/piano-teacher-project-beta-testing/test/'
CLICK_BAR = """(b) => { const a = window.__app, B = a.bars[b]; const p = a.svg.createSVGPoint(); p.x = (B.x0 + B.x1) / 2; p.y = (B.sy0 + B.sy1) / 2;
  const q = p.matrixTransform(a.svg.getScreenCTM()); return [q.x, q.y]; }"""
async def tap(pg, bar):
    await pg.evaluate("(b) => { const B = window.__app.bars[b]; window.__app.svg.querySelector('.nh') ; document.querySelector('#score').scrollTop += 0; }", bar)
    x, y = await pg.evaluate(CLICK_BAR, bar)
    # scroll the bar into view first
    await pg.evaluate("([x,y]) => { const s = document.querySelector('#score'); s.scrollBy({top: y - s.getBoundingClientRect().top - 200, behavior: 'instant'}); }", [x, y])
    await pg.wait_for_timeout(400)
    x, y = await pg.evaluate(CLICK_BAR, bar)
    await pg.mouse.click(x, y); await pg.wait_for_timeout(250)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+W+'ch_clean121.wav%noloop'])
        ctx = await b.new_context(viewport={'width':1280,'height':900}, permissions=['microphone'])
        pg = await ctx.new_page(); logs=[]
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        await pg.goto('http://localhost:8765/index.html?piece=chopin-10-3&debug'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(4000)
        await pg.click("text=It's new to me"); await pg.wait_for_timeout(400)
        print('LISTEN STEP:', (await pg.inner_text('#plan'))[:700]); await pg.screenshot(path=W+'act_listen.png')
        await pg.click('#plan >> text=Start the listening check'); await pg.wait_for_timeout(300)
        for wrong, right in [(5,17),(None,21),(30,42),(None,62)]:
            print('Q:', await pg.inner_text('#plan .pt'))
            if wrong: await tap(pg, wrong); print('  after wrong:', await pg.inner_text('#plan .fb'))
            await tap(pg, right); print('  after right:', await pg.inner_text('#plan .fb'))
            if wrong == 30: await pg.screenshot(path=W+'act_quiz.png')
            btn = pg.locator('#plan >> text=Next question')
            if await btn.count(): await btn.click()
            else: await pg.click('#plan >> text=Finish')
            await pg.wait_for_timeout(300)
        print('AFTER QUIZ:', (await pg.inner_text('#log'))[-300:])
        print('NOW:', await pg.inner_text('#plan .pt'))
        await pg.click('#plan button:text-is("Start")'); await pg.wait_for_timeout(300)
        for s in [9,21,30,38,46,54,62]:
            await tap(pg, s if s != 30 else 28)
            print('  map tap', s, '->', (await pg.inner_text('#plan'))[:160].replace('\n',' | '))
            if s == 30:
                print('  wrong 28:', await pg.inner_text('#plan .fb')); await tap(pg, 30)
            await pg.wait_for_timeout(2800)
        print('MAP DONE:', (await pg.inner_text('#log'))[-200:])
        print('NOW:', await pg.inner_text('#plan .pt'))
        await pg.screenshot(path=W+'act_next.png')
        print('ERRORS', logs)
        await b.close()
asyncio.run(main())
