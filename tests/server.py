"""Lokaler HTTP-Server für parallele Browserabrufe der Testausgabe."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


if __name__ == '__main__':
    ThreadingHTTPServer.request_queue_size = 128
    handler = partial(SimpleHTTPRequestHandler, directory='.station/public_html')
    with ThreadingHTTPServer(('127.0.0.1', 8765), handler) as server:
        server.serve_forever()
