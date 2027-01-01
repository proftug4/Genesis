# Genesis

**Create a world. Let history happen.**

Simulador de civilizações em português europeu e inglês. A aplicação é estática e funciona integralmente no navegador. [Abrir Genesis no GitHub Pages](https://proftug4.github.io/Genesis/). A [versão anterior no RawGitHack](https://rawcdn.githack.com/proftug4/Genesis/42f85f7bde7bd894a09dd3cba7fb8da5377a2f9f/public/) não inclui estas correcções e usa um domínio partilhado; selecciona **Open the page** no aviso inicial, usa nomes fictícios e exporta os mundos antes de mudar de endereço.

## Primeira visita

A demonstração começa em Eldoria no ano 232. O motor calcula os 232 anos a partir da semente antes de mostrar o mapa. Para acompanhar a experiência desde o início, abre o menu do nome do mundo e escolhe **Repetir experiência**. Para criar outro mapa, escolhe **Novo mundo**. A semente, o nível do mar, o clima, o número de civilizações e a população inicial determinam a experiência.

- Arrasta o mapa e usa dois dedos, a roda do rato ou os botões para ampliar. Seleciona um escudo, um ponto de povoação ou um território. O painel **Civilizações** também dá acesso a todas as povoações.
- **Camadas** mostra as fronteiras, o relevo, a densidade populacional ou a distribuição de fertilidade e recursos. A densidade é uma estimativa espacial baseada nas povoações próximas.
- No modo **Criador**, escolhe uma ação e toca em terra. Podes fundar aldeias independentes, trazer recursos ou chuva, causar uma seca, um sismo ou uma epidemia. Chuva e recursos duram 35 anos e a seca dura 9. Volta a **Observador** para inspecionar o mapa.
- A barra de espaço alterna pausa e reprodução quando o mapa tem o foco. A 1× decorre aproximadamente um ano a cada dois segundos. A 50× o motor avança em grupos de cinco anos. Abrir uma janela de informação ou mudar de separador suspende o relógio.
- **Definições → English** muda o idioma, incluindo a cronologia. Em ecrãs pequenos, as definições estão no menu superior direito.

## Persistência e privacidade

O navegador guarda a sessão a cada cinco anos, após uma intervenção e ao sair. Ao regressar, a sessão abre em pausa. O botão de gravação mantém até oito gravações manuais por origem, substituindo a mais antiga quando o limite é atingido. A mesma semente no mesmo ano usa a mesma posição. Para conservar experiências alternativas usa **Exportar** no menu do mundo. **Importar** aceita ficheiros JSON da versão 1 com até 2 MB, após validação da estrutura, referências, calendário, áreas e agregados. Um ficheiro incompatível é rejeitado sem substituir o mundo aberto. Se a sessão automática for incompatível, o mundo de demonstração abre sem gravar por cima dos bytes originais; o menu permite exportar a sessão original antes de escolher explicitamente outro mundo. Um índice de gravações manuais corrompido não é sobrescrito; nesse caso a gravação manual fica suspensa, mas a exportação continua disponível. A limpeza dos dados do navegador elimina as gravações locais. Não há sincronização entre dispositivos.

O service worker conserva os ficheiros locais após a primeira visita completa em HTTPS ou localhost. A disponibilidade offline depende de o navegador manter a cache. Não há telemetria, pedidos a outros domínios, inferência de IA ou contas. Tipografia Inter e Cinzel e ícones Lucide incluídos com as [licenças](public/licenses.txt).

## Modelo

O simulador representa povoações e governos como agentes agregados. Cada ano segue uma ordem fixa.

1. A fertilidade, a chuva regional, as reservas, o acesso a matérias-primas e a tecnologia determinam a produção. Os excedentes degradam-se. A densidade e o contacto comercial aumentam a exposição a epidemias.
2. As povoações trocam alimentos por bens. A distância, a escassez, a afinidade cultural e religiosa e o temperamento dos governos alteram a diplomacia. As alianças influenciam a força militar. As guerras afetam a população, os celeiros e o domínio territorial. Cada par político é processado uma vez por ano; uma trégua não interrompe outros pares. Após conquista, os pares ainda não processados são recalculados segundo o domínio actual, sem repetir comércio doméstico.
3. O consumo, a fome e a doença afetam a natalidade, a mortalidade e as migrações. O crescimento permite novas fundações e o isolamento político pode levar à secessão. Uma povoação com menos de 100 habitantes é abandonada.
4. O motor recalcula as capitais e as áreas de influência. Uma célula de terra só pode pertencer a uma civilização. As séries globais medem habitantes, unidades anuais de alimentos e células controladas. O motor regista os acontecimentos com argumentos independentes do idioma.

O balanço demográfico do último avanço distingue nascimentos, óbitos da fase demográfica, migração líquida, perdas directas por guerra, cheias e sismos, habitantes removidos no abandono (sem os classificar automaticamente como óbitos) e entradas externas. Cada linha contém população inicial e final, incluindo povoações fundadas ou removidas; uma fundação interna debita/credita migração de 1 150 habitantes. A fundação inicial e as intervenções directas do Criador são registadas separadamente, cumulativas até ao próximo avanço. Os gráficos mostram o balanço global; a ficha da povoação mostra o seu balanço. Não há reconstrução causal do passado: gravações anteriores continuam na versão 1, com o campo opcional `demography` ausente até nova intervenção/avanço. Um motor anterior pode abrir a gravação, mas a sua edição pode deixar o balanço desactualizado: se o ano mudar, o balanço antigo não é mostrado como actual (só se pode verificar a sua coerência interna e as referências invariáveis, não os stocks históricos ausentes); se a mesma data apresentar contradição, o ficheiro é rejeitado sem apagar os dados. Apenas a mesma versão do motor reproduz a mesma trajectória.

Os parâmetros procuram gerar histórias variadas. Não representam previsões históricas ou económicas. A distância é geométrica e o comércio pode atravessar água. Há até 12 civilizações simultâneas, 120 povoações, 10 avanços tecnológicos e 100 efeitos locais. Para limitar o uso de memória, a cronologia conserva até 1 500 acontecimentos recentes e os gráficos reduzem progressivamente a frequência das amostras antigas. A repetibilidade pressupõe a mesma versão do motor e as mesmas intervenções nos mesmos anos.

## Estrutura e testes

- `public/geography.js` gera relevo, biomas e drenagem por inundação prioritária numa grelha de 256 × 144 células.
- `public/terrain.js` desenha o relevo de maior resolução. `public/map.js` projeta as camadas, escudos e fronteiras e gere os gestos.
- `public/worker.js` executa `simulation.js` e a pintura inicial com OffscreenCanvas quando disponível.
- `public/app.js`, `text.js` e `storage.js` gerem a interface, os idiomas e a validação das gravações.

Com Node.js 22 ou superior e Python 3, executa `npm test` e `npm start`. Abre http://localhost:3000/. Não é necessário compilar a aplicação. Para testar a interface com Chrome ou Chromium instalado, instala Playwright num ambiente Python e executa noutro terminal:

```sh
python3 -m pip install playwright==1.56.0
python3 tests/browser.py
```

Os testes verificam balanços globais e por povoação, trégua com guerras independentes, estado anterior válido e rejeição de gravações incoerentes, sementes, invariantes, gravação e evolução após restauro, intervenções, abandono e simulações de 10 000, 3 000 e 3 000 anos. Os testes do navegador comparam os ficheiros servidos byte a byte, verificam sete dimensões, controlos tácteis, funcionamento offline, consola e origens de rede.

## Publicação

Em **Settings → Pages → Build and deployment → Source**, seleciona **GitHub Actions**. O workflow **Genesis Pages** corre em cada envio para `main` ou manualmente em **Actions → Genesis Pages → Run workflow**. Só publica `public/` depois dos testes e volta a executar os testes do navegador contra o endereço público. Se o Pages ainda não estiver ativo, a tarefa de publicação fica suspensa até que um administrador selecione a origem e volte a executar o workflow. Para verificar novamente o site publicado:

```sh
python3 tests/browser.py https://proftug4.github.io/Genesis/
```

Ao alterar ficheiros públicos, atualiza a versão da cache e a lista de recursos em `public/sw.js`.

## Edição portátil

O workflow **Genesis Portable** cria uma edição autónoma para cada etiqueta de versão. O código fonte mantém-se nos módulos de `public/`. Para gerar localmente o ficheiro `Genesis.html` na raiz do projeto, executa `npm install --no-save --package-lock=false esbuild@0.25.12`, `node scripts/portable.cjs` e `python3 tests/browser.py --portable`. O teste abre o ficheiro local com a rede desligada e requer um navegador que permita URLs `file://`.
