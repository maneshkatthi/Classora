"""Generate synthetic electronics course material under ignored test output."""
from pathlib import Path
import random
from PIL import Image, ImageDraw
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from pptx import Presentation
from pptx.util import Inches
from docx import Document
from openpyxl import Workbook


out = Path(__file__).resolve().parents[1] / '.release-test' / 'files'
out.mkdir(exist_ok=True, parents=True)
rng = random.Random(17)
scan = Image.frombytes('L', (2800, 2100), rng.randbytes(2800*2100)).point(lambda x: 190+x//4)
draw = ImageDraw.Draw(scan)
for y in range(200,1900,200):
    draw.line([(100,y),(500,y),(500,y-100),(1100,y-100),(1100,y),(2600,y)], width=10,fill=20)
scan.save(out/'trace.png')
scan.rotate(180).save(out/'inverse.png')
pdfmetrics.registerFont(TTFont('Vera','Vera.ttf'))
c = Canvas(str(out/'signals.pdf'), pagesize=(960,540))
for i in range(48):
    c.setFont('Vera',28)
    c.drawString(30,480,f'Signal processing   /   Laboratory {i+1:02}')
    c.drawString(30,420,'RC filter    f = 1 / (2πRC)    R = 10 kΩ')
    if i in (23,47):
        c.drawImage(str(out/('trace.png' if i==23 else 'inverse.png')),110,35,720,360)
    else:
        for x in range(60,800,160):
            c.rect(x,200,80,100)
            c.line(x+80,250,x+160,250)
        c.drawString(30,80,'Clock and data timing')
    c.showPage()
c.save()
deck=Presentation()
for i in range(12):
    slide=deck.slides.add_slide(deck.slide_layouts[5])
    slide.shapes.title.text=f'Digital logic / waveform {i+1}'
    slide.shapes.add_picture(str(out/'trace.png'), Inches(1), Inches(2), Inches(8), Inches(5))
deck.save(out/'logic.pptx')
doc=Document()
book=Workbook()
for row in [('Roll number','Topic'),('EC105','Clock timing'),('EC205','RC filters')]:
    doc.add_paragraph('  '.join(row))
    book.active.append(row)
doc.save(out/'topics.docx')
book.save(out/'topics.xlsx')
for f in out.iterdir():
    print(f.name,f.stat().st_size)
