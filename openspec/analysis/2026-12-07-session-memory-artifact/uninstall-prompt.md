# Handoff — full removal of Gentle AI, Engram and ponytail

Paste the block below as the first message of a new session. Do not reuse the
thread that produced this file: it ran on `gentle-orchestrator` and its runs
must not be live while `opencode.json` is rewritten.

## Prompt for the new session

```
Desmontaje completo de Gentle AI, Engram y ponytail.

CONTEXTO
Esta sesión existe para terminar una desinstalación ya empezada. El trabajo
anterior está commiteado en la rama analysis/session-memory-artifact
(commits 8e33a4802 y 35470cbab). Backup completo en
D:\tmp\opencode\gentle-engram-backup-2026-12-07 (80 MB, incluye engram.db) y
una copia previa de cada config como *.pre-uninstall-<timestamp>.

HECHO
- Engram ya está quitado de: ~/.claude.json, ~/.codex/config.toml,
  ~/.gemini/antigravity-cli/mcp_config.json, ~/.gemini/antigravity/mcp_config.json
- Verificado: 0 ocurrencias de "engram" y JSON válido en los tres JSON.
- OpenCode ya recargó y el MCP de Engram ya no está disponible en ese cliente.

PENDIENTE, en este orden.

1. opencode.json — C:\Users\lucas\.config\opencode\opencode.json
   Edítalo con un script Node (JSON.parse/JSON.stringify), NUNCA con
   PowerShell: ese archivo tiene claves de permisos duplicadas que difieren
   solo en mayúsculas y PowerShell 5.1 no lo puede parsear. Además, PowerShell
   escribe BOM y rompe el JSON. Una edición por número de línea ya falló una
   vez por esto: usa el parser real.
   Quita:
   - mcp.engram
   - los agentes gentle-ai-explore, gentle-ai-verify, gentle-ai-worker,
     review-risk, review-reliability, review-resilience, review-refuter,
     review-validator
   - el plugin file:///C:/Users/lucas/.agents/vendor/ponytail/.opencode
   - la clave default_agent (o cámbiala a un agente nativo existente)
   Conserva: context7, gitguardian, nn-mcp, wavespeed, provider, permission.
   Valida con JSON.parse al terminar.

2. Procesos y carpetas (los procesos engram.exe están vivos)
   - Matar todos los procesos engram.exe
   - Borrar: %LOCALAPPDATA%\engram, ~/.engram, ~/.gentle-ai
   - Borrar: ~/.agents/vendor/ponytail (verificado huérfano: no aparece en
     ~/.agents/bootstrap-state.json, y ~/.agents/vendor solo lo contiene)
   - Borrar carpeta gentle-ai dentro de ~/.claude, ~/.codex, ~/.gemini si existe
   - Borrar ~/.codex/engram-instructions.md y ~/.codex/engram-compact-prompt.md
     (ya no están referenciados en config.toml)

   NO TOQUES NUNCA: ~/.agents/skills (157 MB) ni ~/.agents/mcp/nn-mcp.bundle.js.
   Son la instalación de cognNNitive, no de Gentle AI.

3. Repo cogNNitive
   - Quitar de AGENTS.md los marcadores <!-- gentle-ai:* -->, el párrafo de
     .atl/skill-registry.md y la convención "Agent Teams Lite / gentle-ai"
   - Quitar de .gitignore: .atl/ y **/.skill-registry.cache.json
   - Revisar scripts/check-openspec-deltas.mjs: su mensaje de error manda a
     odd/tasks/<feature>.md (flujo ODD de Gentle AI); debe apuntar a GitHub Issues
   - Revisar .claude/hooks/block-dangerous-git.test.mjs:61 (usa
     .atl/skill-registry.md como ejemplo)
   - Trabaja en worktree, nunca en el checkout primario.

4. Informe final
   Di qué borraste, qué queda, y cualquier referencia residual a Gentle AI o
   Engram que hayas encontrado. No busques ni instales agentsview todavía:
   eso es la tarea siguiente y empieza con un smoke test en Windows.
```

## Two rules for whoever runs it

- **Do not install `agentsview` in the same session.** Removal and installation
  must be separate, or a failure tomorrow cannot be attributed to either.
- **If something breaks, restore from the backup** at
  `D:\tmp\opencode\gentle-engram-backup-2026-12-07\`. Restoring is copying over.

## What the earlier session already proved

- `~/.claude.json` was corrupted once by a line-based deletion that dropped a
  closing brace, and the write added a BOM that hid it from the parser. The
  backup restored it and a `JSON.parse` round trip did the edit correctly.
  Line numbers are not a safe way to edit these files; the parser is.
- `opencode.json` genuinely cannot be parsed by PowerShell 5.1: duplicate
  permission keys differ only by case (`mariadb *DROP DATABASE*` and
  `mariadb *drop database*`). Node parses it.
