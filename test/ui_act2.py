import asyncio, time, sys, json
from playwright.async_api import async_playwright
W='/home/claude/piano-teacher-project-beta-testing/test/'
which = sys.argv[1]
wav = {'tryout':'ch_bars38-41.wav','memory':'ch_clean121.wav','selfcheck':'ch_clean121.wav'}[which]
done = {'tryout':['listen','map'], 'memory':['listen','map','hard','fingering','R:A1','L:A1','HT:A1'], 'selfcheck':[]}[which]
CLICK_BAR = """(b) => { const a = window.__app, B = a.bars[b]; const p = a.svg.createSVGPoint(); p.x = (B.x0 + B.x1) / 2; p.y = (B.sy0 + B.sy1) / 2; const q = p.matrixTransform(a.svg.getScreenCTM()); return [q.x, q.y]; }"""
async def tap(pg, bar):
    x, y = await pg.evaluate(CLICK_BAR, bar)
    await pg.evaluate("([x,y]) => { const s = document.querySelector('#score'); s.scrollBy({top: y - s.getBoundingClientRect().top - 200, behavior: 'instant'}); }", [x, y])
    await pg.wait_for_timeout(300); x, y = await pg.evaluate(CLICK_BAR, bar); await pg.mouse.click(x, y); await pg.wait_for_timeout(200)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+W+wav+'%noloop'])
        ctx = await b.new_context(viewport={'width':1280,'height':900}, permissions=['microphone'])
        pg = await ctx.new_page(); logs=[]
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        await pg.goto('http://localhost:8765/index.html?piece=chopin-10-3&debug'); await pg.evaluate('localStorage.clear()')
        J = {'declared':'new','bars':{},'secTakes':{},'done':{d:1 for d in done},'skipped':{},'goalBpm':None,'days':[],'startedAt':1}
        await pg.evaluate("j => { localStorage.setItem('p.chopin-10-3.journey', JSON.stringify(j)); localStorage.setItem('fe.ver', JSON.stringify('0.8.0')); }", J)
        await pg.reload(); await pg.wait_for_timeout(4000)
        if which == 'selfcheck':
            await pg.evaluate("() => { const a = window.__app; }")
            # jump straight to the step from the full list
            await pg.click('#planBtn'); await pg.wait_for_timeout(300)
            row = pg.locator('#planBody details', has_text='Hear yourself as a listener'); await row.locator('summary').click()
            await row.locator('button:text-is("Start")').click(); await pg.wait_for_timeout(300)
        else:
            print('STEP:', await pg.inner_text('#plan .pt'))
            await pg.click('#plan button:text-is("Start")'); await pg.wait_for_timeout(300)
        print('ACT:', (await pg.inner_text('#plan'))[:300].replace('\n',' | '))
        if which == 'memory':
            await pg.click('#plan button:text-is("Hide the score and play")')
        else:
            await pg.click('#plan button:text-is("Start")' if which=='tryout' else '#plan button:text-is("Start playing")')
        await pg.wait_for_timeout(1500)
        if which == 'memory':
            await pg.screenshot(path=W+'act_memory.png')
            # live inference here is ~25x slower than real time, so send the same take as a file instead
            await pg.click('#listen'); await pg.wait_for_timeout(1500)
            await pg.set_input_files('#file', W+wav)
        for i in range(120):
            await pg.wait_for_timeout(1000)
            t = await pg.inner_text('#plan')
            if which=='tryout' and ('Passage 2' in t or 'didn' in t): break
            if which=='memory' and ('From memory' not in t or 'retry' in t): break
            if which=='selfcheck' and 'Where did it go wrong' in t: break
        print('AFTER TAKE:', (await pg.inner_text('#plan'))[:400].replace('\n',' | '))
        if which == 'selfcheck':
            print('report shown already?', await pg.query_selector('.report') is not None)
            for bar in [5, 12]: await tap(pg, bar)
            await pg.screenshot(path=W+'act_self.png')
            await pg.click('#plan button:text-is("Compare with what I heard")'); await pg.wait_for_timeout(3000)
            print('report shown now?', await pg.query_selector('.report') is not None)
        log = await pg.inner_text('#log'); print('LOG TAIL:', log[-500:])
        print('NOW:', await pg.inner_text('#plan .pt') if await pg.query_selector('#plan .pt') else '')
        print('J:', json.dumps(await pg.evaluate("() => { const j = window.__app.J; return {tryout: j.tryout, memory: j.memory, selfcheck: j.selfcheck, done: Object.keys(j.done)}; }"))[:400])
        print('BARSTATS', json.dumps(await pg.evaluate("() => { const t = window.__app.take; return {cov: t.coverage, bs: Object.values(t.barStats).filter(o => o.bar <= 9), stop: t.liveStats?.stopInfo, inf: (t.liveStats?.inferMs||[]).slice().sort((a,b)=>a-b)[(t.liveStats?.inferMs||[]).length>>1], lag: (t.liveStats?.lagMs||[]).slice().sort((a,b)=>a-b)[(t.liveStats?.lagMs||[]).length>>1], first: (t.notes||[]).slice(0,12).map(n=>[+n.on.toFixed(2),n.p]), n: t.notes?.length, mis: t.mistakes.filter(m=>m.conf>=0.6 && m.bar<=8).map(m=>m.type+'@'+m.bar)}; }")))
        print('ERRORS', logs)
        await b.close()
asyncio.run(main())
