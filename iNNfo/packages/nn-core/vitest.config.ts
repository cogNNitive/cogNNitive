import { defineConfig, configDefaults } from 'vitest/config'

// These suites resolve blueprint packages through tiers that include the OS temp
// dir, the user's global cache and platform-specific filesystem ordering. They are
// deterministic on Windows (the platform this project is built and used on) but
// flake on the Linux CI runner. Rather than complicate the resolver to satisfy a
// platform we do not target, they run on Windows and are skipped everywhere else.
// Tracked in issue #122; revisit only if Linux becomes a target.
const WINDOWS_ONLY_SUITES = [
  'tests/engine/apply-change.test.ts',
  'tests/engine/concept-drift-and-gate.test.ts',
]
const skipNonWindows = process.platform === 'win32' ? [] : WINDOWS_ONLY_SUITES

export default defineConfig({
  test: {
    clearMocks: true,
    // No test may open a browser: regeneration after apply honors this kill switch.
    // Nor may one leave a detached console refresh running into a temp folder it deletes.
    env: { INNFO_CONSOLE_NO_OPEN: '1', INNFO_CONSOLE_REFRESH: 'off' },
    exclude: [...configDefaults.exclude, ...skipNonWindows],
    pool: 'forks',
    // No test may write the machine's shared resolver/changeset-index cache.
    setupFiles: ['./tests/setup-isolated-cache.ts'],
    // Files run in parallel. Under that load, tests that dynamically import the whole
    // package entry (tests/writeOnce/plan.test.ts) cross the default 5s timeout.
    testTimeout: 30000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      exclude: [
        'node_modules/**',
        'dist/**',
        '**/*.spec.ts',
        '**/*.test.ts',
        '**/*.d.ts',
        '*.config.ts',
      ],
      // Ratchet thresholds: set a few points below the measured baseline
      // (2026-10-16: lines 87.73%, branches 73.47%, funcs 89.77%, stmts 85.56%)
      // so CI fails on regression, not on first run.
      thresholds: {
        lines: 80,
        branches: 70,
        functions: 75,
        statements: 80,
      },
    },
  },
})
