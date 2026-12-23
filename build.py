from base64 import b64encode
import json
from pathlib import Path
from xml.sax.saxutils import escape

project = Path(__file__).resolve().parent
work = project / 'src'
page = (work / 'page.html').read_text(encoding='utf-8')
for label, filename in [
    ('STYLES', 'style.css'), ('ENGINE', 'engine.js'), ('AUDIO', 'audio.js'),
    ('ANGLER', 'angler.js'), ('GAME', 'game.js'), ('MARKET_JS', 'market.js'), ('MARKET_CSS', 'market.css'),
]:
    page = page.replace(f'/*__{label}__*/', (work / filename).read_text(encoding='utf-8'))
page = page.replace('<!--__MARKET_HTML__-->', (work / 'market.html').read_text(encoding='utf-8'))
gear = json.loads((work / 'gear.json').read_text(encoding='utf-8'))
page = page.replace('/*__GEAR__*/ {}', json.dumps(gear))
fish = json.loads((work / 'fish.json').read_text(encoding='utf-8'))
page = page.replace('/*__FISH__*/ []', json.dumps(fish)).replace('__SPECIES_COUNT__', str(len(fish)))
locations = json.loads((work / 'locations.json').read_text(encoding='utf-8'))
page = page.replace('/*__LOCATIONS__*/ []', json.dumps(locations))


def data_url(filename, mime='image/png'):
    encoded = b64encode((work / 'art' / filename).read_bytes()).decode('ascii')
    return f'data:{mime};base64,{encoded}'


def fish_art(species):
    if species.get('art'):
        return data_url(species['art'] + '.png')
    color = escape(species['color'], {'"': '&quot;'})
    shape = species.get('shape', 'streamlined')
    pattern = species.get('pattern', 'plain')
    fin_color = escape(species.get('finColor', species['color']), {'"': '&quot;'})
    belly_color = escape(species.get('bellyColor', '#e6dfbf'), {'"': '&quot;'})
    bodies = {
        'streamlined': 'M12 56Q32 30 88 30Q144 28 190 49L204 41 232 24 222 56 232 88 204 71 190 63Q133 88 77 81Q30 77 12 56Z',
        'slim': 'M10 56Q42 38 91 39Q151 38 194 50L233 28 222 56 233 84 194 62Q135 77 75 73Q30 71 10 56Z',
        'needle': 'M3 56L37 50Q93 41 185 51L232 35 222 56 232 77 185 62Q83 73 37 62Z',
        'round': 'M14 56Q28 22 89 20Q151 20 187 48L229 28 218 56 229 84 187 66Q142 101 79 92Q28 87 14 56Z',
        'tuna': 'M10 56Q37 26 102 24Q150 28 191 50L236 17 219 56 236 95 191 62Q139 90 91 88Q35 83 10 56Z',
        'rooster': 'M13 56Q40 26 99 29Q153 30 188 49L232 23 220 56 232 89 188 63Q131 91 79 82Q32 77 13 56Z',
        'flat': 'M18 56Q48 3 110 12Q157 20 187 49L224 38 220 56 224 74 187 63Q146 100 99 102Q42 104 18 56Z',
        'sole': 'M16 56Q46 19 121 28Q171 32 196 50L225 43 225 69 196 63Q150 86 91 83Q40 82 16 56Z',
        'eel': 'M8 56Q21 42 57 48C110 59 137 37 179 48Q211 61 237 54Q210 83 178 68C136 55 109 82 61 69Q24 73 8 56Z',
        'ray': 'M14 56L55 43Q73 19 104 6L116 33Q131 47 158 51L239 54 158 60Q131 65 116 80L104 106Q73 94 55 69Z',
        'thresher': 'M7 56Q45 34 103 38L130 14 139 40 186 50Q209 15 234 3L220 44 211 58 232 77 203 70 186 63Q131 81 86 77L69 95 66 74Q28 70 7 56Z',
        'hammerhead': 'M12 39Q16 29 26 39L34 48Q97 32 119 37L140 13 147 40 187 50L230 21 218 56 231 87 187 63Q123 87 82 73L63 95 61 70 34 65 25 76Q14 86 12 73L20 56Z',
        'trout': 'M10 56Q34 29 92 30Q147 31 191 49L232 29 222 56 232 84 191 63Q137 87 81 81Q29 76 10 56Z',
        'perch': 'M10 56Q32 24 94 28Q153 30 190 49L231 31 220 56 231 81 190 64Q130 89 77 82Q27 76 10 56Z',
        'bream': 'M13 56Q26 15 92 12Q153 14 188 47L229 28 218 56 229 84 188 67Q137 106 75 97Q25 90 13 56Z',
        'carp': 'M12 57Q28 21 94 22Q152 23 190 48L230 33 220 56 230 81 190 65Q135 100 77 90Q28 82 12 57Z',
        'pike': 'M5 56L28 47Q80 38 157 44L194 51 234 33 223 56 234 80 193 63Q113 80 45 68L13 65Z',
    }
    body = bodies[shape]
    decorations = ''
    if pattern in ('stripe', 'gold'):
        stripe = '#d8b960' if pattern == 'gold' else '#354f5b'
        decorations += f'<path d="M35 55Q111 48 197 56" fill="none" stroke="{stripe}" stroke-width="3" opacity=".65"/>'
    if pattern == 'stripes':
        decorations += ''.join(f'<path d="M36 {43 + i * 7}Q115 {39 + i * 8} 192 {51 + i * 3}" fill="none" stroke="#2e4b52" stroke-width="1.6" opacity=".65"/>' for i in range(5))
    if pattern in ('bands', 'diagonal'):
        decorations += ''.join(f'<path d="M{49 + i * 26} 22l{-9 if pattern == "bands" else 26} 70" stroke="#263d46" stroke-width="7" opacity=".48"/>' for i in range(6))
    if pattern in ('mottled', 'spots', 'gold-spots', 'orange-spots'):
        spot_color = {'gold-spots': '#e5c35a', 'orange-spots': '#e9a363'}.get(pattern, '#263d37')
        decorations += ''.join(f'<ellipse cx="{48 + (i * 29) % 141}" cy="{30 + (i * 17) % 53}" rx="{2 + i % 3}" ry="{1.5 + i % 2}" fill="{spot_color}" opacity=".58"/>' for i in range(24))
    if pattern == 'spot':
        decorations += '<ellipse cx="63" cy="51" rx="7" ry="9" fill="#253337" opacity=".8"/>'
    if pattern == 'tail-spot':
        decorations += '<circle cx="181" cy="55" r="5" fill="#243534" stroke="#cfbf89"/>'
    if pattern in ('pale-spots', 'trout-spots'):
        for i in range(32):
            x, y = 48 + (i * 29) % 138, 34 + (i * 17) % 42
            spot = '#e0cc9d' if pattern == 'pale-spots' else ('#b04d3d' if i % 4 == 0 else '#354d40')
            decorations += f'<circle cx="{x}" cy="{y}" r="2.2" fill="{spot}" stroke="#ded3ac" stroke-width=".75"/>'
    if pattern == 'large-scales':
        decorations += ''.join(f'<path d="M{x} {y}q6 9 13 0" fill="none" stroke="#655e3a" stroke-width="1.4" opacity=".65"/>' for y in range(33, 88, 11) for x in range(49 + y % 4, 184, 14))
    scales = ''.join(f'<path d="M{x} {y}q5 4 9 0" fill="none" stroke="#eef3df" stroke-width=".7" opacity=".2"/>' for y in range(39, 80, 8) for x in range(48 + (y % 3) * 3, 186, 12))
    fins = ''
    if shape not in ('eel', 'ray', 'flat', 'sole', 'thresher', 'hammerhead'):
        dorsal = {
            'rooster': 'M70 31Q76 3 83 29L92 1 98 28 111 5 115 29 127 10 130 30 144 19 146 35',
            'perch': 'M61 32L66 16 75 26 82 9 91 24 99 8 107 25 117 13 129 31 147 20 162 41',
            'pike': 'M154 46L164 24 187 46',
        }.get(shape, 'M64 32L77 10 95 23 120 17 143 35')
        fins = f'<path d="{dorsal}" fill="{fin_color}" stroke="#b7c6b9" stroke-width="1" opacity=".88"/><path d="M92 78L114 101 129 81" fill="{fin_color}" stroke="#bdc9b5" stroke-width="1"/>'
    if shape == 'carp':
        fins += '<path d="M19 63q-2 9 6 11m-5-12q5 9 10 7" fill="none" stroke="#95845f" stroke-width="1.4"/>'
    if shape in ('flat', 'sole'):
        fins = f'<path d="M32 40Q99 -4 176 42M33 74Q96 117 178 72" fill="none" stroke="{color}" stroke-width="8" opacity=".55"/>'
    eye_y = 49 if shape not in ('flat', 'sole', 'ray') else 48
    eye = f'<circle cx="29" cy="{eye_y}" r="5.2" fill="#dccb8c" stroke="#36433e" stroke-width="1.2"/><circle cx="28" cy="{eye_y}" r="2.8" fill="#112327"/><circle cx="27" cy="{eye_y - 1}" r="1" fill="#f7f4dc"/>'
    if shape in ('flat', 'sole', 'ray'):
        eye += '<circle cx="36" cy="59" r="3.4" fill="#d8cfa5"/><circle cx="35" cy="59" r="2" fill="#173131"/>'
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="240" height="112" viewBox="0 0 240 112">
      <defs><linearGradient id="body" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#263d48"/>
      <stop offset=".42" stop-color="{color}"/><stop offset=".72" stop-color="#bac9bd"/><stop offset="1" stop-color="{belly_color}"/></linearGradient>
      <clipPath id="fish"><path d="{body}"/></clipPath></defs>{fins}
      <path d="{body}" fill="url(#body)" stroke="#536b69" stroke-width="1.2"/>
      <g clip-path="url(#fish)">{scales}{decorations}
      <path d="M25 41Q100 20 190 51" fill="none" stroke="#eff1d4" stroke-width="1.3" opacity=".5"/></g>
      <path d="M44 40Q52 56 43 71M14 59l15 2" fill="none" stroke="#3b514d" stroke-width="1.5" opacity=".8"/>
      <path d="M63 59Q82 62 91 78Q72 75 63 59Z" fill="{color}" stroke="#4f6b69" opacity=".8"/>{eye}</svg>'''
    return 'data:image/svg+xml;base64,' + b64encode(svg.encode('utf-8')).decode('ascii')


def gear_art(item, kind):
    if item.get('art'):
        return data_url(item['art'] + '.png')
    color = escape(item['color'], {'"': '&quot;'})
    hook = '<path d="M67 48v11q0 12-9 8-5-3-2-8l3 4" fill="none" stroke="#c4d3d3" stroke-width="2.2"/>'
    if kind == 'rods':
        drawing = f'''<path d="M14 76Q46 44 92 12" fill="none" stroke="{color}" stroke-width="3"/>
          <path d="M15 75l18-18" stroke="#765239" stroke-width="7" stroke-linecap="round"/>
          <path d="M18 72l13-13" stroke="#caa87c" stroke-width="3" stroke-dasharray="2 2"/>
          <g fill="none" stroke="#dce1d7" stroke-width="1.3"><ellipse cx="48" cy="48" rx="3" ry="4"/>
          <ellipse cx="67" cy="32" rx="2.5" ry="3"/><ellipse cx="84" cy="18" rx="2" ry="2.5"/></g>
          <path d="M36 57l7 6" stroke="#e1ccb0" stroke-width="2"/>
          <circle cx="44" cy="63" r="7" fill="#344c50" stroke="{color}" stroke-width="2"/>
          <circle cx="44" cy="63" r="3" fill="#b8c8c9"/>
          <path d="M46 64l9 5h4" fill="none" stroke="#d9b98d" stroke-width="2"/>'''
    else:
        shape = item.get('shape', 'minnow')
        if shape == 'spoon':
            drawing = f'<path d="M54 17C22 27 27 53 48 53s39-28 6-36Z" fill="url(#metal)" stroke="{color}" stroke-width="2"/><path d="M48 24Q32 37 44 45" fill="none" stroke="#fff" opacity=".65" stroke-width="3"/>'
        elif shape == 'skirt':
            drawing = f'<path d="M36 36Q35 12 50 13T65 36Z" fill="url(#metal)" stroke="{color}"/>'
            drawing += ''.join(f'<path d="M{38 + i * 4} 35Q{25 + i * 9} 54 {32 + i * 7} 70" fill="none" stroke="{color}" stroke-width="3.3" stroke-linecap="round"/>' for i in range(7))
        elif shape == 'crab':
            drawing = f'<g fill="none" stroke="{color}" stroke-width="3"><path d="M35 39l-13-8-5 8m18 7-15 6-2 8m47-21 13-8 5 8M65 46l15 6 2 8M37 32 27 20 17 24m46 8 10-12 10 4"/></g><ellipse cx="50" cy="42" rx="20" ry="14" fill="{color}" stroke="#e9bd99"/><path d="M37 39Q50 29 63 39" fill="none" stroke="#f5c7aa" stroke-width="2"/>'
        elif shape == 'soft':
            drawing = f'<path d="M34 20C74 13 73 44 49 43S24 62 54 65" fill="none" stroke="{color}" stroke-width="12" stroke-linecap="round"/><path d="M33 18C70 15 69 39 48 40" fill="none" stroke="#ffe1c4" opacity=".55" stroke-width="3"/>'
        else:
            drawing = f'<path d="M16 36Q44 10 72 30l14-6-4 15 4 12-16-7Q41 56 16 36Z" fill="url(#metal)" stroke="{color}" stroke-width="1.5"/><path d="M25 28Q49 21 66 30" fill="none" stroke="{color}" stroke-width="5"/>'
        drawing += hook + '<circle cx="39" cy="31" r="3" fill="#152f35" stroke="#e8deb7" stroke-width="1"/>'
        drawing += '<circle cx="49" cy="15" r="3" fill="none" stroke="#d2d9d2" stroke-width="1.5"/>'
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="104" height="88" viewBox="0 0 104 88">
      <defs><linearGradient id="metal" x2=".4" y2="1"><stop stop-color="#f0ebd5"/>
      <stop offset=".5" stop-color="{color}"/><stop offset="1" stop-color="#3a575b"/></linearGradient></defs>{drawing}</svg>'''
    return 'data:image/svg+xml;base64,' + b64encode(svg.encode('utf-8')).decode('ascii')


art = {species['id']: [fish_art(species), species['color']] for species in fish}
for kind, items in gear.items():
    for item in items:
        art[item['id']] = [gear_art(item, kind), item['color']]
angler = {pose: data_url(f'angler-{pose}.png') for pose in ['idle', 'backswing', 'casting', 'reeling']}
location_art = {place['id']: data_url(place['scene'], 'image/jpeg' if place['scene'].endswith('.jpg') else 'image/png') for place in locations}
page = page.replace('/*__LOCATION_ART__*/ {}', json.dumps(location_art))
page = page.replace('/*__ART__*/ {}', json.dumps(art)).replace('/*__ANGLER_ART__*/ {}', json.dumps(angler))
page = page.replace('__SCENE__', data_url('pier-v2.jpg', 'image/jpeg'))
page = page.replace('__FISH_MACKEREL__', art['mackerel'][0])

game_bytes = page.encode('utf-8')
for filename in ('index.html', 'Breakwater.html'):
    (project / filename).write_bytes(game_bytes)
