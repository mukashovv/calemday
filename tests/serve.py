# Local static server for the browser tests: threaded, with a larger backlog than http.server's default.
import functools, http.server, os, sys
class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root)
handler.func.log_message = lambda *a: None
Server(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 4173), handler).serve_forever()
