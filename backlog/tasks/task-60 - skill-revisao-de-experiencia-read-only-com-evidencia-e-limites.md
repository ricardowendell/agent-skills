---
id: TASK-60
title: 'skill: revisao de experiencia (read-only) com evidencia e limites'
status: To Do
assignee: []
created_date: '2026-11-08T00:48:00Z'
updated_date: '2026-11-30T13:03:00Z'
labels: []
dependencies:
  - TASK-56
  - TASK-61
references:
  - https://github.com/ricardowendell/agent-skills/issues/10
priority: high
type: task
ordinal: 60000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Origem: issue #10 (P2), 2026-11-08. Revisao da experiencia observada, read-only, que nao substitui review-code nem gates deterministicos. Sem browser ou preview, declara cobertura parcial em vez de aprovar. Bloqueada pela TASK-56 e pela TASK-61 (oraculo visual): os achados precisam de evidencia reproduzivel, e o que nao for mensuravel permanece unverifiable.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Fixture com botao sem nome acessivel e sem estado de erro produz achados reproduziveis.
- [ ] #2 Sem navegador, screenshot ou preview, indica cobertura incompleta e nao conclui aprovacao.
- [ ] #3 Operacao read-only: nao altera codigo, assets, policy nem gates.
- [ ] #4 A avaliacao distingue violacao comprovavel de preferencia estetica e registra falso positivo.
- [ ] #5 Nunca aprova merge, muda policy ou publica.
- [ ] #6 Cada finding vincula evidencia concreta; unknown continua explicito.
<!-- AC:END -->

## Comments

<!-- COMMENTS:BEGIN -->
created: 2026-11-08T01:44:00Z

---

Groomed em 2026-11-08 para docs/specs/active/SPEC-0038-experience-review.md, status: draft. Bloqueio: mesmo oraculo visual da SPEC-0036, mais um contrato de preview autorizado que o repo ainda nao tem.

---

created: 2026-11-08T02:12:00Z

---

Repriorizada em 2026-11-08: medium -> low, e a SPEC-0038 foi para paused/P3. Base: mesma demanda medida da TASK-58 (ui-refactor, 1 projeto, lacuna 0), mesmo oraculo ausente (TASK-61) e um contrato de preview que o repo nao tem. Reabre com consumidor + decisao do oraculo.

---

created: 2026-11-30T13:03:19.550Z

---

Regroomed em 2026-11-30 para V0.12.0. O bloqueio do oraculo foi resolvido pela SPEC-0077 (opcao b: sem caminho visual no runner; a release declara revisao humana e nunca uma taxa de aprovacao visual medida), e o preview passa a ser do projeto consumidor: URL autorizada ou preview local; sem ele o resultado e cobertura parcial. SPEC-0038 voltou para ready com: quatro rotulos de certeza, fixtures compartilhadas com a SPEC-0036 (defeito semeado, controle limpo, elemento ambiguo, variantes schema-bound), comparacao A/B/C contra o incumbent e as referencias pinadas (Impeccable, Emil 64eb3de, Vercel, Anthropic) e o braco opcional pstack de driver persistente, registrado como adopted/inconclusive/no-go sem runtime novo. Prioridade alinhada ao issue #10 (P1); esta spec vem antes da SPEC-0036.

---
<!-- COMMENTS:END -->
