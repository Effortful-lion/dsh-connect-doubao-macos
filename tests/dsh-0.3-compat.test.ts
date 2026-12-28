import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createDoubaoAdapter } from '../src/doubao-adapter.ts'
import { DOUBAO_MODELS, DOUBAO_PROVIDER } from '../src/doubao-catalog.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  engines?: { dsh?: string }
  peerDependencies?: Record<string, string>
  dsh?: { client?: { inject?: string[] } }
}

describe('DSH 0.4 host compatibility', () => {
  it('declares the running host as the supported DSH range', () => {
    expect(manifest.engines?.dsh).toBe('^0.4.0-rc.1')
    expect(manifest.peerDependencies?.['@deepseek-ai/dsh-llm']).toBe('^0.4.0-rc.1')
    expect(manifest.peerDependencies?.['@deepseek-ai/dsh-llm-pi-ai']).toBe('^0.4.0-rc.1')
    expect(manifest.peerDependencies?.['@deepseek-ai/dsh-host-webserver']).toBe('^0.4.0-rc.1')
    expect(manifest.peerDependencies?.['@earendil-works/pi-ai']).toBe('^1.9.0')
  })

  it('does not reference the client package removed in DSH 0.3', () => {
    expect(manifest.dsh?.client?.inject ?? []).not.toContain('@deepseek-ai/dsh-client-ui-settings-plugins')
    for (const file of ['tsdown.config.ts', 'src/client/index.ts']) {
      expect(readFileSync(join(root, file), 'utf8')).not.toContain('dsh-client-ui-settings-plugins')
    }
  })

  it('builds a valid resolved provider profile for the 0.3 PiAiAdapter', async () => {
    const fakeShim = {
      baseUrlSync: () => 'http://127.0.0.1:45678',
      baseUrl: async () => 'http://127.0.0.1:45678',
      token: () => 'test-token',
      close: async () => {},
    }
    const { adapter } = createDoubaoAdapter({
      shim: fakeShim as Parameters<typeof createDoubaoAdapter>[0]['shim'],
      modelsProvider: () => DOUBAO_MODELS,
    })
    const models = await adapter.listModels(DOUBAO_PROVIDER)
    expect(models.length).toBeGreaterThan(0)

    // PiAiAdapter keeps its constructor options private in TypeScript only.
    const runtime = adapter as unknown as {
      config: { profiles: () => Map<string, Record<string, unknown>> }
    }
    const profile = runtime.config.profiles().get(DOUBAO_PROVIDER)
    expect(profile).toBeDefined()
    for (const field of [
      'maxRequestImageBytes',
      'maxRequestImages',
      'imageOffloadCountQuantum',
      'requestImagePixelBudget',
      'requestImageBudgetCount',
    ]) {
      expect(profile?.[field], field).toBeGreaterThan(0)
    }
  })
})
