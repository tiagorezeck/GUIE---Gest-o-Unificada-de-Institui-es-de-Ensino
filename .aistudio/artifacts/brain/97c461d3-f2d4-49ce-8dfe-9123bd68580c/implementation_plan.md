# Plano de Evolução do Sistema Escolar de Cursos (Baseado no GUIE)

Adaptação do repositório **GUIE** para a realidade de **Escola de Cursos Livres, Idiomas e Profissionalizantes**, estruturada em etapas modulares com aprovação individual, preservando a experiência visual clean, intuitiva e sem complexidades desnecessárias.

---

## Revisão do Usuário & Decisões Confirmadas

> [!IMPORTANT]
> **Decisões alinhadas na rodada de esclarecimento:**
> - **Priorização**: Todas as frentes foram aprovadas para execução organizada em **4 etapas sequenciais**, começando pelo Pedagógico Completo e Gestão de Contratos.
> - **Formato de Envio de Exercícios**: Modalidade mista completa — suporte a upload de arquivos (PDF, imagens, Word) ou respostas diretas em texto e links de pastas/docs.
> - **Assinatura do Contrato de Matrícula**: Assinatura na tela via mouse/touch com canvas interativo, registro de data/hora/hash, além de download em PDF e impressão física imediata.
> - **Regra de Execução**: Nenhuma linha de código de produção é alterada nesta rodada; cada etapa será autorizada e validada individualmente.

---

## 1. Visão Geral & Adaptação do Repositório GUIE

### Análise Comparativa: GUIE (Escola Convencional) vs. Escola de Cursos
| Dimensão | GUIE (K-12 Tradicional) | Nossa Adaptação (Cursos Livres / Idiomas) |
| :--- | :--- | :--- |
| **Estrutura Curricular** | Séries anuais (1º ao 9º ano, Ensino Médio), 4 bimestres rígidos. | Módulos e Níveis flexíveis (ex: Módulo A1 Iniciante, B1 Intermediário, Pro Intensivo). |
| **Avaliação Pedagógica** | Boletim formal com média anual e conselho de classe de recuperação. | Avaliações práticas, orais, provas modulares e atividades contínuas com nota e feedback. |
| **Tarefas & Exercícios** | Anotações simples de lição de casa no diário de classe. | Fluxo bidirecional: Professor posta tarefas/exercícios com prazos e arquivos; Aluno submete suas respostas; Professor corrige e atribui nota. |
| **Contratos** | Matrícula burocrática impressa em papel na secretaria. | Assinador digital integrado na tela (touch/mouse), geração de contrato com termos de adesão e arquivamento tanto no Portal do Aluno quanto na Secretaria. |
| **Dashboards** | Telas estáticas misturadas com permissões genéricas. | Sistema em Abas Dinâmicas onde cada perfil vê seu ecossistema dedicado e o Master/Diretor audita todos em tempo real. |

---

## 2. Roteiro de Implantação Dividido em Etapas

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ ETAPA 1: MÓDULO PEDAGÓGICO AVANÇADO (PROFESSOR)                             │
│ • Gestão de Matérias/Módulos & Ementas por Curso                            │
│ • Banco de Provas, Avaliações Teóricas/Orais e Notas                        │
│ • Publicação de Lições/Exercícios com Anexos e Instruções                   │
│ • Central de Correção de Tarefas com Notas e Feedback Individual            │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ ETAPA 2: GESTÃO DE CONTRATOS COM ASSINATURA DIGITAL & IMPRESSÃO             │
│ • Canvas de Assinatura Digital (Touch / Mouse) no fluxo de Matrícula        │
│ • Geração de Contrato Formatado com Termos, Parcelas e Hash de Autenticidade │
│ • Módulo Central de Gestão de Contratos (Status, Busca, Download e Imprimir)│
│ • Espelhamento instantâneo no Portal do Aluno e Secretaria Geral            │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ ETAPA 3: PORTAL DO ALUNO & PORTAL DA FAMÍLIA 2.0                            │
│ • Área de Lições do Aluno: Download de materiais e Submissão de Exercícios  │
│ • Acompanhamento de Devolutivas (Notas, Correções e Elogios do Professor)   │
│ • Acesso direto aos Contratos Assinados e Boletos/Financeiro                │
│ • Painel do Responsável: Frequência, Ocorrências e Desempenho em Tempo Real │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ ETAPA 4: DASHBOARDS EM ABAS (VISÃO ISOLADA & VISÃO MASTER 360°)             │
│ • Abas dedicadas: Aluno, Família, Professor, Secretaria, Comercial, MKT     │
│ • Seletor Multi-Abas para o Administrador Geral auditar tudo em 1 clique    │
│ • KPIs cruzados (Captação Comercial ↔ Evasão Pedagógica ↔ Adimplência)      │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

### Detalhamento da Etapa 1: Módulo Pedagógico Avançado (Professor)
- **Gestão de Matérias/Disciplinas**:
  - Cadastro de matérias vinculadas a cursos e turmas (ex.: *Grammar & Vocabulary*, *Conversation Lab*, *Listening & Pronunciation*, *Projeto Prático Final*).
  - Carga horária, ementa e professor responsável.
- **Avaliações & Provas**:
  - Criação de avaliações (Provas Teóricas, Apresentações Orais, Projetos Práticos).
  - Tabela de notas com pesos e cálculo automático da média modular (`font-mono tabular-nums`).
- **Publicação de Exercícios e Tarefas**:
  - O professor cria uma atividade com título, descrição detalhada, data de entrega, pontuação máxima e material de apoio (PDF, link do Drive, áudio de pronúncia).
- **Caixa de Entrada de Correções**:
  - Painel onde o professor visualiza quem já entregou, quem está pendente e quem entregou com atraso.
  - Interface de correção rápida: visualização da resposta do aluno, campo de nota (0 a 10) e feedback pedagógico construtivo.

---

### Detalhamento da Etapa 2: Gestão de Contratos & Assinatura Digital
- **Assinador na Matrícula**:
  - Ao converter um lead ou matricular um aluno pela Secretaria/Comercial, abre-se a etapa de Formalização do Contrato.
  - Tela com o texto completo do contrato de prestação de serviços educacionais, dados do curso, valor das mensalidades e dia de vencimento.
  - Componente de Canvas HTML5 para assinatura manual (assinatura via dedo no celular/tablet ou mouse no computador), com botão de limpar e confirmar.
- **Impressão Física e Autenticação**:
  - Opção imediata de "Assinar no Balcão (Imprimir)" gerando layout otimizado para impressão A4 com vias do aluno e da escola.
  - Contrato digitalizado gera automaticamente número de protocolo, carimbo de data/hora e hash de segurança.
- **Central de Contratos (Secretaria & Direção)**:
  - Tabela com filtros por status (`Assinado`, `Pendente`, `Cancelado`), curso e período.
  - Ações rápidas: Visualizar contrato assinado, reimprimir e baixar comprovante de adesão.

---

### Detalhamento da Etapa 3: Portal do Aluno & Família 2.0
- **Área do Aluno (Minhas Aulas & Exercícios)**:
  - Lista de lições ativas com sinalização de prazo (`No prazo`, `Entregue`, `Avaliado`).
  - Modal de submissão do aluno: envio por arquivo (upload simulado em base64/link de arquivo) ou campo de texto para redações e links externos.
  - Visualização da nota recebida e dos comentários feitos pelo professor.
- **Boletim Modular & Frequência**:
  - Visão clean das notas por matéria/módulo, média final e taxa de presença percentual.
- **Meus Documentos & Contratos**:
  - Acesso direto ao contrato assinado no ato da matrícula, sem necessidade de ir à secretaria.
- **Portal da Família**:
  - Visão transparente dos boletos pagos e a vencer, ocorrências pedagógicas (elogios, orientações de estudo) e evolução do aluno no curso.

---

### Detalhamento da Etapa 4: Dashboards Separados em Abas (Visão Setorial & Master 360°)
- **Abas Isoladas por Perfil**:
  - **Aba Aluno**: Acesso focado em aulas de hoje, tarefas pendentes, notas e faturas.
  - **Aba Família**: Resumo de frequência, comunicados e controle financeiro de mensalidades.
  - **Aba Professor**: Diário do dia, chamadas pendentes, tarefas para corrigir e turmas ativas.
  - **Aba Secretaria**: Matrículas do mês, solicitações de documentos digitais e turmas abertas.
  - **Aba Comercial & CRM**: Funil de vendas, conversão de leads e agendamento de visitas.
  - **Aba Marketing**: Custo por lead, performance de campanhas e canais de captação.
- **Visão Master (Direção Executiva)**:
  - O usuário com perfil Diretor/Master pode alternar livremente entre as abas ou selecionar a aba "Visão Geral 360°", com indicadores executivos consolidados de receita, retenção, taxa de ocupação de turmas e performance de equipe.

---

## 3. Arquitetura Técnica & Modelo de Dados

### Diagrama de Relacionamentos e Fluxo

```
┌──────────────────┐         ┌──────────────────┐         ┌─────────────────────────┐
│     Courses      │1       *│     Subjects     │1       *│   CourseAssignments     │
│ (Níveis/Cursos)  ├─────────┤ (Disciplinas/    ├─────────┤ (Tarefas do Professor)  │
└────────┬─────────┘         │  Módulos)        │         └───────────┬─────────────┘
         │1                  └──────────────────┘                     │1
         │                                                            │
         │*                                                           │*
┌────────┴─────────┐         ┌──────────────────┐         ┌───────────┴─────────────┐
│     Classes      │1       *│     Students     │1       *│   StudentSubmissions    │
│  (Turmas Ativas) ├─────────┤ (Alunos Cursando)├─────────┤ (Entregas dos Alunos)   │
└────────┬─────────┘         └────────┬─────────┘         └─────────────────────────┘
         │1                           │1
         │*                           │*
┌────────┴─────────┐         ┌────────┴─────────┐
│   GradeRecords   │         │    Contracts     │
│ (Notas Provas &  │         │ (Assinados via   │
│  Médias Modulares│         │  Canvas / Print) │
└──────────────────┘         └──────────────────┘
```

### Novos Modelos no `src/types/index.ts`
1. **`CourseSubject`**: `id`, `courseId`, `name`, `workloadHours`, `description`, `order`.
2. **`CourseAssignment`**: `id`, `classId`, `subjectId`, `teacherId`, `title`, `description`, `dueDate`, `maxScore`, `attachmentUrl`, `allowUpload`, `createdAt`.
3. **`StudentSubmission`**: `id`, `assignmentId`, `studentId`, `studentName`, `submittedAt`, `submissionType: 'file' | 'text' | 'mixed'`, `content`, `fileName`, `fileUrl`, `status: 'Pendente' | 'Corrigido'`, `score`, `teacherFeedback`, `evaluatedAt`.
4. **`ContractDocument`**: `id`, `contractNumber`, `studentId`, `studentName`, `cpf`, `courseName`, `totalAmount`, `installments`, `signatureDataUrl`, `signedAt`, `status: 'Assinado' | 'Pendente' | 'Cancelado'`, `hashValidation`.

---

## 4. Estratégia de Validação & Aprovação

1. **Aprovação Prévia**: O usuário avalia este plano arquitetural e autoriza o início da **Etapa 1** (Pedagógico Avançado).
2. **Execução Incremental**: Cada etapa é desenvolvida, validada via compilação TypeScript (`compile_applet`) e verificada com zero regressão antes de seguir para a próxima.
3. **Padrão Visual Estrito**: Sem elementos decorativos desnecessários, mantendo tipografia legível (`Plus Jakarta Sans`), alinhamento numérico tabular (`tabular-nums`), espaçamentos generosos e controles intuitivos com botões de ação direta.
