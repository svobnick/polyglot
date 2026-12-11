"""Mock OpenAI-compatible server + a test page. Logs requests to requests.log."""
import json, os, re, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

FAKE = {
    'ru': {'Hello': 'Привет', 'default': 'Быстрая бурая лиса прыгает через ленивую собаку.'},
    'de': {'Hello': 'Hallo', 'default': 'Der schnelle braune Fuchs springt über den faulen Hund.'},
    'es': {'Hello': 'Hola', 'default': 'El rápido zorro marrón salta sobre el perro perezoso.'},
    'en': {'Hello': 'Hello', 'default': 'The quick brown fox jumps over the lazy dog.'},
}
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
        return self.send(200, PAGE, 'text/html; charset=utf-8')

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['content-length'])))
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'requests.log'), 'a') as f:
            f.write(json.dumps(body, ensure_ascii=False) + '\n')
        user = body['messages'][1]['content']
        codes = re.findall(r'(\b[a-z]{2}(?:-[A-Za-z]+)?) \(', user.split('\n')[0])
        text = user.split('<<<\n', 1)[1].rsplit('\n>>>', 1)[0]
        single = len(text.split()) <= 3
        tr = {}
        for c in codes:
            d = FAKE.get(c, {})
            t = d.get(text) or d.get('default') or f'[{c}] {text}'
            tr[c] = {'text': t, 'alts': ([t + ' (alt1)', t + ' (alt2)'] if single else [])}
        content = '```json\n' + json.dumps({'source': 'en', 'translations': tr}, ensure_ascii=False) + '\n```'
        self.send(200, json.dumps({'choices': [{'message': {'role': 'assistant', 'content': content}}]}).encode())


ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
