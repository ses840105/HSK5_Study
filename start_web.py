#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
HSK 5급 웹 퀴즈 로컬 서버 및 브라우저 자동 실행기
"""
import os
import sys
import socket
import webbrowser
import http.server
import socketserver
import threading
import time
import json
import urllib.parse

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from backend.api_server import dispatch_api

def sync_vocab_bundle():
    """vocab/*.json, ielts/*.json, jlpt/*.json 파일들을 vocab_data.js 로 번들링하여 file:// 직접 열기 완벽 지원"""
    try:
        import shutil
        import subprocess
        build_script = os.path.join(BASE_DIR, "build_data.js")
        if shutil.which("node") and os.path.exists(build_script):
            res = subprocess.run(["node", build_script], cwd=BASE_DIR, capture_output=True, text=True, timeout=15)
            if res.returncode == 0:
                return

        vocab_dir = os.path.join(BASE_DIR, "vocab")
        ielts_dir = os.path.join(BASE_DIR, "ielts")

        hsk_files = {
            "vocab": "hsk5_core_vocabulary.json",
            "colloc": "hsk5_collocations.json",
            "chengyu": "hsk5_chengyu.json",
            "cloze": "hsk5_cloze.json",
            "grammar": "hsk5_grammar.json",
            "listening": "hsk5_listening.json",
            "dictation": "hsk5_dictation.json",
            "reading": "hsk5_reading.json",
            "ox": "hsk5_ox.json"
        }
        ielts_files = {
            "vocab": "ielts_vocab.json",
            "listening": "ielts_listening.json",
            "idioms": "ielts_idioms.json",
            "cloze": "ielts_cloze.json",
            "grammar": "ielts_grammar.json",
            "dictation": "ielts_dictation.json",
            "reading": "ielts_reading.json",
            "ox": "ielts_ox.json"
        }

        bundle = {"hsk": {}, "ielts": {}}
        for key, fname in hsk_files.items():
            fpath = os.path.join(vocab_dir, fname)
            bundle["hsk"][key] = json.load(open(fpath, "r", encoding="utf-8")) if os.path.exists(fpath) else []
        for key, fname in ielts_files.items():
            fpath = os.path.join(ielts_dir, fname)
            bundle["ielts"][key] = json.load(open(fpath, "r", encoding="utf-8")) if os.path.exists(fpath) else []

        out_path = os.path.join(BASE_DIR, "vocab_data.js")
        with open(out_path, "w", encoding="utf-8") as f:
            f.write("// HSK 5급 & IELTS 통합 다국어 데이터 번들 (CORS 제한 없는 즉시 로딩 지원)\n")
            # 하위 호환성을 위해 window.HSK5_DATA 유지 및 window.APP_DATA 제공
            f.write("window.HSK5_DATA = " + json.dumps(bundle["hsk"], ensure_ascii=False, indent=2) + ";\n")
            f.write("window.IELTS_DATA = " + json.dumps(bundle["ielts"], ensure_ascii=False, indent=2) + ";\n")
            f.write("window.APP_DATA = " + json.dumps(bundle, ensure_ascii=False, indent=2) + ";\n")
    except Exception as e:
        print(f"[알림] vocab_data.js 번들링 생략: {e}")

def find_available_port(start_port=8000, max_port=8080):
    for port in range(start_port, max_port):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind(('127.0.0.1', port))
                return port
            except OSError:
                continue
    return 8000

class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True

class CustomHTTPHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)
    
    def log_message(self, format, *args):
        # 터미널 출력 간소화
        pass

    def send_json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)

        if path.startswith("/api/"):
            status, data = dispatch_api("GET", path, query, None)
            return self.send_json(data, status=status)

        return super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)

        if not path.startswith("/api/"):
            return self.send_json({"ok": False, "error": f"POST not supported for {path}"}, status=404)

        try:
            content_length = int(self.headers.get("Content-Length", "0") or "0")
        except ValueError:
            return self.send_json({"ok": False, "error": "Invalid Content-Length header"}, status=400)

        raw_body = self.rfile.read(content_length) if content_length > 0 else b"{}"
        try:
            body = json.loads(raw_body.decode("utf-8") or "{}")
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            return self.send_json({"ok": False, "error": f"Invalid JSON payload: {exc}"}, status=400)

        status, data = dispatch_api("POST", path, query, body)
        return self.send_json(data, status=status)

def main():
    sync_vocab_bundle()
    port = find_available_port()
    url = f"http://127.0.0.1:{port}/index.html"
    
    # 0.5초 후 기본 브라우저 자동 실행
    def open_browser():
        time.sleep(0.5)
        print(f"🌐 웹 브라우저를 엽니다: {url}")
        try:
            webbrowser.open(url)
        except Exception as e:
            print(f"브라우저 실행 실패 (URL로 수동 접속해 주세요): {e}")

    threading.Thread(target=open_browser, daemon=True).start()

    print("=" * 60)
    print("🇨🇳 [HSK 5급 인터랙티브 웹 퀴즈 서비스 구동]")
    print(f"👉 로컬 웹서버 실행 주소: {url}")
    print("👉 종료하려면 터미널에서 Ctrl + C 를 누르세요.")
    print("=" * 60)

    try:
        with ReusableTCPServer(("127.0.0.1", port), CustomHTTPHandler) as httpd:
            httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n웹 서버를 안전하게 종료했습니다. 수고하셨습니다!")

if __name__ == "__main__":
    main()
