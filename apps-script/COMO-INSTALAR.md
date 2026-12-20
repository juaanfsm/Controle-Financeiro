# Como instalar o Meu controle financeiro no Google Sheets

Leva uns 10 minutos e você só faz uma vez. São dois arquivos:

- **Code.gs**: o script que lê e grava os dados nas abas da planilha.
- **Index.html**: a tela do app (a mesma interface da versão anterior).

## 1. Crie a planilha modelo

1. Abra o Google Sheets e crie uma planilha em branco.
2. Dê o nome **Controle financeiro (modelo)**.

Essa planilha vai ficar sempre vazia. Ela serve só de molde, para você e para quem você compartilhar.

## 2. Cole o código

1. Na planilha, vá em **Extensões › Apps Script**.
2. No arquivo `Código.gs` que já aparece, apague tudo e cole o conteúdo de **Code.gs**.
3. Clique no **+** ao lado de "Arquivos", escolha **HTML** e dê o nome **Index**, sem ".html" (o editor completa sozinho).
4. Apague o que vier dentro e cole o conteúdo de **Index.html**.
5. Clique em **Salvar** (ícone de disquete).

## 3. Prepare as abas e autorize

1. No editor, no topo, escolha a função **preparar** e clique em **Executar**.
2. O Google vai pedir autorização. Escolha sua conta e clique em **Avançado › Acessar (não seguro)**, depois em **Permitir**. O aviso aparece porque o script é seu e o Google não fez a revisão dele. Ele só mexe nesta planilha.
3. Volte para a planilha. Agora ela tem as abas Config, Categorias, Contas fixas, Lançamentos e Fechamentos.

## 4. Faça a sua cópia

1. Na planilha modelo, vá em **Arquivo › Fazer uma cópia** e dê o nome **Controle financeiro (Juan)**. A cópia já vem com o script.
2. Daqui em diante, use só essa cópia. O modelo continua vazio.

## 5. Publique o app para usar no celular

Faça isto **na sua cópia**, em Extensões › Apps Script:

1. Clique em **Implantar › Nova implantação**.
2. Em "Selecione o tipo", escolha **App da Web**.
3. Em **Executar como**, escolha **Eu**. Em **Quem pode acessar**, escolha **Somente eu**.
4. Clique em **Implantar**, autorize de novo se ele pedir e copie o **URL do app da Web** (termina em `/exec`).
5. Abra esse link no celular, já logado na sua conta Google, para conferir que funciona.

**Ícone no iPhone (Tela de Início):** não crie o atalho a partir do link `/exec`. A página do Google não manda ícone para o iPhone, e o atalho fica só com uma letra. Crie a partir da página do GitHub Pages, que tem a carteira:

1. No app, abra o menu ☰ e toque em **Atalho no iPhone** (ou abra `https://juaanfsm.github.io/Controle-Financeiro/` no Safari).
2. Na página que abre, toque em **Compartilhar › Adicionar à Tela de Início**. A prévia já mostra a carteira e o nome **Finanças**.
3. Se aparecer a chave **Abrir como App Web** e o atalho pedir login do Google toda vez, crie de novo com a chave desligada.

Quem usar uma cópia precisa da própria página (o arquivo `index.html` do repositório, com o seu link `/exec` na linha `const APP`). No Code.gs, troque `ATALHO` pelo link da sua página, ou deixe `''` para esconder o botão.

**Atalho para lançar rápido:** use o link terminado em `/exec?v=lancar`, ou `https://juaanfsm.github.io/Controle-Financeiro/?v=lancar` no iPhone (com a carteira). Ele já abre direto no lançamento.

No computador, você também pode abrir o app pelo menu **Controle financeiro › Abrir o app aqui**, dentro da própria planilha.

## 6. Compartilhe com amigos e família

**Jeito recomendado: um link só.** Veja `COMO-COMPARTILHAR.md`. Você publica o app uma vez, manda o link, e cada pessoa ganha uma planilha no Drive dela, sem copiar nem implantar nada. Você não tem acesso às planilhas delas.

Jeito antigo, se preferir que cada um tenha o próprio script:

1. Na planilha **modelo**, clique em Compartilhar e deixe **Qualquer pessoa com o link: Leitor**.
2. Copie o link e troque o final `/edit...` por `/copy`. Exemplo: `https://docs.google.com/spreadsheets/d/XXXX/copy`.
3. Quem abrir esse link ganha uma cópia própria, com o app junto. Depois a pessoa faz os passos 3 e 5 na cópia dela.

Nos dois jeitos cada pessoa fica com a própria planilha, e nada se mistura.

## Como os dados ficam na planilha

| Aba | O que guarda |
|---|---|
| Config | Nome, renda, meta de poupança, reserva e teto do cartão |
| Categorias | As categorias e o % da margem livre de cada uma |
| Contas fixas | Contas do mês e se são cobradas no cartão |
| Lançamentos | Uma linha por gasto ou receita. Compras parceladas viram uma linha por parcela |
| Fechamentos | Resultado de cada mês fechado, motivos e decisão de compensação |
| Renda | Histórico do salário base ("a partir de" cada mês) |
| Alterações do salário | Registro de cada mudança no salário base, com motivo |
| Objetivos | Sonhos com valor, prazo e quanto já foi guardado |
| Despesas do ano | IPVA, IPTU, matrícula e outras contas anuais, com o mês em que vencem |
| Dívidas | Saldo, parcela e CET ao mês de cada dívida |
| Patrimônio | Bens, investimentos e dívidas de cada ano |
| Lista de espera | Compras grandes por impulso que estão na espera de 24 h |

Você pode corrigir ou digitar lançamentos direto na aba Lançamentos e recarregar o app. Para trazer muitos de uma vez, use **Lançamentos › Importar vários**: escolha o CSV ou OFX do extrato ou da fatura, ou cole linhas com as colunas Data, Descrição e Valor. Algumas colunas ficam ocultas (ID e Grupo) porque o app usa para se organizar. Não apague essas colunas.

## Quando eu mudar o código

Cole os dois arquivos novos no editor (Code.gs e Index), salve e vá em **Implantar › Gerenciar implantações › editar (lápis) › Versão: Nova versão › Implantar**. O link do app continua o mesmo.

As abas novas (Objetivos, Despesas do ano, Dívidas, Patrimônio, Lista de espera) são criadas sozinhas na primeira vez que o app abre. Se quiser, use o menu **Controle financeiro › Preparar as abas**.
