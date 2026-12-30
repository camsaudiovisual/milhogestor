"""Após npm run build com login, execute python -X utf8 -B testes/e2e/exemplo_voz.py na raiz."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
with sync_playwright() as w:
 b=w.chromium.launch()
 for width in (1366,390):
  p=b.new_page(viewport=dict(width=width,height=850),service_workers='block')
  p.set_default_timeout(5000)
  errors=[]
  p.on("pageerror",lambda e:errors.append(str(e)))
  url='https://milhogestor.invalid/'
  def local(r):
   x=Path('dist')/urlsplit(r.request.url).path.lstrip('/')
   r.fulfill(path=x if x.is_file() else 'dist/index.html')
  p.route(url+'**',local)
  p.add_init_script("""indexedDB.open=()=>{throw Error('Banco indisponível')};
  if (!localStorage.getItem('milhogestor-usuario')) localStorage.setItem('milhogestor-usuario',JSON.stringify({id:'41493a78-93af-4456-8622-a3bf49d6665f',email:'Meus registros'}));
  sessionStorage.setItem('milhogestor-usuario','sim')""")
  p.goto(url)
  p.get_by_role('button',name='Explorar fazenda de exemplo').click()
  p.wait_for_url('**/painel?demo=1')
  try:
   p.get_by_role('heading',name='Fazenda Santa Rita').first.wait_for()
   p.reload()
   p.get_by_role('heading',name='Fazenda Santa Rita').first.wait_for()
   assert 'Cerrado' in p.locator('body').inner_text()
   p.locator('a[href*="/fazendas?demo=1"]:visible').first.click()
   p.get_by_text("Baixada",exact=True).first.wait_for()
   assert 'Nova fazenda' not in p.locator('body').inner_text()
   assert '41493a78' in p.evaluate("localStorage.getItem('milhogestor-usuario')")
   p.get_by_role('link',name='Voltar à página inicial').click()
   p.wait_for_url(url)
   assert not errors, errors
  except:
   print(errors,p.url,p.locator('body').inner_text()[:500]);raise
  p.close()
 for width in (390,):
  p=b.new_page(viewport=dict(width=width,height=850),service_workers='block')
  p.set_default_timeout(5000)
  errors=[]
  p.on("pageerror",lambda e:errors.append(str(e)))
  url='https://milhogestor.invalid/'
  def local(r):
   x=Path('dist')/urlsplit(r.request.url).path.lstrip('/')
   r.fulfill(path=x if x.is_file() else 'dist/index.html')
  p.route(url+'**',local)
  import json
  p.add_init_script("""
  localStorage.setItem('milhogestor-usuario', JSON.stringify({id:'test-local', email:'test@example.invalid',porEmail:true}));
  window.SpeechRecognition=class { start() { setTimeout(()=>{this.onresult({results:[[{transcript:'Chuva leve'}],[{transcript:'na sede.'}]]});this.onend()},10) } abort(){} }""")
  p.route('https://*.workers.dev/**',lambda r:r.abort())
  p.goto(url,wait_until='networkidle')
  p.evaluate("""async data=>{let db=await new Promise(r=>{let a=indexedDB.open('milhogestor-test-local');a.onsuccess=()=>r(a.result)});
  let tx=db.transaction([...Object.keys(data),'meta','perfis'],'readwrite')
  tx.objectStore('meta').put(new Date().toISOString(),'atualizadoEm')
  tx.objectStore('perfis').put({id:'test-local',nome:'Teste',peso_saca_kg:60,termos_aceitos_em:'2026-01-01'})
  for (let [k,rows] of Object.entries(data))for(let row of rows)tx.objectStore(k).put(row)
  await new Promise(r=>tx.oncomplete=r);db.close()}""",json.loads(Path('src/dados/exemplo.json').read_text()))
  p.goto(url+'diario/novo?tipo=plantio',wait_until='networkidle')

  t=p.locator('#campo-observacoes')
  t.fill('Antes.')
  p.get_by_role('button',name='Ditar observações').click()
  from playwright.sync_api import expect
  expect(t).to_have_value('Antes. Chuva leve na sede.')

  assert t.input_value()=='Antes. Chuva leve na sede.'
  assert not errors, errors
 b.close()