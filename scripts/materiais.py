"""Usa a página local do MilhoGestor, as capturas Android e o FFmpeg. Não envia arquivos."""
import argparse
import base64
import cv2
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "testes/e2e"))
from base import abrir, servidor, sync_playwright

PLAY = RAIZ / "docs/lancamento/play"
SOCIAL = PLAY.parent / "divulgacao"
FPS = 24
DURACAO = 25
CENAS = [
    (0, "abertura", "Quanto custa<br>produzir uma<br><em>saca de milho?</em>", ""),
    (3.5, "registrar", "Anote até<br><em>sem sinal.</em>", "Toque em Despesa para lançar um gasto."),
    (7.5, "diario", "Organize a<br><em>semana.</em>", "Confira o que falta em cada talhão."),
    (11.5, "financeiro", "Confira o custo<br><em>por saca.</em>", "Veja os gastos da safra no Financeiro."),
    (15.5, "conta", "Custo estimado<br><em>por saca</em>", "Fazenda Santa Rita • Dados fictícios"),
    (20.5, "fim", "Teste com uma<br><em>safra pronta.</em>", "Explore uma safra pronta com dados fictícios."),
]


def imagem(arquivo):
    return "data:image/png;base64," + base64.b64encode(arquivo.read_bytes()).decode()


DEMO = "https://milhogestor.pages.dev/"


def criar_qr():
    matriz = cv2.QRCodeEncoder_create().encode(DEMO)
    qr = cv2.copyMakeBorder(matriz, 4, 4, 4, 4, cv2.BORDER_CONSTANT, value=255)
    qr = cv2.resize(qr, None, fx=12, fy=12, interpolation=cv2.INTER_NEAREST)
    assert cv2.QRCodeDetector().detectAndDecode(qr)[0] == DEMO
    assert cv2.imwrite(str(SOCIAL / "demonstracao.png"), qr)


def montar(p):
    criar_qr()
    p.goto("/")
    p.locator("nav svg").first.wait_for()
    marca = p.locator("nav span:has(>svg)").filter(has_text="MilhoGestor").first.evaluate("e=>e.outerHTML")
    campo = p.locator("svg.paisagem").first.evaluate("e=>e.outerHTML")
    p.evaluate("""([marca,campo,telas,qr])=>{
      document.documentElement.className=''
      document.body.innerHTML='<main id="quadro"><header>'+marca+'</header><div id="fala"></div><div id="nota"></div><div id="qr"><img src="'+qr+'"></div><div id="video-cta">Teste grátis</div>'+
        '<div id="campo">'+campo+'</div><div id="aparelho"><img id="tela"><div id="alvo"></div></div>'+
        '<div id="valores"><div>Gastos da safra<strong>R$ 228.910,00</strong></div>'+
        '<div>Produção estimada<strong>14.650 sacas</strong></div>'+
        '<div>Gastos divididos pela produção<strong>R$ 15,63</strong></div></div><div id="amostra">Fazenda Santa Rita · Dados fictícios</div></main>'
      window.telas=telas
      return Promise.all(Object.values(telas).map(src=>{let img=new Image();img.src=src;return img.decode()}))
    }""", [marca, campo, {n: imagem(PLAY / (n + ".png")) for n in ("financeiro","diario","registrar")}, imagem(SOCIAL / "demonstracao.png")])
    p.locator("#nota").evaluate("(el,endereco)=>el.dataset.endereco=endereco", DEMO.removeprefix("https://").rstrip("/"))
    p.add_style_tag(content="""
      *,*::after,*::before{animation:none!important;transition:none!important}
      body{margin:0}
      #quadro{background:linear-gradient(#d5edff,#fffdf3 49%,#ffe693);overflow:hidden;color:#073e29;
        width:100vw;height:100vh;position:relative;font:550 44px/1.2 'DM Sans Variable',sans-serif;letter-spacing:-.025em}
      #quadro>*{position:absolute}
      #quadro header{top:184px;left:80px;z-index:5;font:750 65px/1 'Figtree Variable';letter-spacing:-.04em}
      #quadro header>span{font-size:inherit;gap:10px}
      #quadro header svg{width:1.2em;height:1.2em}
      #fala{top:400px;left:80px;font-size:122px;font-weight:660;letter-spacing:-.064em;line-height:1.005;z-index:4}
      #fala em{font:italic 400 1.035em/.98 'DM Serif Display';letter-spacing:-.04em;color:#12683e}
      #nota{left:86px;top:810px;max-width:865px;font-size:49px}
      #campo{bottom:-3px;width:100%;height:856px;background:linear-gradient(transparent 0%,#ffeaaf 55%,#083f2c 56%)}
      #campo .paisagem{width:2240px;position:absolute;bottom:228px;left:50%;margin:0;transform:translateX(-50%)}
      #quadro.abertura #campo::after,#quadro.fim #campo::after{content:"";position:absolute;inset:auto 0 220px;height:123px;background:linear-gradient(transparent,#083f2c 94%)}
      #campo .esquerda{transform:translateX(245px)}
      #campo .direita{transform:translateX(-246px)}
      #campo .poente{transform:translateX(-164px)}
      #campo .sede{transform:translateX(209px)}
      #quadro.demo,#quadro.conta{background:#073e29;color:#fffdf3}
      #quadro.demo header,#quadro.conta header{top:145px;left:74px;font-size:45px}
      #quadro.demo header>span>span,#quadro.conta header>span>span{color:white}
      #quadro.demo header>span>span>span,#quadro.conta header>span>span>span{color:#ffcf2b}
      #quadro.demo #fala,#quadro.conta #fala{top:255px;left:80px;font-size:97px}
      #quadro.demo em,#quadro.conta em{color:#ffcf2b}
      #quadro.demo #nota{left:82px;top:494px;font-size:40px;line-height:1.2;max-width:840px}
      #aparelho{width:820px;height:976px;left:130px;top:615px;overflow:hidden;border-radius:46px;background:#f3f5f3;
        box-shadow:0 30px 68px #00201766}
      #tela{width:100%;position:absolute;top:-98px}
      #alvo{border:7px solid #e4ad00;position:absolute;border-radius:29px}
      #amostra{left:130px;top:1630px;color:#d8e9dc;font-size:36px;letter-spacing:0}
      #quadro.conta #nota{top:1570px;left:85px;font-size:40px;color:#daeadd}
      #valores{top:595px;left:85px;width:864px;font-size:46px;line-height:1.36}
      #valores>div{border-top:2px solid #5f8b74;padding:37px 0 39px}
      #valores strong{display:block;font-size:86px;font-weight:620;letter-spacing:-.05em}
      #valores>div:last-child strong{color:#ffcf2b;font-size:160px;line-height:1.12}
      #quadro.fim #fala{top:411px;font-size:116px}
      #quadro.fim #nota{top:722px;width:850px;line-height:1.21;font-size:49px;text-wrap:balance}
      #qr{display:none}
      #video-cta{display:none}
      #quadro.fim #qr{display:none}
      #quadro.fim #video-cta{display:block;left:80px;top:932px;font-weight:710;font-size:58px;line-height:1.08;color:#ffcf2b}
      #qr img{width:287px;border-radius:24px;image-rendering:pixelated}
      #quadro.banner header{top:66px;left:65px;font-size:46px}
      #quadro.banner #fala{top:152px;left:67px;font-size:55px;line-height:1.01}
      #quadro.banner #campo{height:395px;background:none}
      #quadro.banner #campo svg{width:1034px;bottom:-6px}
      #quadro.banner #campo .sede,#quadro.banner #campo .esquerda,#quadro.banner #campo .direita,
      #quadro.banner #campo .poente{transform:none}
      #quadro.banner #campo .trator{transform:translateX(185px)}
      #quadro.banner #campo .aves{transform:translateX(555px)}
      #quadro.post #campo .aves{transform:translateX(210px)}
      #quadro.post header{top:110px}
      #quadro.post #fala{top:270px;font-size:108px}
      #quadro.post #campo{height:644px;background:none}
      #quadro.post #campo svg{bottom:-3px}
      #quadro.post #nota{top:651px;font-size:45px;max-width:935px}
      #quadro.post #nota::after{content:attr(data-endereco);display:block;margin-top:13px;font-size:39px;font-weight:690;color:#095b34}
      #quadro.post #qr{display:block;right:69px;top:84px}
      #quadro.post #qr img{width:196px;border-radius:12px}
    """)
    p.evaluate("""cenas=>{
      const porId=id=>document.getElementById(id)
      const [q,fala,nota,campo,tela,aparelho,alvo,valores,amostra]=
        ['quadro','fala','nota','campo','tela','aparelho','alvo','valores','amostra'].map(porId)
      const entre=x=>Math.max(0,Math.min(1,x)), ease=x=>1-(1-entre(x))**3
      const entrar=(el,x,d=40)=>{el.style.opacity=entre(x*2);el.style.transform='translateY('+d*(1-ease(x))+'px)'}
      window.quadroEm=async(t,tipo)=>{
        const [inicio,nome,titulo,sub]=cenas.filter(c=>c[0]<=t).at(-1)
        const tempo=t-inicio, demo=!!telas[nome], conta=nome==='conta'
        q.className=tipo||(demo?'demo':nome)
        fala.innerHTML=tipo==='banner'?'Do plantio ao<br><em>custo por saca</em>':titulo
        nota.textContent=tipo==='post'?'Teste uma safra de exemplo.':sub
        campo.hidden=demo||conta
        aparelho.hidden=amostra.hidden=!demo
        valores.hidden=!conta
        entrar(fala,inicio===0?1:tempo/.39+.22)
        entrar(nota,(tempo-.17)/.44)
        campo.style.setProperty('--partida',String(.44-.087*tempo))
        campo.querySelector('.trator').style.translate=(tipo==='banner'?0:-71+tempo*25)+'px 0px'
        campo.querySelectorAll('.pneu').forEach((el,i)=>el.style.rotate=(tempo*(i?68:46))+'deg')
        campo.querySelector('.aves').style.translate=(-tempo*19)+'px '+(-tempo*4)+'px'
        campo.querySelector('.poente').style.translate='0px '+(tipo?0:47*(1-ease(tempo/2)))+'px'
        if(demo) {
          if(tela.src!==telas[nome]){tela.src=telas[nome];await tela.decode()}
          entrar(aparelho,tempo/.43+.08,110)
          const [x,y,w,h,topo,base]=({registrar:[14,336,105,90,45,443],diario:[218,472,117,38,101,519],financeiro:[20,470,319,43,101,523]})[nome]
          const s=820/360, dy=topo*s
          aparelho.style.height=(base-topo)*s+"px"
          tela.style.top=-dy+'px'
          Object.assign(alvo.style,{left:x*s+'px',top:y*s-dy+'px',width:w*s+'px',height:h*s+'px',opacity:entre((tempo-1.72)/.28)})
        }
        Array.from(valores.children).forEach((e,i)=>entrar(e,(tempo-[.18,1,2.03][i])/.44))
        await document.fonts.ready
      }
    }""", CENAS)


def gerar(args):
    SOCIAL.mkdir(exist_ok=True)
    with servidor(args.site) as url, sync_playwright() as pw:
        b = pw.chromium.launch()
        try:
            p = abrir(b, url, viewport={"width": 1024, "height": 500}, reduced_motion="reduce")
            montar(p)
            def quadro(t, tipo=""):
                p.evaluate("([t,tipo])=>quadroEm(t,tipo)", [t, tipo])
            quadro(1.5, "banner")
            p.screenshot(path=PLAY / "destaque.png")
            p.set_viewport_size(dict(width=1080, height=1350))
            quadro(2, "post")
            p.screenshot(path=SOCIAL / "custo-por-saca.png")
            p.set_viewport_size(dict(width=1080, height=1920))
            if args.prova:
                for segundo in [2,6,10,14.5,19,23]:
                    quadro(segundo)
                    p.screenshot(path=args.prova / f"prova-{segundo}.png")
                return
            with TemporaryDirectory(dir=args.video.parent) as pasta:
                saida = Path(pasta) / "video.mp4"
                cmd = ["ffmpeg", "-v", "error", "-f", "image2pipe", "-framerate", str(FPS), "-vcodec", "mjpeg", "-i", "-",
                       "-an", "-c:v", "libx264", "-threads", "2", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
                       "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-colorspace", "bt709", "-color_primaries", "bt709",
                       "-color_trc", "bt709", "-movflags", "+faststart", str(saida)]
                with subprocess.Popen(cmd, stdin=subprocess.PIPE) as ff:
                    for i in range(FPS * DURACAO):
                        quadro(i / FPS)
                        ff.stdin.write(p.screenshot(type="jpeg",quality=96))
                    ff.stdin.close()
                    if ff.wait():
                        raise RuntimeError("FFmpeg falhou")
                if args.video.exists():
                    raise FileExistsError(args.video)
                os.replace(saida, args.video)
                print(args.video)
        finally:
            b.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--site", type=Path, default=RAIZ / "dist-local")
    parser.add_argument("--prova", type=Path)
    parser.add_argument("--video", type=Path, default=Path.home() / "Videos/MilhoGestor-Custo-por-saca.mp4")
    gerar(parser.parse_args())
