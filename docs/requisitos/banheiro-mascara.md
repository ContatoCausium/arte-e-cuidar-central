# Requisito: máscara nas partes íntimas em câmeras de banheiro

**Origem:** Filipi, 21/12/2026. **Estado:** registrado; banheiros continuam desligados.

## Regra

Se uma câmera de banheiro um dia for aprovada, toda pessoa na imagem aparece com uma máscara opaca sobre as partes íntimas, **em cima (peito) e embaixo (quadril e genitais)**, por se tratar de dado íntimo.

## Como a regra precisa funcionar

1. **A máscara é aplicada no edge, antes de qualquer quadro sair da unidade.** Imagem sem máscara não é enviada, gravada, exibida nem guardada em lugar nenhum (Central, clipes, miniaturas, auditoria, dados de treino do modelo).
2. **Se a máscara falhar, nada é mostrado.** Se a pose não for detectada com segurança, o quadro inteiro fica coberto; a Central vê "Imagem protegida" e o evento chega só com os sinais (tempo, movimento).
3. **Vale para todas as pessoas no quadro**, residentes e equipe, sem exceção por perfil de acesso. Nenhum perfil pode tirar a máscara.
4. **Máscara opaca.** Sem desfoque ou pixelização que possa ser revertida.
5. **Teste obrigatório antes de liberar:** usar só atores ou manequins, nunca residentes. Medir em que porcentagem dos quadros a máscara cobre as regiões, inclusive com a pessoa sentada, deitada, de costas, parcialmente fora do quadro e no escuro (infravermelho). A meta de cobertura precisa ser definida e aprovada; ainda não existe.
6. **Registro:** a configuração da máscara e qualquer mudança nela entram na Auditoria, com o motivo.

## Relação com o handoff (PRD)

O PRD já trata o banheiro como bloqueado por padrão (§ feature flags "banheiro OFF", § privacidade, critério V12). A preferência continua sendo **não ter câmera dentro do banheiro** e usar alternativas menos invasivas (sensor de porta ou presença, zona externa). Esta máscara é uma condição **a mais**, não um substituto da aprovação específica: banheiro só liga com aprovação jurídica e assistencial explícita **e** máscara testada.

## No app hoje

- Banheiros aparecem como "Sem câmera · privacidade" em todas as telas, sem imagem.
- O texto do bloqueio já avisa que uma liberação futura exige a máscara.
