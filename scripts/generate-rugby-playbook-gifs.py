#!/usr/bin/env python3
"""Deterministic annotated GIFs sampled from the production playbook engine.
Run with Node.js and Pillow 13.x; no third-party playbook or image inputs.
"""
import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/media/rugby-playbook'
FONT = Path(os.environ.get('RUGBY_GIF_FONT', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
BOLD = Path(os.environ.get('RUGBY_GIF_FONT_BOLD', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'))
W, H, FPS = 720, 1040, 12
COLORS = dict(bg='#0c2119', panel='#193b2c', field='#174b34', line='#537b63', gold='#f3d58a', red='#f39a91', white='#edf5ed', mint='#b8f1db', muted='#c9d8cc')

def font(size, bold=False):
    return ImageFont.truetype(str(BOLD if bold else FONT), size)

def paragraph(draw, text, xy, size=25, fill=None, width=640, max_lines=4):
    face = font(size)
    words, lines, line = text.split(), [], ''
    for word in words:
        trial = (line + ' ' + word).strip()
        if draw.textlength(trial, font=face) > width and line:
            lines.append(line)
            line = word
        else:
            line = trial
    if line:
        lines.append(line)
    if len(lines) > max_lines:
        raise ValueError(f'Caption exceeds {max_lines} lines: {text}')
    x, y = xy
    for line in lines:
        draw.text((x, y), line, font=face, fill=fill or COLORS['white'])
        y += size + 10
    return y

def pt(a):
    return (40 + a['x'] * 20, 314 + a['y'] * 12)

def arrow(draw, a, b, color, width=3):
    if math.dist(a, b) < 5:
        return
    draw.line([a, b], fill=color, width=width)
    angle = math.atan2(b[1]-a[1], b[0]-a[0])
    head = [(b[0]-10*math.cos(angle+t), b[1]-10*math.sin(angle+t)) for t in (-.55,.55)]
    draw.polygon([b, *head], fill=color)

def draw_frame(item, state, progress, stage, caption):
    im = Image.new('RGB', (W, H), COLORS['bg'])
    d = ImageDraw.Draw(im)
    p, example = item['play'], item['example']
    d.text((30, 22), 'MILELE FIT  /  RUGBY ACADEMY', font=font(21, True), fill=COLORS['gold'])
    d.text((30, 62), p['name'], font=font(38, True), fill=COLORS['white'])
    a, b = example['format'].split('v')
    d.text((30, 117), f'{a} attackers / {b} '+('defender' if b=='1' else 'defenders'), font=font(25), fill=COLORS['gold'])
    d.text((30, 157), item['look']['name'], font=font(25), fill=COLORS['muted'])
    d.rounded_rectangle((24, 208, 696, 692), radius=20, fill=COLORS['panel'])
    d.text((40, 225), 'ATTACK  →     GOLD: ATTACK     RED: DEFENSE', font=font(21, True), fill=COLORS['white'])
    d.rounded_rectangle((40, 292, 680, 654), radius=10, fill=COLORS['field'], outline=COLORS['line'], width=2)
    for x in range(40, 681, 128):
        d.line((x, 294, x, 653), fill=COLORS['line'], width=1)
    for y in (314, 392, 470, 548, 626):
        d.line((40, y, 680, y), fill=COLORS['line'], width=1)
    # Show traversed routes, never invent movement independently of the source engine.
    for i, _ in enumerate(state['attack']):
        points = [pt(f['attack'][i]) for f in item['frames'][:math.floor(progress)+1]] + [pt(state['attack'][i])]
        if len(points)>1:
            d.line(points, fill=COLORS['mint'], width=3)
    for i, actor in enumerate(state['defense']):
        arrow(d, pt(item['frames'][0]['defense'][i]), pt(actor), COLORS['red'], 2)
    # Label offsets keep converging players readable without changing their true positions.
    actors=[(True,i,a) for i,a in enumerate(state['defense'])]+[(False,i,a) for i,a in enumerate(state['attack'])]
    anchors=[pt(a) for _,_,a in actors]
    labels=[]
    for index,(defending,i,actor) in enumerate(actors):
        anchor=anchors[index]
        candidates=sorted([(dx*42,dy*42) for dx in range(-3,4) for dy in range(-3,4)],key=lambda q:(q[0]**2+q[1]**2,q[0],q[1]))
        chosen=None
        for dx,dy in candidates:
            q=(anchor[0]+dx,anchor[1]+dy)
            if not (62<=q[0]<=658 and 312<=q[1]<=632):
                continue
            if any(math.dist(q,other)<45 for other in labels):
                continue
            if any(j!=index and math.dist(q,other)<26 for j,other in enumerate(anchors)):
                continue
            chosen=q
            break
        if chosen is None:
            raise ValueError('Cannot place readable player label')
        labels.append(chosen)
    for (defending,i,actor),anchor,(x,y) in zip(actors,anchors,labels):
        color=COLORS['red'] if defending else COLORS['gold']
        d.line([anchor,(x,y)],fill=color,width=2)
        d.ellipse((anchor[0]-5,anchor[1]-5,anchor[0]+5,anchor[1]+5),fill=color,outline=COLORS['bg'])
        if not defending and state['owner']==i:
            d.ellipse((x-24,y-24,x+24,y+24),outline=COLORS['white'],width=3)
        d.ellipse((x-20,y-20,x+20,y+20),fill=color,outline=COLORS['bg'],width=2)
        d.text((x,y),actor['number'],font=font(22,True),fill=COLORS['bg'],anchor='mm')
    ball = pt(state['ball'])
    if state['owner'] is None:
        f = math.floor(progress)
        arrow(d, pt(item['frames'][f]['ball']), pt(item['frames'][min(f+1,len(item['frames'])-1)]['ball']), COLORS['white'], 2)
    # Offset carried ball just enough to keep both jersey and ball readable.
    bx, by = ball if state['owner'] is None else (ball[0]-22, ball[1]-18)
    d.ellipse((bx-9,by-6,bx+9,by+6),fill='#fff6d3',outline='#574221',width=2)
    d.text((40, 661), 'DOTS: POSITIONS  •  TRAILS: RUNS  •  OVAL: BALL', font=font(18), fill=COLORS['muted'])
    d.text((30, 716), stage, font=font(26, True), fill=COLORS['gold'])
    paragraph(d, caption, (30, 762), size=27, max_lines=4)
    d.line((30, 938, 690, 938), fill=COLORS['line'], width=2)
    d.text((30, 955), 'Teaching example • Read, adapt, reconnect', font=font(23), fill=COLORS['mint'])
    d.text((30, 990), 'milelefit.com  •  Original design / field validation pending', font=font(19), fill=COLORS['muted'])
    return im

def source():
    js = """const b=require('./public/rugby-playbook-data'); console.log(JSON.stringify(b.plays.map(p=>{const e=b.gifExamples[p.id],s=b.scenario(p.id,e.format,e.defense,e.receiver);return {...s,example:e};})));"""
    return json.loads(subprocess.check_output(['node', '-e', js], cwd=ROOT, text=True))

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {'schemaVersion':1,'engine':'rugby-playbook-data.js scenario + sample','engineSha256':hashlib.sha256((ROOT/'public/rugby-playbook-data.js').read_bytes()).hexdigest(),'generatorSha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),'width':W,'height':H,'plays':[]}
    items=source()
    # Sampling occurs in Node too, so wrap passes and ball flight use exact browser interpolation.
    js="""const b=require('./public/rugby-playbook-data');let s='';process.stdin.on('data',c=>s+=c);process.stdin.on('end',()=>console.log(JSON.stringify(JSON.parse(s).map(x=>b.sample(x.frames,x.progress)))));"""
    for item in items:
        e, last = item['example'], len(item['frames'])-1
        connect='After reception, the carrier advances and the other attackers reconnect as support.'
        schedule=[(0,2400,'01  READ THE DEFENSE',e['read'])]
        for start,end,seconds,title,caption in [(0,2,2.4,'02  CREATE A REAL THREAT',e['move']),(2,4,2.4,'03  READ AND RELEASE',e['release']),(4,last,2.8,'04  ADVANCE WITH SUPPORT',connect)]:
            for tick in range(1,round(seconds*FPS)+1):
                schedule.append((start+(end-start)*tick/round(seconds*FPS),80,title,caption))
        schedule.append((last,3400,'05  IF THE OPENING CLOSES',e['adjust']))
        samples=json.loads(subprocess.check_output(['node','-e',js],cwd=ROOT,input=json.dumps([{'frames':item['frames'],'progress':x[0]} for x in schedule]),text=True))
        images=[draw_frame(item,state,p,title,text) for state,(p,_,title,text) in zip(samples,schedule)]
        # A fixed palette prevents distracting changes in field and shirt colors between frames.
        palette=images[0].quantize(colors=128,method=Image.Quantize.MEDIANCUT)
        paletted=[im.quantize(palette=palette,dither=Image.Dither.NONE) for im in images]
        path=OUT/(item['play']['id']+'.gif')
        paletted[0].save(path,save_all=True,append_images=paletted[1:],duration=[s[1] for s in schedule],loop=0,disposal=1,optimize=False)
        poster=OUT/(item['play']['id']+'.png');images[0].save(poster,optimize=True)
        # Decode output to verify animation, dimensions and duration, not just file existence.
        with Image.open(path) as gif:
            durations=[]
            for frame in range(gif.n_frames):
                gif.seek(frame);durations.append(gif.info.get('duration',0))
            assert gif.n_frames>40 and gif.size==(W,H) and sum(durations)>12000
            record={'id':item['play']['id'],'name':item['play']['name'],'format':e['format'],'defense':e['defense'],'receiver':e['receiver'],'gif':'/media/rugby-playbook/'+path.name,'poster':'/media/rugby-playbook/'+poster.name,'frames':gif.n_frames,'durationMs':sum(durations),'bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'posterSha256':hashlib.sha256(poster.read_bytes()).hexdigest()}
        manifest['plays'].append(record)
        print(json.dumps(record),flush=True)
    (OUT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')

if __name__=='__main__':
    main()
