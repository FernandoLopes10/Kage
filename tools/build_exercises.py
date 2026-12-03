#!/usr/bin/env python3
"""Gera js/data/exercises.json a partir do free-exercise-db (domínio público, Unlicense).

Uso: python3 tools/build_exercises.py <caminho/para/free-exercise-db/dist/exercises.json>

Tradução por glossário: identifica o movimento (com gênero) e traduz os modificadores
com concordância. Palavras sem tradução ficam em inglês; o nome original fica em `en`.
"""
import json
import re
import sys
from pathlib import Path

# Movimentos: frase em inglês -> (nome PT, gênero). Frases mais longas têm prioridade.
MOVES = {
    'stiff-legged deadlift': ('Stiff', 'm'), 'romanian deadlift': ('Levantamento Terra Romeno', 'm'),
    'deadlift': ('Levantamento Terra', 'm'), 'deadlifts': ('Levantamento Terra', 'm'),
    'bench press': ('Supino', 'm'), 'chest press': ('Supino', 'm'), 'floor press': ('Supino no Chão', 'm'),
    'leg press': ('Leg Press', 'm'), 'shoulder press': ('Desenvolvimento', 'm'), 'military press': ('Desenvolvimento Militar', 'm'),
    'arnold press': ('Desenvolvimento Arnold', 'm'), 'push press': ('Push Press', 'm'), 'press': ('Desenvolvimento', 'm'), 'presses': ('Desenvolvimento', 'm'),
    'leg curl': ('Flexora', 'f'), 'leg curls': ('Flexora', 'f'), 'wrist curl': ('Rosca de Punho', 'f'), 'preacher curl': ('Rosca Scott', 'f'),
    'concentration curls': ('Rosca Concentrada', 'f'), 'concentration curl': ('Rosca Concentrada', 'f'), 'hammer curls': ('Rosca Martelo', 'f'), 'hammer curl': ('Rosca Martelo', 'f'),
    'curl': ('Rosca', 'f'), 'curls': ('Rosca', 'f'),
    'hack squat': ('Agachamento Hack', 'm'), 'front squat': ('Agachamento Frontal', 'm'), 'squat': ('Agachamento', 'm'), 'squats': ('Agachamento', 'm'),
    'upright row': ('Remada Alta', 'f'), 'upright rows': ('Remada Alta', 'f'), 'row': ('Remada', 'f'), 'rows': ('Remada', 'f'),
    'lat pulldown': ('Puxada', 'f'), 'pulldown': ('Puxada', 'f'), 'pulldowns': ('Puxada', 'f'),
    'pullups': ('Barra Fixa', 'f'), 'pull-up': ('Barra Fixa', 'f'), 'pull-ups': ('Barra Fixa', 'f'), 'pullup': ('Barra Fixa', 'f'),
    'chin-up': ('Barra Fixa Supinada', 'f'), 'chin-ups': ('Barra Fixa Supinada', 'f'), 'chin up': ('Barra Fixa Supinada', 'f'),
    'pushups': ('Flexão', 'f'), 'push-up': ('Flexão', 'f'), 'push-ups': ('Flexão', 'f'), 'push up': ('Flexão', 'f'), 'pushup': ('Flexão', 'f'),
    'dips': ('Mergulho', 'm'), 'dip': ('Mergulho', 'm'),
    'flyes': ('Crucifixo', 'm'), 'flye': ('Crucifixo', 'm'), 'fly': ('Crucifixo', 'm'), 'flys': ('Crucifixo', 'm'), 'crossover': ('Crossover', 'm'),
    'lunges': ('Avanço', 'm'), 'lunge': ('Avanço', 'm'),
    'calf raise': ('Elevação de Panturrilha', 'f'), 'calf raises': ('Elevação de Panturrilha', 'f'),
    'lateral raise': ('Elevação Lateral', 'f'), 'lateral raises': ('Elevação Lateral', 'f'), 'front raise': ('Elevação Frontal', 'f'), 'front raises': ('Elevação Frontal', 'f'),
    'raise': ('Elevação', 'f'), 'raises': ('Elevação', 'f'),
    'leg extensions': ('Cadeira Extensora', 'f'), 'leg extension': ('Cadeira Extensora', 'f'),
    'triceps extension': ('Extensão de Tríceps', 'f'), 'tricep extension': ('Extensão de Tríceps', 'f'), 'back extension': ('Extensão Lombar', 'f'),
    'extension': ('Extensão', 'f'), 'extensions': ('Extensão', 'f'),
    'kickback': ('Coice', 'm'), 'kickbacks': ('Coice', 'm'), 'pushdown': ('Tríceps Pulley', 'm'), 'skull crusher': ('Tríceps Testa', 'm'),
    'crunches': ('Abdominal', 'm'), 'crunch': ('Abdominal', 'm'), 'sit-up': ('Abdominal Completo', 'm'), 'sit-ups': ('Abdominal Completo', 'm'),
    'plank': ('Prancha', 'f'), 'shrug': ('Encolhimento', 'm'), 'shrugs': ('Encolhimento', 'm'), 'pullover': ('Pullover', 'm'),
    'hip thrust': ('Elevação Pélvica', 'f'), 'glute bridge': ('Ponte de Glúteo', 'f'), 'bridge': ('Ponte', 'f'), 'good morning': ('Bom-Dia', 'm'),
    'russian twists': ('Giro Russo', 'm'), 'russian twist': ('Giro Russo', 'm'), 'twist': ('Rotação', 'f'), 'twists': ('Rotação', 'f'),
    'snatch': ('Arranco', 'm'), 'clean and jerk': ('Arremesso', 'm'), 'clean': ('Clean', 'm'), 'jerk': ('Jerk', 'm'), 'swing': ('Swing', 'm'), 'swings': ('Swing', 'm'),
    'stretch': ('Alongamento', 'm'), 'jump': ('Salto', 'm'), 'jumps': ('Salto', 'm'), 'hops': ('Saltitos', 'm'), 'sprint': ('Sprint', 'm'), 'sprints': ('Sprint', 'm'),
    'step-up': ('Subida no Banco', 'f'), 'step-ups': ('Subida no Banco', 'f'), 'step up': ('Subida no Banco', 'f'), 'rollout': ('Rollout', 'm'), 'face pull': ('Face Pull', 'm'),
    'treadmill': ('Esteira', 'f'), 'bicycling': ('Bicicleta', 'f'), 'bike': ('Bicicleta', 'f'), 'jogging': ('Corrida Leve', 'f'), 'running': ('Corrida', 'f'), 'rowing': ('Remo', 'm'),
    'walk': ('Caminhada', 'f'), 'carry': ('Carregamento', 'm'), 'drag': ('Arrasto', 'm'), 'throw': ('Arremesso', 'm'), 'circles': ('Círculos', 'm'),
}

# Modificadores: palavra -> (masculino, feminino). Equipamentos vão para o fim.
MODS = {
    'incline': ('Inclinado', 'Inclinada'), 'decline': ('Declinado', 'Declinada'), 'flat': ('Reto', 'Reta'),
    'seated': ('Sentado', 'Sentada'), 'standing': ('em Pé', 'em Pé'), 'lying': ('Deitado', 'Deitada'), 'kneeling': ('Ajoelhado', 'Ajoelhada'),
    'one-arm': ('Unilateral', 'Unilateral'), 'single-arm': ('Unilateral', 'Unilateral'), 'one': ('Unilateral', 'Unilateral'),
    'single-leg': ('Unilateral', 'Unilateral'), 'one-leg': ('Unilateral', 'Unilateral'), 'two-arm': ('Bilateral', 'Bilateral'),
    'alternate': ('Alternado', 'Alternada'), 'alternating': ('Alternado', 'Alternada'),
    'medium-grip': ('Pegada Média', 'Pegada Média'), 'close-grip': ('Pegada Fechada', 'Pegada Fechada'), 'wide-grip': ('Pegada Aberta', 'Pegada Aberta'), 'medium': ('Média', 'Média'), 'grip': ('Pegada', 'Pegada'),
    'reverse': ('Inverso', 'Inversa'), 'reverse-grip': ('Pegada Invertida', 'Pegada Invertida'), 'hammer': ('Martelo', 'Martelo'),
    'front': ('Frontal', 'Frontal'), 'lateral': ('Lateral', 'Lateral'), 'side': ('Lateral', 'Lateral'), 'rear': ('Posterior', 'Posterior'),
    'overhead': ('Acima da Cabeça', 'Acima da Cabeça'), 'bent': ('Curvado', 'Curvada'), 'bent-over': ('Curvado', 'Curvada'), 'over': ('', ''),
    'upright': ('Alto', 'Alta'), 'weighted': ('com Peso', 'com Peso'), 'isometric': ('Isométrico', 'Isométrica'), 'double': ('Duplo', 'Dupla'),
    'high': ('Alto', 'Alta'), 'low': ('Baixo', 'Baixa'), 'narrow': ('Fechado', 'Fechada'), 'wide': ('Aberto', 'Aberta'), 'sumo': ('Sumô', 'Sumô'),
    'preacher': ('Scott', 'Scott'), 'concentration': ('Concentrado', 'Concentrada'), 'speed': ('de Velocidade', 'de Velocidade'), 'power': ('Power', 'Power'),
    'palms-up': ('Palmas para Cima', 'Palmas para Cima'), 'palms-down': ('Palmas para Baixo', 'Palmas para Baixo'), 'straight-arm': ('Braços Estendidos', 'Braços Estendidos'),
    'triceps': ('de Tríceps', 'de Tríceps'), 'tricep': ('de Tríceps', 'de Tríceps'), 'biceps': ('de Bíceps', 'de Bíceps'), 'bicep': ('de Bíceps', 'de Bíceps'),
    'chest': ('de Peito', 'de Peito'), 'shoulder': ('de Ombro', 'de Ombro'), 'calf': ('de Panturrilha', 'de Panturrilha'), 'hip': ('de Quadril', 'de Quadril'),
    'glute': ('de Glúteo', 'de Glúteo'), 'hamstring': ('de Posterior de Coxa', 'de Posterior de Coxa'), 'quad': ('de Quadríceps', 'de Quadríceps'),
    'neck': ('de Pescoço', 'de Pescoço'), 'wrist': ('de Punho', 'de Punho'), 'leg': ('de Perna', 'de Perna'), 'legs': ('de Pernas', 'de Pernas'),
    'ab': ('Abdominal', 'Abdominal'), 'oblique': ('Oblíquo', 'Oblíqua'), 'back': ('de Costas', 'de Costas'), 'lat': ('de Dorsal', 'de Dorsal'),
    'delt': ('de Deltoide', 'de Deltoide'), 'deltoid': ('de Deltoide', 'de Deltoide'), 'groin': ('de Virilha', 'de Virilha'), 'knee': ('de Joelho', 'de Joelho'),
    'arm': ('de Braço', 'de Braço'), 'ankle': ('de Tornozelo', 'de Tornozelo'), 'elbow': ('de Cotovelo', 'de Cotovelo'), 'adductor': ('de Adutor', 'de Adutor'),
    'floor': ('no Chão', 'no Chão'), 'box': ('no Caixote', 'no Caixote'), 'wall': ('na Parede', 'na Parede'), 'chair': ('na Cadeira', 'na Cadeira'),
    'bench': ('no Banco', 'no Banco'), 'bodyweight': ('com Peso Corporal', 'com Peso Corporal'), 'body': ('Corporal', 'Corporal'),
    'walking': ('Caminhando', 'Caminhando'), 'elevated': ('Elevado', 'Elevada'), 'supine': ('Supinado', 'Supinada'), 'prone': ('Pronado', 'Pronada'),
    'external': ('Externa', 'Externa'), 'internal': ('Interna', 'Interna'), 'rotation': ('Rotação', 'Rotação'), 'backward': ('para Trás', 'para Trás'),
    'hanging': ('Suspenso', 'Suspensa'), 'suspended': ('Suspenso', 'Suspensa'), 'full': ('Completo', 'Completa'), 'balance': ('de Equilíbrio', 'de Equilíbrio'),
    'stationary': ('Ergométrico', 'Ergométrica'), 'depth': ('em Profundidade', 'em Profundidade'), 'jump': ('com Salto', 'com Salto'),
}
EQUIP = {
    'dumbbell': 'com Halteres', 'two-dumbbell': 'com Halteres', 'barbell': 'com Barra', 'cable': 'no Cabo', 'machine': 'na Máquina',
    'smith': 'no Smith', 'kettlebell': 'com Kettlebell', 'kettlebells': 'com Kettlebells', 'band': 'com Elástico', 'bands': 'com Elástico',
    'ez-bar': 'com Barra W', 'e-z': 'com Barra W', 'ez': 'com Barra W', 'rope': 'com Corda', 'v-bar': 'com Triângulo', 'plate': 'com Anilha',
    'medicine': 'com Medicine Ball', 'ball': 'na Bola', 'exercise': '', 'sled': 'com Trenó', 'chains': 'com Correntes', 'leverage': 'na Máquina',
    'low-pulley': 'na Polia Baixa', 'pulley': 'na Polia', 'trap': 'com Barra Hexagonal', 'foam': 'com Rolo', 'roll': '', 'roller': 'com Rolo',
}
DROP = {'with', 'the', 'a', 'an', 'to', 'and', 'on', 'from', 'of', 'in', 'through', '-', 'version', 'position', 'bar', 'attachment', 'machine-'}

MUSCLES = {
    'abdominals': 'Abdômen', 'abductors': 'Abdutores', 'adductors': 'Adutores', 'biceps': 'Bíceps', 'calves': 'Panturrilhas', 'chest': 'Peito',
    'forearms': 'Antebraços', 'glutes': 'Glúteos', 'hamstrings': 'Posteriores de coxa', 'lats': 'Dorsais', 'lower back': 'Lombar',
    'middle back': 'Meio das costas', 'neck': 'Pescoço', 'quadriceps': 'Quadríceps', 'shoulders': 'Ombros', 'traps': 'Trapézio', 'triceps': 'Tríceps',
}
EQUIPMENT = {
    'barbell': 'Barra', 'dumbbell': 'Halteres', 'other': 'Outro', 'body only': 'Peso corporal', 'cable': 'Cabo', 'machine': 'Máquina',
    'kettlebells': 'Kettlebell', 'bands': 'Elástico', 'medicine ball': 'Medicine ball', 'exercise ball': 'Bola suíça', 'foam roll': 'Rolo', 'e-z curl bar': 'Barra W',
}
CATEGORY = {
    'strength': 'Força', 'stretching': 'Alongamento', 'plyometrics': 'Pliometria', 'powerlifting': 'Powerlifting',
    'olympic weightlifting': 'Levantamento olímpico', 'strongman': 'Strongman', 'cardio': 'Cardio',
}

MOVE_KEYS = sorted(MOVES, key=lambda k: -len(k.split()))


def translate(name):
    clean = re.sub(r'[()/,]', ' ', name.lower()).replace(' - ', ' ').replace('–', ' ')
    for a, b in (('medium grip', 'medium-grip'), ('close grip', 'close-grip'), ('wide grip', 'wide-grip'), ('reverse grip', 'reverse-grip')):
        clean = clean.replace(a, b)
    words = clean.split()
    move = None
    for key in MOVE_KEYS:
        kw = key.split()
        for i in range(len(words) - len(kw) + 1):
            if words[i:i + len(kw)] == kw:
                move = (key, i, len(kw))
                break
        if move:
            break
    gender = 'm'
    base = ''
    rest = words
    if move:
        key, i, n = move
        base, gender = MOVES[key]
        rest = words[:i] + words[i + n:]
    mods, equips, unknown = [], [], []
    gi = 0 if gender == 'm' else 1
    for w in rest:
        if w in DROP or w.isdigit():
            continue
        if w in EQUIP:
            if EQUIP[w]:
                equips.append(EQUIP[w])
        elif w in MODS:
            m = MODS[w][gi]
            core = m.replace('de ', '').replace('com ', '')
            if m and core not in base and m not in mods:
                mods.append(m)
        elif w in MOVES:
            mods.append(MOVES[w][0])
        else:
            unknown.append(w.capitalize())
    parts = ([base] if base else []) + mods + unknown + list(dict.fromkeys(equips))
    out = re.sub(r'\s+', ' ', ' '.join(parts)).strip()
    return out[0].upper() + out[1:] if out else name


def main(src):
    data = json.loads(Path(src).read_text())
    out = []
    for e in data:
        out.append({
            'id': e['id'], 'pt': translate(e['name']), 'en': e['name'],
            'cat': CATEGORY.get(e.get('category'), e.get('category') or ''),
            'eq': EQUIPMENT.get(e.get('equipment'), 'Outro'),
            'mus': [MUSCLES.get(m, m) for m in e.get('primaryMuscles', [])],
            'lvl': e.get('level', ''),
        })
    dest = Path(__file__).resolve().parent.parent / 'js' / 'data' / 'exercises.json'
    dest.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    untranslated = sum(1 for x in out if x['pt'] == x['en'])
    print(f'{len(out)} exercícios -> {dest} ({untranslated} sem tradução)')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '/home/claude/yuhonas/free-exercise-db/dist/exercises.json')
