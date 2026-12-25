"""Mock OpenAI-compatible server + a test page. Logs requests to requests.log, and the events sent
to it as to Sentry to reports.log.

    python3 mock_llm.py PORT [FIXTURES.json]

FIXTURES maps an exact input text to {"source": code, "langs": {code: {"text", "alts"}}}, and may
set "delay_ms" to make the answer take a while. Without a fixture it answers from FAKE, with a
romanization for Japanese and the source language the prompt forces, if any. Files under demo/ are served at /demo/.
"""
import json, os, re, sys, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

FAKE = {
    'ru': {'Hello': 'Привет', 'default': 'Быстрая бурая лиса прыгает через ленивую собаку.'},
    'de': {'Hello': 'Hallo', 'default': 'Der schnelle braune Fuchs springt über den faulen Hund.'},
    'es': {'Hello': 'Hola', 'default': 'El rápido zorro marrón salta sobre el perro perezoso.'},
    'en': {'Hello': 'Hello', 'default': 'The quick brown fox jumps over the lazy dog.'},
    'ja': {'Hello': 'こんにちは', 'default': '素早い茶色の狐がのろまな犬を飛び越える。'},
}
ROMAN = {
    'こんにちは': 'konnichiwa',
    '素早い茶色の狐がのろまな犬を飛び越える。': 'Subayai chairo no kitsune ga noroma na inu o tobikoeru.',
}
HERE = os.path.dirname(os.path.abspath(__file__))
FIXTURES = json.load(open(sys.argv[2], encoding='utf-8')) if len(sys.argv) > 2 else {}
SEEN = set()  # texts answered badly and not yet asked again

# Replies a model gets wrong, by the text asked for.
MANGLED = '<think>a {draft}</think>{"source": "en", "translations": {"ru": {"text": "Он сказал "привет" мне", "alts": [],},},}}'
UNREADABLE = '{"source": "en", "translations": {"ru": {"te'

PAGE = b"""<!doctype html><html><head><meta charset=utf-8><title>Test</title>
<style>body{font:18px Georgia;max-width:640px;margin:60px auto;line-height:1.6}</style></head><body>
<h1>Sample article</h1>
<p id=p1>The quick brown fox jumps over the lazy dog. It was a bright cold day in April.</p>
<p id=p2><span id=w>Hello</span> world, this is a second paragraph with more text.</p>
<textarea id=ta style="width:400px">Some text inside a textarea</textarea>
</body></html>"""


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, body, ctype='application/json'):
        self.send_response(code)
        self.send_header('content-type', ctype)
        self.send_header('access-control-allow-origin', '*')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.startswith('/v1/models'):
            return self.send(200, json.dumps({'data': [{'id': 'mock-1'}, {'id': 'mock-2'}]}).encode())
        if self.path.startswith('/demo/'):
            path = os.path.normpath(os.path.join(HERE, self.path.lstrip('/')))
            if path.startswith(os.path.join(HERE, 'demo')) and os.path.isfile(path):
                ctype = 'text/html; charset=utf-8' if path.endswith('.html') else 'application/octet-stream'
                return self.send(200, open(path, 'rb').read(), ctype)
            return self.send(404, b'not found', 'text/plain')
        return self.send(200, PAGE, 'text/html; charset=utf-8')

    def do_POST(self):
        raw = self.rfile.read(int(self.headers['content-length']))
        if '/envelope/' in self.path:  # Sentry: envelope header, item header, event
            with open(os.path.join(HERE, 'reports.log'), 'ab') as f:
                f.write(raw.split(b'\n')[2] + b'\n')
            return self.send(200, b'{}')
        body = json.loads(raw)
        with open(os.path.join(HERE, 'requests.log'), 'a') as f:
            f.write(json.dumps(body, ensure_ascii=False) + '\n')
        system, user = body['messages'][0]['content'], body['messages'][1]['content']
        forced = re.search(r'The source language is ([\w-]+)', system)
        source = forced.group(1) if forced else 'en'
        codes = re.findall(r'(\b[a-z]{2}(?:-[A-Za-z]+)?) \(', user.split('\n')[0])
        text = user.split('<<<\n', 1)[1].rsplit('\n>>>', 1)[0]
        time.sleep(FIXTURES.get('delay_ms', 0) / 1000)
        if text == 'Take your time.':  # slower than the test's shortened timeout
            time.sleep(3)
        if text == 'Mangle the reply.':
            return self.reply(MANGLED)
        if text == 'Fail only once.':
            SEEN.symmetric_difference_update([text])  # every other request, so a second run works too
            if text in SEEN:
                return self.reply(UNREADABLE)
        if text == 'Never readable.':
            return self.reply(UNREADABLE)
        if text == 'No schema here.' and 'response_format' in body:
            return self.send(400, json.dumps({'error': {'message': 'response_format is not supported'}}).encode())
        fixture = FIXTURES.get('translations', {}).get(text)
        if fixture:
            tr = {c: fixture['langs'].get(c, {'text': f'[{c}] {text}', 'alts': []}) for c in codes}
            content = json.dumps({'source': forced and source or fixture['source'], 'translations': tr}, ensure_ascii=False)
            return self.reply(content)
        single = len(text.split()) <= 3
        tr = {}
        for c in codes:
            d = FAKE.get(c, {})
            t = d.get(text) or d.get('default') or f'[{c}] {text}'
            tr[c] = {'text': t, 'alts': ([t + ' (alt1)', t + ' (alt2)'] if single else []), 'roman': ROMAN.get(t, '')}
        content = '```json\n' + json.dumps({'source': source, 'source_roman': '', 'translations': tr}, ensure_ascii=False) + '\n```'
        self.reply(content)

    def reply(self, content):
        self.send(200, json.dumps({'choices': [{'message': {'role': 'assistant', 'content': content}}]}).encode())


ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
