import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Chip,
  CircularProgress,
  Divider,
  Link,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material'
import LoadingButton from '@mui/lab/LoadingButton'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import HourglassTopIcon from '@mui/icons-material/HourglassTop'
import { isAxiosError } from 'axios'
import ReactConfetti from 'react-confetti'
import { useAuthStore } from '~/stores/auth.store'
import { useWindowSize } from '~/hooks/ui/useWindowSize'
import type { Project } from '~/lib/api/projects'
import { useCreateProject, useProjectEnvironments } from '~/lib/api/projects'
import type { ApiKey } from '~/lib/api/api-keys'
import { useApiKeys, useCreateApiKey } from '~/lib/api/api-keys'
import type { FeatureFlag } from '~/lib/api/feature-flags'
import { useCreateFeatureFlag, useToggleFeatureFlag } from '~/lib/api/feature-flags'
import { CodeBlock } from './components/CodeBlock'
import { HierarchyMap } from './components/HierarchyMap'
import type { HierarchyNode } from './components/HierarchyMap'
import { StepNav } from './components/StepNav'
import { CONCEPTS_URL, MODELING_URL, OTHER_SDKS, SDK_SNIPPETS } from './sdkSnippets'
import type { SdkId } from './sdkSnippets'

type ProjectKind = 'app' | 'service' | 'tenant'

const PROJECT_KINDS: Array<{
  id: ProjectKind
  title: string
  text: string
  placeholder: string
  help: string
  tip: string
  description: string
}> = [
  {
    id: 'app',
    title: 'An application',
    text: 'A web app, mobile app or website.',
    placeholder: 'checkout-web',
    help: 'Usually named after the app, e.g. "checkout-web" or "ios-app".',
    tip:
      'One project per app. If the same app serves many customers, keep one project and target customers ' +
      'with rules, so each flag exists only once.',
    description: 'Application',
  },
  {
    id: 'service',
    title: 'A backend service',
    text: 'An API, worker or other server code.',
    placeholder: 'payments-api',
    help: 'Usually the service name, e.g. "payments-api".',
    tip:
      'Services that ship together can share a project. Give independently deployed services their own, so ' +
      'their keys and flags stay separate.',
    description: 'Backend service',
  },
  {
    id: 'tenant',
    title: 'A customer (tenant)',
    text: 'One customer with its own deployment.',
    placeholder: 'customer-globex',
    help: 'Name it after the customer, e.g. "customer-globex".',
    tip:
      'A good fit when each customer runs a separate install. If all customers share one deployment, choose ' +
      '"An application" instead and target customers with rules; otherwise you would copy every flag per customer.',
    description: 'Customer tenant',
  },
]

const STEPS = [
  { label: 'Welcome', sub: 'How it fits together' },
  { label: 'Project', sub: 'App, service or tenant' },
  { label: 'Environments', sub: 'Where it runs' },
  { label: 'Feature flag', sub: 'Your first switch' },
  { label: 'Connect', sub: 'Install the SDK' },
  { label: 'Turn it on', sub: 'See it work' },
]

const CONCEPTS: Array<{ title: string; text: ReactNode }> = [
  { title: '1 · Organization', text: 'Your company. It holds your team, their roles and billing.' },
  {
    title: '2 · Projects',
    text: (
      <>
        One app, service <b>or customer tenant</b>. Each has its own flags and one API key per environment.
      </>
    ),
  },
  {
    title: '3 · Environments',
    text: 'Where the project runs, like development and production. SDKs load the flags for their environment.',
  },
  {
    title: '4 · Feature flags',
    text: 'On/off switches your code checks, with optional rules (percentage, users, countries…).',
  },
]

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const apiError = (error: unknown, fallback: string): string => {
  if (isAxiosError(error)) {
    const message = (error.response?.data as { message?: string | string[] } | undefined)?.message
    if (Array.isArray(message)) return message.join(', ')
    if (message) return message
  }
  return fallback
}

const maskKey = (key = ''): string => `${key.slice(0, 8)}${'•'.repeat(10)}${key.slice(-4)}`

const StepHeading = ({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string
  title: string
  children?: ReactNode
}): JSX.Element => (
  <Stack spacing={1}>
    <Typography variant="overline" color="primary">
      {eyebrow}
    </Typography>
    <Typography variant="h4" component="h1">
      {title}
    </Typography>
    {children && (
      <Typography color="text.secondary" sx={{ maxWidth: 680 }}>
        {children}
      </Typography>
    )}
  </Stack>
)

const Onboarding = (): JSX.Element => {
  const navigate = useNavigate()
  const { width, height } = useWindowSize()
  const user = useAuthStore((state) => state.user)
  const orgName =
    (user?.organizations?.find((org) => org.organization === user.currentOrganization) as { name?: string } | undefined)
      ?.name ?? 'Your organization'

  const [step, setStep] = useState(0)
  const [kind, setKind] = useState<ProjectKind>('app')
  const [projectName, setProjectName] = useState('')
  const [flagLabel, setFlagLabel] = useState('')
  const [sdkId, setSdkId] = useState<SdkId>('react')
  const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null)
  const [project, setProject] = useState<Project | null>(null)
  const [apiKey, setApiKey] = useState<ApiKey | null>(null)
  const [flag, setFlag] = useState<FeatureFlag | null>(null)
  const [skippedConnect, setSkippedConnect] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showConfetti, setShowConfetti] = useState(false)

  const createProject = useCreateProject()
  const createApiKey = useCreateApiKey()
  const createFeatureFlag = useCreateFeatureFlag()
  const toggleFlag = useToggleFeatureFlag()
  const { data: environments } = useProjectEnvironments(project?._id)

  const liveKeyQuery = useApiKeys(project?._id ?? '', {
    refetchInterval: step === 4 && !skippedConnect ? 3000 : false,
  })
  const liveKey = liveKeyQuery.data?.find((k) => k._id === apiKey?._id)
  const connected = !!liveKey?.lastUsed

  const kindDef = PROJECT_KINDS.find((k) => k.id === kind) ?? PROJECT_KINDS[0]
  const activeEnvironments = useMemo(() => (environments ?? []).filter((e) => !e.archived), [environments])
  // First run should talk to a non-production environment when the project has one.
  const defaultEnv =
    activeEnvironments.find((e) => e.key === 'development')?.key ??
    activeEnvironments.find((e) => e.isDefault)?.key ??
    activeEnvironments[0]?.key ??
    'development'
  const flagKey = flag?.name ?? slugify(flagLabel)
  const flagOn = !!flag?.isEnabled
  const sdk = SDK_SNIPPETS.find((s) => s.id === sdkId) ?? SDK_SNIPPETS[0]

  const done = [true, !!project, !!project, !!flag, connected || skippedConnect, true]
  const reachable = (i: number): boolean => i <= step || done.slice(0, i).every(Boolean)
  const busy = createProject.isPending || createApiKey.isPending || createFeatureFlag.isPending

  const goTo = (i: number): void => {
    setError(null)
    setStep(i)
  }

  const handleCreateProject = async (): Promise<void> => {
    const name = projectName.trim()
    if (name.length < 3) {
      setError('Project names need at least 3 characters.')
      return
    }
    try {
      const created = await createProject.mutateAsync({ name, description: kindDef.description })
      setProject(created)
      // New projects always have a development environment; that is the key a first app needs.
      const key = await createApiKey.mutateAsync({
        name: `${name} (development)`,
        projectId: created._id,
        environment: 'development',
      })
      setApiKey(key)
      goTo(2)
    } catch (e) {
      setError(apiError(e, 'Could not create the project. Please try again.'))
    }
  }

  const handleCreateFlag = async (): Promise<void> => {
    if (!project) return
    if (!flagKey) {
      setError('Give your flag a name with at least one letter or number.')
      return
    }
    try {
      const created = await createFeatureFlag.mutateAsync({
        name: flagKey,
        description: flagLabel.trim() !== flagKey ? flagLabel.trim() : 'Created during onboarding',
        environments: activeEnvironments.map((e) => e.key),
        projectId: project._id,
      })
      setFlag(created)
      goTo(4)
    } catch (e) {
      setError(apiError(e, 'Could not create the flag. Please try again.'))
    }
  }

  const handleToggle = async (): Promise<void> => {
    if (!flag || !project) return
    const updated = await toggleFlag.mutateAsync({ flagId: flag._id, projectId: project._id })
    setFlag(updated)
    if (updated.isEnabled) {
      setShowConfetti(true)
      setTimeout(() => setShowConfetti(false), 5000)
    }
  }

  const handleNext = async (): Promise<void> => {
    setError(null)
    if (step === 1 && !project) return handleCreateProject()
    if (step === 3 && !flag) return handleCreateFlag()
    if (step === 5) {
      navigate(project ? `/flags?projectId=${project._id}` : '/flags')
      return
    }
    goTo(step + 1)
  }

  const nextLabel = [
    'Get started',
    project ? 'Continue' : 'Create project',
    'Looks good',
    flag ? 'Continue' : 'Create flag',
    'Continue',
    'Go to my flags',
  ][step]
  const nextDisabled = step === 4 && !connected && !skippedConnect

  const nodes: HierarchyNode[] = [
    { kind: 'Organization', value: orgName, filled: true, depth: 0 },
    {
      kind: kind === 'tenant' ? 'Project · tenant' : 'Project',
      value: project?.name ?? (projectName.trim() || 'Not created yet'),
      filled: !!project,
      mono: true,
      depth: 1,
    },
    {
      kind: 'Environments',
      value: activeEnvironments.length ? activeEnvironments.map((e) => e.key).join(', ') : 'Comes with the project',
      filled: activeEnvironments.length > 0 && step >= 2,
      depth: 2,
    },
    {
      kind: 'Feature flag',
      value: flag ? `${flag.name} · ${flagOn ? 'on' : 'off'}` : flagKey || 'Not created yet',
      filled: !!flag,
      mono: true,
      depth: 2,
    },
    {
      kind: 'API key · development',
      value: apiKey ? maskKey(apiKey.key) : 'Issued with the project',
      filled: !!apiKey,
      mono: true,
      depth: 1,
    },
  ]

  return (
    <Box sx={{ width: '100%', py: 1 }}>
      {showConfetti && (
        <ReactConfetti width={width} height={height} recycle={false} numberOfPieces={300} gravity={0.3} />
      )}
      <Box
        sx={{
          display: 'grid',
          gap: { xs: 3, lg: 4 },
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '220px minmax(0, 1fr)', lg: '220px minmax(0, 1fr) 260px' },
          alignItems: 'start',
        }}
      >
        <Stack spacing={2}>
          <Box>
            <Typography variant="subtitle1" fontWeight={700}>
              Guided setup
            </Typography>
            <Typography variant="caption" color="text.secondary">
              About 5 minutes
            </Typography>
          </Box>
          <StepNav
            steps={STEPS.map((s, i) => ({ ...s, complete: i < step && done[i], reachable: reachable(i) }))}
            active={step}
            onSelect={goTo}
          />
        </Stack>

        <Stack spacing={3} sx={{ minWidth: 0, maxWidth: 780 }}>
          {step === 0 && (
            <>
              <StepHeading eyebrow="Welcome to Flagpole" title="How Flagpole is organized">
                Four things to know before you create anything. Everything you make in this setup lands in one of these
                boxes, and the map on the right fills in as you go.
              </StepHeading>
              <Box
                sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' } }}
              >
                {CONCEPTS.map((c) => (
                  <Paper key={c.title} variant="outlined" sx={{ p: 2.5 }}>
                    <Typography fontWeight={600} gutterBottom>
                      {c.title === '1 · Organization' ? `1 · Organization: ${orgName}` : c.title}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {c.text}
                    </Typography>
                  </Paper>
                ))}
              </Box>
              <Typography variant="body2" color="text.secondary">
                Your app talks to Flagpole through one of our SDKs, using the project&apos;s <b>API key</b>.{' '}
                <Link href={CONCEPTS_URL} target="_blank" rel="noopener noreferrer">
                  Read the concepts guide
                </Link>
              </Typography>
            </>
          )}

          {step === 1 && (
            <>
              <StepHeading eyebrow="Step 1 of 5 · Project" title="What are you adding flags to?" />
              <Box
                sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' } }}
              >
                {PROJECT_KINDS.map((k) => (
                  <ButtonBase
                    key={k.id}
                    disabled={!!project}
                    onClick={(): void => setKind(k.id)}
                    aria-pressed={kind === k.id}
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      textAlign: 'left',
                      gap: 0.5,
                      p: 2,
                      borderRadius: 2,
                      border: 1,
                      borderColor: kind === k.id ? 'primary.main' : 'divider',
                      bgcolor: kind === k.id ? 'action.selected' : 'transparent',
                    }}
                  >
                    <Typography fontWeight={600}>{k.title}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {k.text}
                    </Typography>
                  </ButtonBase>
                ))}
              </Box>
              {project ? (
                <Alert severity="success">
                  Project <b>{project.name}</b> created, with an API key. You can rename it later from the Projects
                  page.
                </Alert>
              ) : (
                <TextField
                  label="Project name"
                  value={projectName}
                  onChange={(e): void => setProjectName(e.target.value)}
                  onKeyDown={(e): void => {
                    if (e.key === 'Enter') void handleNext()
                  }}
                  placeholder={kindDef.placeholder}
                  helperText={kindDef.help}
                  autoFocus
                  fullWidth
                />
              )}
              <Alert severity="info" variant="outlined">
                {kindDef.tip}{' '}
                <Link href={MODELING_URL} target="_blank" rel="noopener noreferrer">
                  How to model apps, services and tenants
                </Link>
              </Alert>
            </>
          )}

          {step === 2 && (
            <>
              <StepHeading eyebrow="Step 2 of 5 · Environments" title={`Where does ${project?.name ?? 'it'} run?`}>
                Environments are the places your code runs. Each SDK says which environment it&apos;s in and only loads
                the flags meant for it. Your project starts with these; you can rename or add more later from the
                Projects page.
              </StepHeading>
              {!environments ? (
                <CircularProgress size={24} />
              ) : (
                <Paper variant="outlined">
                  <Stack divider={<Divider flexItem />}>
                    {activeEnvironments.map((env) => (
                      <Stack key={env.key} direction="row" spacing={2} alignItems="center" sx={{ px: 2.5, py: 1.75 }}>
                        <Typography sx={{ fontFamily: 'monospace', minWidth: 120 }} color="primary">
                          {env.key}
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ flexGrow: 1 }}>
                          {env.name}
                        </Typography>
                        {env.isDefault && <Chip size="small" label="Default" variant="outlined" />}
                      </Stack>
                    ))}
                  </Stack>
                </Paper>
              )}
              <Typography variant="body2" color="text.secondary">
                Each environment gets its own API key, so a leaked development key can&apos;t read production. We create
                the development key for you; add staging and production keys from the Projects page when you need them.
              </Typography>
            </>
          )}

          {step === 3 && (
            <>
              <StepHeading eyebrow="Step 3 of 5 · Feature flag" title="Create your first flag">
                Name it after the feature it hides. Your code asks for it by its key, so keep it short and stable.
              </StepHeading>
              {flag ? (
                <Alert severity="success">
                  Flag <b>{flag.name}</b> created. It&apos;s off, so nothing has changed for your users yet.
                </Alert>
              ) : (
                <TextField
                  label="Flag name"
                  value={flagLabel}
                  onChange={(e): void => setFlagLabel(e.target.value)}
                  onKeyDown={(e): void => {
                    if (e.key === 'Enter') void handleNext()
                  }}
                  placeholder="New checkout"
                  helperText={
                    <>
                      Key used in code: <code>{flagKey || 'new-checkout'}</code>
                    </>
                  }
                  autoFocus
                  fullWidth
                />
              )}
              <Stack spacing={1}>
                <Typography variant="subtitle2">It lives here</Typography>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Chip label={orgName} />
                  <Typography color="text.secondary">›</Typography>
                  <Chip label={project?.name} sx={{ fontFamily: 'monospace' }} />
                  <Typography color="text.secondary">›</Typography>
                  <Chip
                    label={flagKey || 'new-checkout'}
                    color="primary"
                    variant="outlined"
                    sx={{ fontFamily: 'monospace' }}
                  />
                </Stack>
              </Stack>
              <Typography variant="body2" color="text.secondary">
                It starts <b>off</b> and is available in{' '}
                {activeEnvironments.map((e) => e.key).join(', ') || 'every environment'}. Nothing changes for your users
                until you turn it on.
              </Typography>
            </>
          )}

          {step === 4 && (
            <>
              <StepHeading eyebrow="Step 4 of 5 · Connect your app" title="Install the SDK and check the flag" />
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap role="tablist" aria-label="SDK">
                {SDK_SNIPPETS.map((s) => (
                  <Chip
                    key={s.id}
                    role="tab"
                    aria-selected={s.id === sdkId}
                    label={s.label}
                    color={s.id === sdkId ? 'primary' : 'default'}
                    variant={s.id === sdkId ? 'filled' : 'outlined'}
                    onClick={(): void => setSdkId(s.id)}
                  />
                ))}
                <Chip
                  label={`+ ${OTHER_SDKS.length} more`}
                  variant="outlined"
                  onClick={(e): void => setMoreAnchor(e.currentTarget)}
                />
                <Menu anchorEl={moreAnchor} open={!!moreAnchor} onClose={(): void => setMoreAnchor(null)}>
                  {OTHER_SDKS.map((o) => (
                    <MenuItem
                      key={o.label}
                      component="a"
                      href={o.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(): void => setMoreAnchor(null)}
                    >
                      {o.label} docs
                    </MenuItem>
                  ))}
                </Menu>
              </Stack>

              <Stack spacing={1}>
                <Typography variant="subtitle2">1. Install</Typography>
                <CodeBlock code={sdk.install} language="bash" />
              </Stack>
              <Stack spacing={1}>
                <Typography variant="subtitle2">2. Add your API key to the environment</Typography>
                {apiKey && (
                  <CodeBlock
                    code={`${sdk.envVar}=${maskKey(apiKey.key)}`}
                    copyText={`${sdk.envVar}=${apiKey.key ?? ''}`}
                    language="bash"
                  />
                )}
                <Typography variant="caption" color="text.secondary">
                  Copy it now: the full key is only shown once. Keep it in an environment variable, not in your
                  repository.
                </Typography>
              </Stack>
              <Stack spacing={1}>
                <Typography variant="subtitle2">3. Check the flag</Typography>
                <CodeBlock code={sdk.usage(flagKey, defaultEnv)} language={sdk.language} />
              </Stack>

              {connected ? (
                <Alert icon={<CheckCircleIcon />} severity="success">
                  Connected. Flagpole received a request from your app with this key.
                </Alert>
              ) : (
                <Alert
                  severity="warning"
                  icon={<HourglassTopIcon fontSize="inherit" />}
                  action={
                    <Button color="inherit" size="small" onClick={(): void => setSkippedConnect(true)}>
                      {skippedConnect ? 'Skipped' : 'I’ll connect later'}
                    </Button>
                  }
                >
                  Waiting for the first request from your app… run it and this updates on its own.
                </Alert>
              )}
            </>
          )}

          {step === 5 && flag && (
            <>
              <StepHeading eyebrow="Step 5 of 5 · Turn it on" title="Turn it on and watch your app change">
                Connected apps get the change within seconds, with no redeploy.
              </StepHeading>
              <Box
                sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' } }}
              >
                <Paper variant="outlined" sx={{ p: 2.5, display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography fontWeight={600} sx={{ fontFamily: 'monospace', wordBreak: 'break-all' }}>
                      {flag.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {flagOn ? 'On' : 'Off'} · {activeEnvironments.map((e) => e.key).join(', ')}
                    </Typography>
                  </Box>
                  <Switch
                    checked={flagOn}
                    onChange={(): void => void handleToggle()}
                    disabled={toggleFlag.isPending}
                    inputProps={{ 'aria-label': `Turn ${flag.name} ${flagOn ? 'off' : 'on'}` }}
                  />
                </Paper>
                <Paper variant="outlined" sx={{ p: 2.5 }}>
                  <Typography variant="overline" color="text.secondary">
                    What your code sees
                  </Typography>
                  <Typography sx={{ fontFamily: 'monospace', fontSize: 14 }}>
                    {sdkId === 'python'
                      ? `is_feature_enabled("${flag.name}")`
                      : sdkId === 'go'
                      ? `IsEnabled("${flag.name}")`
                      : `${sdkId === 'node' ? 'isFeatureEnabled' : 'useFeatureFlag'}('${flag.name}')`}
                  </Typography>
                  <Typography variant="h6" color={flagOn ? 'success.main' : 'text.secondary'}>
                    → {flagOn ? 'true' : 'false'}
                  </Typography>
                </Paper>
              </Box>
              {flagOn && (
                <Alert severity="success">
                  You&apos;re set up. Next, open the flag to add targeting rules (for example, 10% of users), or invite
                  your team from the Users page.
                </Alert>
              )}
            </>
          )}

          {error && <Alert severity="error">{error}</Alert>}

          <Divider />
          <Stack direction="row" spacing={1.5} alignItems="center">
            {step > 0 && (
              <Button variant="outlined" onClick={(): void => goTo(step - 1)} disabled={busy}>
                Back
              </Button>
            )}
            <Box sx={{ flexGrow: 1 }} />
            {nextDisabled && (
              <Typography variant="body2" color="text.secondary">
                Waiting for your app
              </Typography>
            )}
            <LoadingButton
              variant="contained"
              loading={busy}
              disabled={nextDisabled}
              onClick={(): void => void handleNext()}
            >
              {nextLabel}
            </LoadingButton>
          </Stack>
        </Stack>

        <Box sx={{ display: { xs: 'none', lg: 'block' } }}>
          <HierarchyMap nodes={nodes} />
        </Box>
      </Box>
    </Box>
  )
}

export default Onboarding
