# Lesson mode end to end with a scripted "teacher" standing in for the Anthropic API.
import asyncio, json, time
from playwright.async_api import async_playwright
W = '/home/claude/piano-teacher-project-beta-testing/test/'
calls = []
def reply(content, stop='end_turn'):
    return {'id': 'm', 'type': 'message', 'role': 'assistant', 'content': content, 'stop_reason': stop, 'model': 'x'}
def tool(name, inp, text=None, i=[0]):
    i[0] += 1
    c = ([{'type': 'text', 'text': text}] if text else []) + [{'type': 'tool_use', 'id': f't{i[0]}', 'name': name, 'input': inp}]
    return reply(c, 'tool_use')
def say(t): return reply([{'type': 'text', 'text': t}])
def script(body):
    msgs = body['messages']; last = msgs[-1]
    c = last['content']
    if isinstance(c, list):  # tool results: what did we just call?
        prev = msgs[-2]['content']; name = [x for x in prev if x['type'] == 'tool_use'][-1]['name']
        res = c[-1]['content']
        if name == 'save_student_profile': return tool('set_lesson_plan', {'items': ['Hear it through', 'Fix the trouble spot', 'Homework'], 'current': 0})
        if name == 'set_lesson_plan' and 'Homework' in res and '>> Hear' in res: return tool('hear_playthrough', {'from_bar': 1, 'stops': 'big', 'purpose': 'first hearing'}, 'Play me the opening, from the top.')
        if name == 'hear_playthrough': return say('Go ahead when you are ready.')
        if name == 'set_lesson_plan': return tool('demonstrate', {'from_bar': 1, 'to_bar': 2, 'mode': 'correct'})
        if name == 'demonstrate': return tool('practice_passage', {'from_bar': 1, 'to_bar': 4, 'hands': 'R', 'tempo_percent': 60, 'clean_reps': 3, 'focus': 'Opening, right hand'}, 'Now you, right hand alone, slowly.')
        if name == 'practice_passage': return say('Off you go.')
        if name == 'assign_homework': return tool('end_lesson', {'summary_for_student': 'We heard the opening and started fixing the right hand.', 'notes_for_next_lesson': 'Check RH bars 1-4.'})
        if name == 'end_lesson': return say('See you next week.')
        return say('ok')
    t = c if isinstance(c, str) else ''
    if 'Practice loop' in t: return tool('assign_homework', {'items': [{'title': 'Right hand, bars 1-4', 'bars': '1-4', 'how': 'Slowly with a metronome, three clean in a row.', 'minutes_per_day': 10}]}, 'Good work. Here is your homework.')
    if 'Result of the playthrough' in t or 'played on their own' in t: return tool('set_lesson_plan', {'current': 1}, 'Thanks. The opening right hand needs work.')
    if 'recital' in t: return tool('save_student_profile', {'level': 'intermediate', 'where_with_piece': 'comfortable', 'goal': 'recital', 'deadline': 'in 3 weeks', 'minutes_today': 20})
    if 'opened a lesson' in t: return say("Hi, I'm your teacher. What are you working on, and what are you aiming for?")
    return say('Tell me more.')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+W+'mist.wav%noloop'])
        ctx = await b.new_context(viewport={'width': 1280, 'height': 900}, permissions=['microphone'])
        pg = await ctx.new_page(); logs = []
        pg.on('pageerror', lambda e: logs.append('PAGEERROR ' + str(e)))
        pg.on('console', lambda m: logs.append(m.type + ' ' + m.text) if m.type in ('error',) else None)
        async def handle(route):
            body = json.loads(route.request.post_data); calls.append(body)
            out = script(body)
            await route.fulfill(status=200, content_type='application/json', body=json.dumps(out))
        await pg.route('https://api.anthropic.com/**', handle)
        await pg.goto('http://localhost:8765/index.html?debug&piece=fur-elise'); await pg.evaluate('localStorage.clear()')
        await pg.evaluate("localStorage.setItem('fe.settings', JSON.stringify({level:'auto',overrides:{},voice:false,apiKey:'test'})); localStorage.setItem('fe.ver', JSON.stringify('0.9.0'));")
        await pg.reload(); await pg.wait_for_timeout(4000)
        print('GREETING:', (await pg.inner_text('#log'))[:300])
        print('MIC BUTTON VISIBLE:', await pg.locator('#dictate').is_visible())
        await pg.click('button:has-text("Start a lesson")'); await pg.wait_for_timeout(1500)
        await pg.fill('#input', "I'm intermediate and can play it through. I have a recital in 3 weeks, and 20 minutes today."); await pg.press('#input', 'Enter')
        t0 = time.time()
        for i in range(70):
            await pg.wait_for_timeout(1000)
            if 'Result of the playthrough' in json.dumps(calls[-1]['messages'][-1]): break
        print('PLAYTHROUGH RESULT after', round(time.time() - t0), 's')
        print('LESSON PANEL:', (await pg.inner_text('#lesson')).replace('\n', ' | '))
        for i in range(25):
            await pg.wait_for_timeout(1000)
            if await pg.locator('#practice').is_visible(): break
        print('PRACTICE CARD:', (await pg.inner_text('#practice')).split('\n')[:2] if await pg.locator('#practice').is_visible() else None)
        await pg.wait_for_timeout(6000)
        await pg.screenshot(path=W + 'lesson_mid.png')
        if await pg.locator('#practice').is_visible(): await pg.click('#pracDone')
        for i in range(15):
            await pg.wait_for_timeout(1000)
            if not await pg.evaluate('!!window.__app?.lesson') : break
        print('LESSON ENDED:', not await pg.evaluate('!!window.__app?.lesson'))
        await pg.screenshot(path=W + 'lesson_end.png')
        # what the teacher was sent
        for c in calls:
            m = c['messages'][-1]; t = m['content'] if isinstance(m['content'], str) else 'TOOL RESULT: ' + str(m['content'][-1]['content'])
            print('->', t[:260].replace('\n', ' / '))
        print('HOMEWORK STORED:', await pg.evaluate("localStorage.getItem('fe.homework')"))
        print('LESSONS STORED:', await pg.evaluate("localStorage.getItem('fe.lessons')"))
        print('STUDENT:', await pg.evaluate("localStorage.getItem('fe.student')"))
        print('SYSTEM PROMPT LEN', len(calls[-1]['system']), '| tools', [t['name'] for t in calls[-1]['tools']])
        print('ERR', logs[-8:])
        await b.close()
asyncio.run(main())
