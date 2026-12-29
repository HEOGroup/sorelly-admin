// Gravação da chave Pix pela ficha do cadastro. Saiu da tela Pessoas e empresas (28/12/2026) para a ficha embutida do Cadastro de prestadores usar a mesma função.
// ── EDIÇÃO DA CHAVE (11/12/2026): cada alvo diz qual cadastro é o dono da chave; a gravação usa a operação que esse cadastro já tem. Os consumidores (Direcionar, Chaves Pix, Produção, Família) leem o mesmo dado.
export function acoesDaChave(alvo, tipo, valor, eu){
  var pt = {chave:valor, chaveTipo:tipo, chaveEm:Date.now(), chavePor:eu};
  if(alvo.op==="func_set") return [{type:"CP", op:"func_set", nome:alvo.nome, colabId:alvo.colabId || undefined, por:eu, patch:pt}];
  if(alvo.op==="chave_set") return [{type:"CP", op:"chave_set", id:alvo.id, por:eu, base:alvo.base || {}, patch:pt}];
  if(alvo.op==="prest_set") return [{type:"FF", op:"prest_set", id:alvo.id, por:eu, patch:{chavePix:valor, chavePixTipo:tipo}}];
  if(alvo.op==="cb_set") return [{type:"FF", op:"cb_set", id:alvo.id, por:eu, patch:{chavePix:valor, chavePixTipo:tipo}}];
  if(alvo.op==="forn_set") return [{type:"PF", op:"forn_set", id:alvo.id, por:eu, patch:{chavePix:valor}}];
  if(alvo.op==="externo"){   // produtora externa (sem ficha no RH): a chave fica numa ficha de Chaves Pix › Prestadores de serviço, apontada pelo destino e pela Produção
    var ref = alvo.chaveRef || "prest|"+alvo.nome;
    return [{type:"CP", op:"chave_set", id:ref, por:eu, base:{grupo:"prest", nome:alvo.nome, banco:"", servico:"Produção de peças (externa)"}, patch:pt}]
      .concat(alvo.destinoId ? [{type:"CP", op:"destino_set", id:alvo.destinoId, por:eu, patch:{chaveRef:ref}}] : [], [{type:"PR", op:"casa_pessoa_set", id:alvo.casaId, por:eu, chaveRef:ref}]);
  }
  return [];
}
