#!/usr/bin/env python3
"""Teste de fumaça da interface: serve o app, percorre calibração e telas, captura erros e screenshots.
Uso: python3 tools/smoke.py [pasta_de_saida] [backup_v1.json]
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
BACKUP_V1 = sys.argv[2] if len(sys.argv) > 2 else None
OUT.mkdir(parents=True, exist_ok=True)


def serve():
    handler = partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    handler.log_message = lambda *a: None
    httpd = socketserver.TCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, httpd.server_address[1]


OVERFLOW = []


def shot(page, name):
    page.wait_for_timeout(250)
    w = page.evaluate('[document.documentElement.scrollWidth, document.documentElement.clientWidth]')
    if w[0] > w[1]:
        OVERFLOW.append(f'{name}: largura {w[0]} > tela {w[1]}')
    page.screenshot(path=str(OUT / name), full_page=True)


def main():
    httpd, port = serve()
    base = f'http://127.0.0.1:{port}/index.html'
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        page = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        page.on('dialog', lambda d: d.accept())
        page.goto(base)
        page.wait_for_selector('#next')

        # Passo 1: perfil (validação primeiro)
        page.click('#next')
        assert 'caçador' in page.inner_text('#errs'), 'validação do nome'
        page.fill('#hunter', 'Fernando')
        page.select_option('#sex', 'M')
        for k, v in {'age': '32', 'weightKg': '84', 'heightCm': '176', 'waistCm': '90'}.items():
            page.fill(f'#{k}', v)
        shot(page, '01-perfil.png')
        page.click('#next')
        # Passo 2: força — só supino com halteres e flexões; o resto "nunca fiz"
        page.fill('#kg_supino_halteres', '26'); page.fill('#reps_supino_halteres', '10')
        page.fill('#pushups', '28')
        page.click('.test-block[data-test="pullups"] .chip.never')
        page.click('.test-block[data-test="terra"] .chip.never')
        shot(page, '02-forca.png')
        page.click('#next')
        # Passo 3: resistência — nunca fez nada
        for t in ['cardio', 'plankSec', 'situps1min']:
            page.click(f'.test-block[data-test="{t}"] .chip.never')
        page.click('#next')
        # Passo 4: foco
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
        for c in page.query_selector_all('.gymday.on'):
            c.click()  # sem academia: o físico do dia vira flexões ou cardio
        page.click('#next')
        page.wait_for_selector('.hero-name')
        assert 'PROVISÓRIO' in page.inner_text('.hero'), 'rank provisório'
        assert 'não avaliada' in page.inner_text('.dims'), 'resistência não avaliada'
        shot(page, '03-status.png')

        # Missões: avaliação de puxar via formulário
        page.goto(base + '#missoes')
        page.wait_for_selector('.mission')
        shot(page, '04-missoes.png')
        page.click('[data-eval]')
        page.wait_for_selector('.eval-form')
        page.click('[data-evalsave]')
        assert 'pelo menos' in page.inner_text('.eval-form'), 'validação da avaliação'
        first = page.query_selector('.eval-form input')
        first.fill('6' if first.get_attribute('data-f') == 'pullups' else '2300')
        page.click('[data-evalsave]')
        page.wait_for_timeout(300)
        shot(page, '05-missoes-avaliacao.png')

        # Registro rápido da missão física (flexões ou cardio)
        page.click('[data-quick]')
        page.wait_for_selector('.quick-form')
        shot(page, '05b-registro-rapido.png')
        page.click('[data-quicksave]')
        page.wait_for_timeout(300)
        assert page.query_selector('.mission.done.kind-obrigatoria'), 'missão física concluída pelo registro'

        # Treino: criar ficha e registrar treino por ela
        page.goto(base + '#treino')
        page.wait_for_selector('#newF')
        page.click('#newF')
        page.fill('#fName', 'Ficha A — Peito')
        page.click('.chip.fwd[data-d="1"]')
        page.click('#fAdd'); page.fill('#pq', 'supino com halteres'); page.wait_for_timeout(200); page.click('.ex-item')
        page.click('#fAdd'); page.fill('#pq', 'triceps pushdown'); page.wait_for_timeout(200); page.click('.ex-item')
        shot(page, '06-ficha.png')
        page.click('#fSave')
        page.wait_for_selector('#newW')
        page.click('#newW')
        page.wait_for_selector('#wFicha')
        page.select_option('#wFicha', index=1)
        page.wait_for_timeout(200)
        sets = page.query_selector_all('.set')
        for i, row in enumerate(sets):
            row.query_selector('.kg').fill('28' if i < 3 else '20')
            row.query_selector('.reps').fill('10')
        shot(page, '07-editor.png')
        page.click('#wSave')
        page.wait_for_selector('.wk')
        shot(page, '08-treino-semana.png')

        page.goto(base + '#tarefas')
        page.wait_for_selector('#tNew')
        for t in ['Responder e-mails', 'Revisar laudos', 'Estudar 30 min']:
            page.fill('#tNew', t); page.click('#tAdd')
        for _ in range(3):
            page.locator('.mission:not(.done)[data-toggle]').first.click(); page.wait_for_timeout(100)
        shot(page, '09-tarefas.png')

        page.goto(base + '#mais')
        page.wait_for_selector('#rAdd')
        shot(page, '10-mais.png')

        # Persistência
        page.reload()
        page.wait_for_selector('#nav', state='visible')
        page.goto(base + '#status')
        page.wait_for_selector('.hero-name')
        shot(page, '11-status-depois.png')

        # Importar backup da v1 (migração)
        if BACKUP_V1:
            page.goto(base + '#mais')
            page.wait_for_selector('#bFile', state='attached')
            page.set_input_files('#bFile', BACKUP_V1)
            page.wait_for_selector('.hero-name')
            shot(page, '12-status-migrado.png')
            assert 'Gojo' in page.inner_text('.hero') or page.inner_text('.hero-name'), 'migrado'

        sw = page.evaluate("navigator.serviceWorker && navigator.serviceWorker.getRegistration().then(r => !!r)")
        b.close()
    httpd.shutdown()
    print('service worker registrado:', sw)
    print('erros:', errors or 'nenhum')
    print('estouro horizontal:', OVERFLOW or 'nenhum')
    return 1 if errors or OVERFLOW else 0


if __name__ == '__main__':
    sys.exit(main())
