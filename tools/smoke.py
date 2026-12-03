#!/usr/bin/env python3
"""Teste de fumaça da interface: serve o app, percorre calibração e telas, captura erros e screenshots.
Uso: python3 tools/smoke.py [pasta_de_saida]
"""
import http.server
import socketserver
import sys
import threading
from functools import partial
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/kage-shots')
OUT.mkdir(parents=True, exist_ok=True)


def serve():
    handler = partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    handler.log_message = lambda *a: None
    httpd = socketserver.TCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, httpd.server_address[1]


def main():
    httpd, port = serve()
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        page = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type in ('error',) else None)
        page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        page.on('dialog', lambda d: d.accept())
        page.goto(f'http://127.0.0.1:{port}/index.html')
        page.wait_for_selector('#next')
        page.screenshot(path=str(OUT / '01-calibracao.png'))

        # Passo 1: perfil (testa validação primeiro)
        page.click('#next')
        assert 'obrigatório' in page.inner_text('#errs') or 'Sexo' in page.inner_text('#errs'), 'validação do perfil'
        page.select_option('#sex', 'M')
        for k, v in {'age': '32', 'weightKg': '84', 'heightCm': '176', 'waistCm': '90'}.items():
            page.fill(f'#{k}', v)
        page.click('#next')
        # Passo 2: força
        page.fill('#kg_supino', '70'); page.fill('#reps_supino', '8')
        page.fill('#kg_supino_halteres', '26'); page.fill('#reps_supino_halteres', '10')
        page.fill('#pushups', '28'); page.fill('#pullups', '6')
        page.click('#next')
        # Passo 3: resistência
        page.fill('#run3k', '17:30'); page.fill('#plankSec', '75')
        page.click('#next')
        # Passo 4: foco (testa pergunta faltando)
        page.click('#next')
        assert 'Responda' in page.inner_text('#errs')
        for el in page.query_selector_all('.likert'):
            el.query_selector('.chip[data-v="3"]').click()
        page.fill('#focusMin', '30')
        page.click('#next')
        # Passo 5: disciplina
        for el in page.query_selector_all('.likert'):
            el.query_selector('.chip[data-v="4"]').click()
        page.fill('#trainDays', '4')
        page.click('#next')
        # Passo 6: rotina
        page.fill('#minutesPerDay', '90')
        page.screenshot(path=str(OUT / '02-rotina.png'))
        page.click('#next')
        page.wait_for_selector('.rank-class')
        page.screenshot(path=str(OUT / '03-status.png'), full_page=True)

        page.goto(f'http://127.0.0.1:{port}/index.html#missoes')
        page.wait_for_selector('#mlist')
        page.screenshot(path=str(OUT / '04-missoes.png'), full_page=True)
        btn = page.query_selector('[data-done]') or page.query_selector('[data-session]')
        if btn:
            btn.click()
            page.wait_for_timeout(300)

        page.goto(f'http://127.0.0.1:{port}/index.html#treino')
        page.wait_for_selector('#q')
        page.fill('#q', 'supino com halteres')
        page.wait_for_timeout(200)
        page.click('.ex-item')
        page.fill('.set:nth-child(1) .kg', '30'); page.fill('.set:nth-child(1) .reps', '10')
        page.fill('.set:nth-child(2) .kg', '30'); page.fill('.set:nth-child(2) .reps', '9')
        page.click('#tSave')
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / '05-treino.png'), full_page=True)

        page.goto(f'http://127.0.0.1:{port}/index.html#tarefas')
        page.wait_for_selector('#tNew')
        for t in ['Responder e-mails', 'Revisar laudos', 'Estudar 30 min']:
            page.fill('#tNew', t); page.click('#tAdd')
        for _ in range(3):
            page.locator('.mission:not(.done)[data-toggle]').first.click(); page.wait_for_timeout(100)
        page.screenshot(path=str(OUT / '06-tarefas.png'), full_page=True)

        page.goto(f'http://127.0.0.1:{port}/index.html#mais')
        page.wait_for_selector('#rAdd')
        page.screenshot(path=str(OUT / '07-mais.png'), full_page=True)

        # Persistência: recarrega e confere que não voltou para a calibração
        page.reload()
        page.wait_for_selector('#nav', state='visible')
        page.goto(f'http://127.0.0.1:{port}/index.html#missoes')
        page.wait_for_selector('#mlist')
        page.screenshot(path=str(OUT / '08-missoes-depois.png'), full_page=True)
        sw = page.evaluate("navigator.serviceWorker && navigator.serviceWorker.getRegistration().then(r => !!r)")
        b.close()
    httpd.shutdown()
    print('service worker registrado:', sw)
    print('erros:', errors or 'nenhum')
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
