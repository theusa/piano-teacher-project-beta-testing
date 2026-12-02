import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width':1280,'height':820}); logs=[]
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(2500)
        r = await pg.evaluate("(()=>{const g=[...document.querySelectorAll('.nh')][40]; const r=g.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2,g.id]})()")
        print(r)
        await pg.mouse.click(r[0]+6, r[1]+3); await pg.wait_for_timeout(400)
        print('chip visible:', await pg.locator('#startChip').is_visible(), await pg.inner_text('#startChip'))
        await pg.click('#startHere'); await pg.wait_for_timeout(1500)
        print('listen btn:', await pg.inner_text('#listen'), '| barstart:', await pg.evaluate("document.querySelectorAll('.barstart').length"))
        await pg.screenshot(path='test/chip.png')
        print(logs)
        await b.close()
asyncio.run(main())
