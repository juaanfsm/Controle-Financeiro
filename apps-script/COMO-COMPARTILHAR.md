# Compartilhar o app com um link só

Você publica o app **uma vez**, num projeto separado, e manda o link. Cada pessoa abre o link com a conta Google dela e permite o acesso uma vez. O app cria uma planilha **Controle financeiro** no Google Drive dela.

- Os dados de cada pessoa ficam só na planilha dela. Nada vai para a sua planilha.
- Você não tem acesso às planilhas dos outros, e eles não têm acesso à sua.
- Ninguém precisa copiar planilha, abrir o Apps Script ou fazer implantação.
- A sua planilha e o seu link de hoje continuam iguais.

## Passo a passo (só você, uma vez, no computador)

1. Abra **script.google.com** e clique em **Novo projeto**.
2. Clique em "Projeto sem título" e dê o nome **Controle financeiro**. É esse nome que as pessoas veem na tela de permissão.
3. No arquivo **Código.gs**, apague tudo e cole o conteúdo do `Code.gs`.
4. Clique no **+** ao lado de "Arquivos" › **HTML**, dê o nome **Index** e cole o conteúdo do `Index.html`.
5. Clique na engrenagem (**Configurações do projeto**) e marque **Mostrar arquivo de manifesto "appsscript.json" no editor**. Volte ao editor (ícone `< >`), abra o `appsscript.json`, apague tudo e cole o conteúdo do `appsscript.json`. Assim o app pede só a permissão de planilhas.
6. Salve (ícone de disquete).
7. Clique em **Implantar › Nova implantação**. Em "Selecione o tipo", escolha **App da Web**.
   - **Executar como:** Usuário que acessa o app da Web
   - **Quem pode acessar:** Qualquer pessoa com Conta do Google
8. Clique em **Implantar**, autorize com a sua conta e copie o **URL do app da Web** (termina em `/exec`). É esse link que você manda para o seu pai e os amigos.

Para testar, abra o link numa janela anônima com outra conta Google. Se você abrir com a sua conta, o app cria uma planilha nova e vazia para você no seu Drive, separada da sua planilha de hoje. Depois você pode apagar essa planilha de teste.

## O que a pessoa vê no primeiro acesso

1. Se não estiver logada, o Google pede para entrar na conta.
2. Aparece um aviso de que o app precisa de autorização. Ela toca em **Revisar permissões** (ou no botão parecido) e escolhe a conta.
3. Aparece **"O Google não verificou este app"**. Ela toca em **Avançado** e depois em **Acessar Controle financeiro (não seguro)**.
4. O Google mostra a permissão para **ver, editar, criar e excluir as suas planilhas**. Se houver caixa de seleção, ela marca e toca em **Permitir** (ou **Continuar**).
5. O app abre, cria a planilha (leva alguns segundos) e pede o nome. Pronto. Nos próximos acessos ele abre direto.

### Por que aparece "não verificado"

O Google mostra esse aviso para qualquer script que não passou pela revisão dele. A revisão serve para apps publicados para o público. Para uso com família e amigos, o aviso é normal. Um app não verificado pode ser autorizado por até **100 pessoas**.

### Por que a permissão fala em "todas as suas planilhas"

É a única permissão que o Google oferece para um script mexer em planilhas. O app só abre a planilha que ele mesmo criou, porque guarda o endereço dela para cada pessoa. A pessoa está confiando no código que você publicou. Por isso, não dê acesso de edição do projeto do script a mais ninguém.

## Bom saber

- **Conta da faculdade ou da empresa:** o administrador pode bloquear apps não verificados. Nesse caso, use uma conta Gmail pessoal.
- **Cada conta Google tem a sua planilha.** Se a pessoa entrar com outra conta, o app cria outra planilha.
- **A planilha aparece no Drive da pessoa** com o nome "Controle financeiro". No app, o menu ☰ › **Abrir planilha** abre direto. Se ela apagar a planilha sem querer, dá para restaurar pela Lixeira do Drive.
- **Lançamento rápido:** o link com `?v=lancar` no final abre direto no lançamento.
- **Cotas do Google:** cada pessoa usa a própria cota, não a sua.
- **O botão "Atalho no iPhone"** não aparece no link compartilhado, porque a página de atalho abre o seu app pessoal.

## Quando eu mudar o código

Cole os arquivos novos no projeto compartilhado, salve e vá em **Implantar › Gerenciar implantações › editar (lápis) › Versão: Nova versão › Implantar**. Todo mundo recebe a versão nova no mesmo link, e os dados de cada um continuam onde estão. Se uma versão nova pedir outra permissão, as pessoas autorizam de novo.
