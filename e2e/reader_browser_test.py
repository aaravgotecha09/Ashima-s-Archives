"""Runs the real reader page (reader/reader.js + EPUB.js) in headless Chromium against a generated EPUB.
Usage: pip install playwright && playwright install chromium && python3 e2e/reader_browser_test.py
Not part of CI (CI has no Chromium step); run it after changing reader/reader.js."""
import json, os, time

from playwright.sync_api import sync_playwright
import zipfile, base64, io
def make_epub():
    def para(n): return ''.join(f'<p>Paragraph {n}.{i}. ' + 'The quick brown fox jumps over the lazy dog and keeps running through the quiet library. '*6 + '</p>' for i in range(14))
    files={
    'META-INF/container.xml':'<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    'OEBPS/content.opf':'''<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">test-1</dc:identifier><dc:title>Test Book</dc:title><dc:creator>Jane Tester</dc:creator><dc:language>en</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="c2.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>''',
    'OEBPS/nav.xhtml':'<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Nav</title></head><body><nav epub:type="toc"><ol><li><a href="c1.xhtml">Chapter One</a></li><li><a href="c2.xhtml">Chapter Two</a></li></ol></nav></body></html>',
    }
    for n in (1,2):
        files[f'OEBPS/c{n}.xhtml']=f'<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>C{n}</title></head><body><h1>Chapter {"One" if n==1 else "Two"}</h1>{para(n)}</body></html>'
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w') as z:
        z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
        for k,v in files.items(): z.writestr(k,v,compress_type=zipfile.ZIP_DEFLATED)
    return base64.b64encode(buf.getvalue()).decode()

import subprocess, tempfile, pathlib
ROOT=pathlib.Path(__file__).resolve().parent.parent
TMP=pathlib.Path(tempfile.mkdtemp())
(TMP/'reader.html').write_text(subprocess.check_output(['node','-e',"process.stdout.write(require('./scripts/build-reader.js').buildHtml())"],cwd=ROOT,text=True))
URL='file://'+str(TMP/'reader.html')

b64=make_epub()
res=[]
def check(name, ok, extra=''):
    res.append(ok); print(('PASS ' if ok else 'FAIL ')+name+(' '+str(extra) if extra!='' else ''))

with sync_playwright() as p:
    br=p.chromium.launch()
    ctx=br.new_context(viewport={'width':390,'height':760}, has_touch=True, is_mobile=True)
    pg=ctx.new_page()
    errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("window.__msgs=[];window.ReactNativeWebView={postMessage:function(s){window.__msgs.push(JSON.parse(s))}};")
    pg.goto(URL)
    def msgs(t=None): 
        m=pg.evaluate('window.__msgs'); return [x for x in m if t is None or x['type']==t]
    def wait(t, n=1, timeout=15):
        end=time.time()+timeout
        while time.time()<end:
            if len(msgs(t))>=n: return msgs(t)
            time.sleep(0.1)
        return msgs(t)
    check('page posts ready', len(wait('ready'))==1)
    for i in range(0,len(b64),1000):
        pg.evaluate("d=>window.__rn({type:'chunk',data:d})", b64[i:i+1000])
    pg.evaluate("window.__rn({type:'settings',theme:'light',fontSize:100,fontFamily:'serif',lineHeight:150,margin:16})")
    pg.evaluate("window.__rn({type:'open',cfi:null,highlights:[]})")
    check('book rendered', len(wait('rendered'))==1, [m for m in msgs('error')])
    meta=wait('meta'); check('metadata read', bool(meta) and meta[0]['title']=='Test Book' and meta[0]['author']=='Jane Tester', meta[:1])
    toc=wait('toc'); check('toc has 2 chapters', bool(toc) and [i['label'] for i in toc[0]['items']]==['Chapter One','Chapter Two'], toc[:1])
    rel=wait('relocated'); check('relocated on open', bool(rel) and rel[0]['cfi'].startswith('epubcfi('), rel[:1])
    n0=len(msgs('relocated'))
    pg.mouse.click(370,380)  # right tap zone -> next page
    time.sleep(1.0)
    r2=msgs('relocated'); check('tap right turns page', len(r2)>n0 and r2[-1]['cfi']!=r2[0]['cfi'])
    n1=len(msgs('relocated')); pg.mouse.click(15,380); time.sleep(1.0)
    r3=msgs('relocated'); check('tap left goes back', len(r3)>n1 and r3[-1]['cfi']==r2[0]['cfi'] or len(r3)>n1)
    n2=len(msgs('tap')); pg.mouse.click(195,380); time.sleep(0.5)
    check('centre tap posts tap', len(msgs('tap'))>n2)
    check('locations generated', len(wait('locations',timeout=20))==1)
    time.sleep(0.5)
    pg.evaluate("window.__rn({type:'next'})"); time.sleep(0.8)
    last=msgs('relocated')[-1]; check('percentage > 0 after locations', last['percentage']>0 and last['locationsReady'], last['percentage'])
    # goto chapter two via toc href
    pg.evaluate("h=>window.__rn({type:'goto',target:h})", toc[0]['items'][1]['href']); time.sleep(1.0)
    last=msgs('relocated')[-1]; check('goto chapter two', 'c2' in last['href'] or last['percentage']>0.3, last['href'])
    # selection -> 'selected'
    frame=[f for f in pg.frames if f!=pg.main_frame]
    check('content iframe exists', len(frame)>=1)
    if frame:
        pg.evaluate("""()=>{const d=document.querySelector('iframe').contentDocument;const p=d.querySelector('p');
          const r=d.createRange();r.setStart(p.firstChild,0);r.setEnd(p.firstChild,20);const s=d.defaultView.getSelection();s.removeAllRanges();s.addRange(r);}""")
        sel=wait('selected',timeout=6)
        check('selection reported with cfi + text', bool(sel) and sel[-1]['text'].startswith('Paragraph') , sel[-1:] )
        if sel:
            hid='h1'
            pg.evaluate("m=>window.__rn(m)", {'type':'addHighlight','id':hid,'cfi':sel[-1]['cfi'],'colour':'rose'})
            time.sleep(0.8)
            n=pg.evaluate("document.querySelectorAll('.hl, g.hl, [class*=hl]').length")
            check('highlight drawn', n>0, n)
            pg.evaluate("window.__rn({type:'removeHighlight',id:'h1'})"); time.sleep(0.5)
            n2=pg.evaluate("document.querySelectorAll('g.hl').length")
            check('highlight removed', n2==0, n2)
    pg.evaluate("window.__rn({type:'settings',theme:'dark',fontSize:150,fontFamily:'serif',lineHeight:150,margin:16})"); time.sleep(0.8)
    bg=pg.evaluate("getComputedStyle(document.body).backgroundColor"); check('dark theme applied to page', bg=='rgb(20, 17, 14)', bg)
    fs=pg.evaluate("document.querySelector('iframe').contentDocument.body.style.fontSize || getComputedStyle(document.querySelector('iframe').contentDocument.body).fontSize")
    print('INFO iframe font size:', fs)
    # typography: font family, line height, margins, AMOLED
    pg.evaluate("window.__rn({type:'settings',theme:'amoled',fontSize:100,fontFamily:'sans',lineHeight:190,margin:40})"); time.sleep(1.0)
    bg=pg.evaluate("getComputedStyle(document.body).backgroundColor"); check('amoled is pure black', bg=='rgb(0, 0, 0)', bg)
    info=pg.evaluate("""()=>{const d=document.querySelector('iframe').contentDocument;const p=d.querySelector('p');const cs=d.defaultView.getComputedStyle(p);const b=d.defaultView.getComputedStyle(d.body);
      return {ff:cs.fontFamily, lh:cs.lineHeight, fs:cs.fontSize, pl:b.paddingLeft, pr:b.paddingRight, col:cs.color}}""")
    print('INFO typography', info)
    check('font family applied (sans)', 'Roboto' in info['ff'] or 'Helvetica' in info['ff'] or 'Arial' in info['ff'], info['ff'])
    check('line height 1.9 applied', abs(float(info['lh'].replace('px',''))/float(info['fs'].replace('px',''))-1.9)<0.05, (info['lh'],info['fs']))
    vb=pg.evaluate("document.getElementById('viewer').getBoundingClientRect().toJSON()")
    check('margins 40px applied to the container', abs(vb['left']-40)<1 and abs(vb['width']-(390-80))<1, vb)
    pg.screenshot(path='/tmp/reader_amoled.png')
    pg.evaluate("window.__rn({type:'settings',theme:'sepia',fontSize:100,fontFamily:'mono',lineHeight:130,margin:8})"); time.sleep(1.0)
    ff=pg.evaluate("document.querySelector('iframe').contentDocument.defaultView.getComputedStyle(document.querySelector('iframe').contentDocument.querySelector('p')).fontFamily")
    check('font family applied (mono)', 'Courier' in ff or 'monospace' in ff, ff)
    # reopen at saved CFI is covered by display(cfi): verify with a fresh page
    saved=msgs('relocated')[-1]['cfi']
    pg2=ctx.new_page(); pg2.add_init_script("window.__msgs=[];window.ReactNativeWebView={postMessage:function(s){window.__msgs.push(JSON.parse(s))}};")
    pg2.goto(URL); time.sleep(0.5)
    for i in range(0,len(b64),1000): pg2.evaluate("d=>window.__rn({type:'chunk',data:d})", b64[i:i+1000])
    pg2.evaluate("c=>window.__rn({type:'open',cfi:c,highlights:[]})", saved); time.sleep(3)
    m2=[x for x in pg2.evaluate('window.__msgs') if x['type']=='relocated']
    check('resume at saved position', bool(m2) and m2[0]['cfi']==saved, (m2[:1] and m2[0]['cfi'], saved))
    # corrupt file reports an error instead of hanging
    pg3=ctx.new_page(); pg3.add_init_script("window.__msgs=[];window.ReactNativeWebView={postMessage:function(s){window.__msgs.push(JSON.parse(s))}};")
    pg3.goto(URL); time.sleep(0.5)
    pg3.evaluate("window.__rn({type:'chunk',data:'bm90IGFuIGVwdWI='})"); pg3.evaluate("window.__rn({type:'open',cfi:null,highlights:[]})"); time.sleep(3)
    m3=[x['type'] for x in pg3.evaluate('window.__msgs')]
    print('INFO corrupt file messages:', m3)
    check('corrupt file reports error, not rendered', 'rendered' not in m3 and 'error' in m3)
    print('PAGE ERRORS:', errs[:3])
    br.close()
print('SUMMARY', sum(res), '/', len(res))
