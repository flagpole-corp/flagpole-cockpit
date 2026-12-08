export type SdkId = 'react' | 'vue' | 'node' | 'python' | 'go'

export interface SdkSnippet {
  id: SdkId
  label: string
  language: string
  install: string
  envVar: string
  usage: (flagName: string, environment: string) => string
}

export const SDK_SNIPPETS: SdkSnippet[] = [
  {
    id: 'react',
    label: 'React',
    language: 'jsx',
    install: 'npm install @flagpole/react',
    envVar: 'VITE_FLAGPOLE_API_KEY',
    usage: (flag, env) => `import { FeatureFlagProvider, useFeatureFlag } from '@flagpole/react'

// Wrap your app once
<FeatureFlagProvider apiKey={import.meta.env.VITE_FLAGPOLE_API_KEY} environments={['${env}']}>
  <App />
</FeatureFlagProvider>

// Then check the flag in any component
const isEnabled = useFeatureFlag('${flag}')`,
  },
  {
    id: 'vue',
    label: 'Vue',
    language: 'javascript',
    install: 'npm install @flagpole/client-vue socket.io-client',
    envVar: 'VITE_FLAGPOLE_API_KEY',
    usage: (flag, env) => `// main.ts
import { createFlagpole } from '@flagpole/client-vue'

app.use(createFlagpole({ apiKey: import.meta.env.VITE_FLAGPOLE_API_KEY, environments: ['${env}'] }))

// In any component
import { useFeatureFlag } from '@flagpole/client-vue'
const isEnabled = useFeatureFlag('${flag}')`,
  },
  {
    id: 'node',
    label: 'Node.js',
    language: 'javascript',
    install: 'npm install @flagpole/node socket.io-client',
    envVar: 'FLAGPOLE_API_KEY',
    usage: (flag, env) => `import { FlagpoleClient } from '@flagpole/node'

const client = new FlagpoleClient({ apiKey: process.env.FLAGPOLE_API_KEY, environments: ['${env}'] })
await client.initialize()

const isEnabled = await client.isFeatureEnabled('${flag}')`,
  },
  {
    id: 'python',
    label: 'Python',
    language: 'python',
    install: 'pip install flagpole-sdk',
    envVar: 'FLAGPOLE_API_KEY',
    usage: (flag, env) => `import os
from flagpole_sdk import FlagpoleClient

client = FlagpoleClient(os.environ["FLAGPOLE_API_KEY"], environments=["${env}"])
client.initialize()

if client.is_feature_enabled("${flag}"):
    ...`,
  },
  {
    id: 'go',
    label: 'Go',
    language: 'go',
    install: 'go get github.com/flagpole-corp/flagpole-sdks/packages/server/go',
    envVar: 'FLAGPOLE_API_KEY',
    usage: (flag, env) => `import flagpole "github.com/flagpole-corp/flagpole-sdks/packages/server/go"

client, err := flagpole.NewClient(os.Getenv("FLAGPOLE_API_KEY"), flagpole.WithEnvironments("${env}"))
if err != nil {
	log.Fatal(err)
}
if err := client.Start(context.Background()); err != nil {
	log.Fatal(err)
}
defer client.Close()

if client.IsEnabled("${flag}") {
	// new code path
}`,
  },
]

const DOCS_URL = 'https://docs.useflagpole.dev'

/** SDKs not shown inline; they link to their docs page. */
export const OTHER_SDKS: Array<{ label: string; href: string }> = [
  { label: 'Angular', href: `${DOCS_URL}/client/angular` },
  { label: 'React Native', href: `${DOCS_URL}/client/react-native` },
  { label: 'Flutter', href: `${DOCS_URL}/client/flutter` },
  { label: 'Swift', href: `${DOCS_URL}/client/swift` },
  { label: 'Kotlin', href: `${DOCS_URL}/client/kotlin` },
  { label: 'Java', href: `${DOCS_URL}/server/java` },
  { label: '.NET', href: `${DOCS_URL}/server/dotnet` },
  { label: 'PHP', href: `${DOCS_URL}/server/php` },
]

export const CONCEPTS_URL = `${DOCS_URL}/concepts`
export const MODELING_URL = `${DOCS_URL}/modeling-your-setup`
