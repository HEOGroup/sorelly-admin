// Sorelly Admin · montagem — lib/aviso-versao.js
// VERSÃO NOVA NO AR (10/11/2026, Marcus: "é pra sair em tempo real"): a tela aberta desde antes de uma publicação roda o código antigo.
// 30/11/2026 (Leonardo, docs/PERFORMANCE.md): sem relógio. Toda resposta da API traz o cabeçalho x-sorelly-versao (next.config.mjs) e lib/api.js confere aqui.
// Versão diferente da desta tela: aparece o aviso "Nova atualização". NEXT_PUBLIC_BUILD é gravado no build (vazio no computador de teste: sem aviso).
var MINHA = String(process.env.NEXT_PUBLIC_BUILD || "");

function mostraAvisoVersao(){
  if(typeof document==="undefined" || document.getElementById("aviso-versao")) return;
  // 16/11/2026: o aviso fica no TOPO, impossível de perder. 25/11/2026 (Marcus): um botão só, de ponta a ponta: "Nova atualização" e, menor, "Nada será perdido..."
  var b = document.createElement("button"); b.id = "aviso-versao"; b.type = "button"; b.setAttribute("role", "alert");
  var t1 = document.createElement("span"); t1.textContent = "Nova atualização"; t1.style.cssText = "display:block;font:800 16px/1.3 Inter,system-ui,sans-serif";
  var t2 = document.createElement("span"); t2.textContent = "Toque para salvar e atualizar."; t2.style.cssText = "display:block;margin-top:2px;font:500 13px/1.3 Inter,system-ui,sans-serif";
  b.appendChild(t1); b.appendChild(t2);
  b.style.cssText = "position:fixed;left:0;right:0;top:0;z-index:2147483000;padding:12px 16px;border:0;border-bottom:2px solid #1F1B12;border-radius:0;background:#D6B25C;color:#1F1B12;text-align:center;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.3)";
  // atualiza de verdade: limpa o cache guardado pelo navegador e abre de novo com um carimbo novo no endereço
  // 08/12/2026 (Thalita): antes de recarregar, envia ao servidor o que ainda está só neste aparelho (sync-modulos.js, antesDeAtualizar). Sem confirmação do servidor, pergunta antes.
  var recarregar = function(){ var fim = function(){ try{ var u = new URL(location.href); u.searchParams.set("v", String(Date.now())); location.replace(u.toString()); }catch(x){ location.reload(); } }; try{ var ps = []; if(window.caches && caches.keys) ps.push(caches.keys().then(function(ks){ return Promise.all(ks.map(function(k){ return caches.delete(k); })); })); if(navigator.serviceWorker && navigator.serviceWorker.getRegistrations) ps.push(navigator.serviceWorker.getRegistrations().then(function(rs){ return Promise.all(rs.map(function(r){ return r.unregister(); })); })); Promise.all(ps).then(fim, fim); }catch(x){ fim(); } };
  b.onclick = function(){ var antes = window.__sorellyAntesDeAtualizar; if(typeof antes!=="function"){ recarregar(); return; }
    if(b.disabled) return; b.disabled = true; t1.textContent = "Salvando antes de atualizar…"; t2.textContent = "Não feche o app.";
    var volta = function(){ b.disabled = false; t1.textContent = "Nova atualização"; t2.textContent = "Toque para salvar e atualizar."; };
    antes(8000).then(function(res){ if(res && res.ok){ recarregar(); return; }
      if(window.confirm("Alguns dados ainda não chegaram ao servidor (internet fraca).\n\nOK: atualizar mesmo assim (o que não foi enviado pode se perder).\nCancelar: esperar o sinal e tocar de novo.")) recarregar(); else volta(); },
      function(){ volta(); }); };
  document.body.appendChild(b);
}

// versaoDoServidor = valor do cabeçalho x-sorelly-versao de uma resposta da API
function conferirVersao(versaoDoServidor){
  if(!MINHA || !versaoDoServidor || versaoDoServidor===MINHA) return;
  mostraAvisoVersao();
}

export { conferirVersao, mostraAvisoVersao };
