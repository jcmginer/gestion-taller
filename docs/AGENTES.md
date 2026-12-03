# Equipo de agentes

Este proyecto se desarrolla con un equipo de tres agentes de Claude Code.

```
            Issue de GitHub
                  │
                  ▼
        ┌───────────────────┐
        │   Orquestador     │  CLAUDE.md
        │ planifica y cierra│
        └─────────┬─────────┘
                  │ encargo
                  ▼
        ┌───────────────────┐
   ┌──▶ │     Develop       │  .claude/agents/develop.md
   │    │     programa      │
   │    └─────────┬─────────┘
   │              │ trabajo terminado
   │              ▼
   │    ┌───────────────────┐
   │    │     Testing       │  .claude/agents/testing.md
   │    │ revisa contra las │  + docs/DIRECTRICES.md
   │    │   DIRECTRICES     │
   │    └─────────┬─────────┘
   │              │
   └── RECHAZADO ─┤ (lista de fallos con su código D-XX)
                  │
              APROBADO
                  │
                  ▼
          PR a develop → CI → main
```

| Agente      | Fichero                                                     | Hace                                                               | No hace                                 |
| ----------- | ----------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------- |
| Orquestador | [`CLAUDE.md`](../CLAUDE.md)                                 | Divide el trabajo, coordina el bucle, gestiona ramas, commits y PR | Escribir código o aprobar por su cuenta |
| Develop     | [`.claude/agents/develop.md`](../.claude/agents/develop.md) | Programa y escribe las pruebas                                     | Saltarse directrices                    |
| Testing     | [`.claude/agents/testing.md`](../.claude/agents/testing.md) | Ejecuta pruebas, revisa el diff y devuelve fallos concretos        | Corregir el código él mismo             |

- Las normas que Develop debe cumplir están en [`DIRECTRICES.md`](DIRECTRICES.md).
- Cada ronda de revisión queda registrada en [`revisiones/`](revisiones/).
- Si tras 4 rondas no hay aprobación, el Orquestador para y escala al responsable humano.
