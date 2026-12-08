import type { ReactNode, SyntheticEvent } from 'react'
import { useState } from 'react'
import {
  Box,
  Typography,
  CircularProgress,
  Button,
  Tabs,
  Tab,
  Chip,
  Switch,
  Tooltip,
  IconButton,
  Popover,
  TextField,
  Alert,
  MenuItem,
  Stack,
} from '@mui/material'
import type { GridColDef } from '@mui/x-data-grid'
import { DataGrid } from '@mui/x-data-grid'
import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import type { FeatureFlag } from '~/lib/api/feature-flags'
import {
  useCreateFeatureFlag,
  useDeleteFeatureFlag,
  useFeatureFlags,
  useToggleFeatureFlag,
  useUpdateFeatureFlag,
} from '~/lib/api/feature-flags'
import { useProjectEnvironments, useProjects } from '~/lib/api/projects'
import { formatDistanceToNow } from 'date-fns'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import KeyIcon from '@mui/icons-material/Key'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import { getCurrentApiKey, useApiKeys, useCreateApiKey } from '~/lib/api/api-keys'
import { ManageApiKeysDrawer } from '~/pages/projects/components/ManageApiKeysDrawer'
import { useSearchParams } from 'react-router-dom'
import { useDrawer } from '~/contexts/DrawerContext'
import { Form } from '~/components/forms'
import { FormTextField } from '~/components/forms/FormTextField'
import { z } from 'zod'
import { FormSelect } from '~/components/forms/FormSelect'
import { FormCheckboxGroup } from '~/components/forms/FormCheckboxGroup'
import { DeleteConfirmationDialog } from '~/components/modals/DeleteConfirmationDialog'
import { FeatureFlagConditions } from '~/components/forms/FeatureFlagConditions'

interface TabPanelProps {
  children?: ReactNode
  index: number
  value: number
}

const createFeatureFlagSchema = z.object({
  name: z
    .string()
    .min(3, 'Min length is 3')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Name can only contain letters, numbers, hyphens, and underscores'),
  description: z.string().min(3, 'Description is required'),
  projectId: z.string().min(1, 'Project is required'),
  environments: z.array(z.string()).min(1, 'At least one environment must be selected'),
  conditions: z
    .object({
      operator: z.enum(['AND', 'OR']).default('AND'),
      conditions: z.array(z.any()).default([]),
    })
    .optional(),
})

type CreateFeatureFlagFormData = z.infer<typeof createFeatureFlagSchema>

const TabPanel = (props: TabPanelProps): JSX.Element => {
  const { children, value, index, ...other } = props

  return (
    <div role="tabpanel" hidden={value !== index} {...other}>
      {value === index && <Box mt={2}>{children}</Box>}
    </div>
  )
}

const Flags = (): JSX.Element => {
  const [toggledFlags, setToggledFlags] = useState<Set<string>>(new Set())
  const { openDrawer, closeDrawer } = useDrawer()
  const [searchParams, setSearchParams] = useSearchParams()
  const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null)
  const [copiedKey, setCopiedKey] = useState(false)
  const [keyEnvironment, setKeyEnvironment] = useState<string | null>(null)
  const [flagToDelete, setFlagToDelete] = useState<{ id: string; name: string } | null>(null)
  const { data: projects, isLoading: projectsLoading } = useProjects()
  const deleteFlag = useDeleteFeatureFlag()
  const updateFlag = useUpdateFeatureFlag()
  const createFlag = useCreateFeatureFlag()

  const currentProjectId = searchParams.get('projectId') || projects?.[0]?._id
  const currentProject = projects?.find((p) => p._id === currentProjectId)
  const currentTabIndex = projects?.findIndex((p) => p._id === currentProjectId) ?? 0

  const { data: flags, isLoading: flagsLoading } = useFeatureFlags(currentProjectId ?? '', {
    enabled: !!currentProjectId,
  })

  const { data: apiKeys, isLoading: apiKeysLoading } = useApiKeys(currentProjectId ?? '')
  const createApiKey = useCreateApiKey()

  const { data: projectEnvironments } = useProjectEnvironments(currentProjectId)
  const environmentOptions = (projectEnvironments ?? [])
    .filter((environment) => !environment.archived)
    .map((environment) => ({ value: environment.key, label: environment.name }))
  const defaultEnvironmentKeys = environmentOptions.map((option) => option.value)

  const toggleMutation = useToggleFeatureFlag()

  const handleToggleFlag = async (flagId: string): Promise<void> => {
    if (!currentProjectId) return

    setToggledFlags((prev) => new Set(prev).add(flagId))

    try {
      await toggleMutation.mutateAsync({
        flagId,
        projectId: currentProjectId,
      })
    } finally {
      setToggledFlags((prev) => {
        const updated = new Set(prev)
        updated.delete(flagId)
        return updated
      })
    }
  }

  // Development first: it's the key you hand to a new app.
  const firstKeyEnvironment =
    (projectEnvironments ?? []).find((e) => e.key === 'development' && !e.archived) ??
    (projectEnvironments ?? []).find((e) => !e.archived && !e.protected)

  const handleCreateApiKey = async (): Promise<void> => {
    if (!currentProject || !firstKeyEnvironment) return

    await createApiKey.mutateAsync({
      name: `${currentProject.name} (${firstKeyEnvironment.key})`,
      projectId: currentProject._id,
      environment: firstKeyEnvironment.key,
    })
  }

  const handleCopyKey = (key: string): void => {
    navigator.clipboard.writeText(key)
    setCopiedKey(true)
    setTimeout(() => setCopiedKey(false), 2000)
  }

  const handleEdit = (flag: FeatureFlag): void => {
    openDrawer({
      content: (
        <Form<CreateFeatureFlagFormData>
          onSubmit={async (data): Promise<void> => {
            await updateFlag.mutateAsync({ id: flag._id, data })
            closeDrawer()
          }}
          onCancel={closeDrawer}
          schema={createFeatureFlagSchema}
          defaultValues={{
            name: flag.name,
            description: flag.description,
            projectId: flag.project.toString(),
            environments: flag.environments,
            conditions: flag.conditions || {
              operator: 'AND',
              conditions: [],
            },
          }}
        >
          {(control): JSX.Element => (
            <Stack spacing={2}>
              <FormTextField
                control={control}
                name="name"
                label="Name"
                placeholder="my-feature-flag"
                fullWidth
                helperText="Only letters, numbers, hyphens, and underscores"
              />

              <FormTextField
                control={control}
                name="description"
                label="Description"
                placeholder="Describe what this feature flag controls"
                fullWidth
              />

              <FormSelect
                control={control}
                name="projectId"
                label="Project"
                options={
                  projects?.map((project) => ({
                    value: project._id,
                    label: project.name,
                  })) ?? []
                }
                fullWidth
              />

              <FormCheckboxGroup
                control={control}
                name="environments"
                label="Environments"
                options={environmentOptions}
              />

              <Box>
                <Typography variant="subtitle1" gutterBottom>
                  Conditions
                </Typography>
                <FeatureFlagConditions control={control} name="conditions" />
              </Box>

              <Button
                color="error"
                sx={{ '&&': { marginTop: 2, width: 'fit-content' } }}
                onClick={(): void => {
                  closeDrawer()
                  setFlagToDelete({ id: flag._id, name: flag.name })
                }}
              >
                Delete Feature Flag
              </Button>
            </Stack>
          )}
        </Form>
      ),
      size: 'medium',
      title: 'Update Feature Flag',
    })
  }

  const activeEnvironments = (projectEnvironments ?? []).filter((e) => !e.archived)
  const legacyApiKey = getCurrentApiKey(apiKeys, null)
  // Environments (and the legacy key) that have a working key, in project order.
  const keyChoices = [
    ...activeEnvironments
      .map((e) => ({ value: e.key, label: e.name, apiKey: getCurrentApiKey(apiKeys, e.key) }))
      .filter((c) => !!c.apiKey),
    ...(legacyApiKey ? [{ value: '*', label: 'All environments (legacy)', apiKey: legacyApiKey }] : []),
  ]
  const selectedChoice = keyChoices.find((c) => c.value === keyEnvironment) ?? keyChoices[0]
  const currentApiKey = selectedChoice?.apiKey
  const expiringApiKey = apiKeys?.find((k) => k.status === 'expiring')
  const expiringLabel = expiringApiKey?.environment
    ? `${projectEnvironments?.find((e) => e.key === expiringApiKey.environment)?.name ?? expiringApiKey.environment} `
    : expiringApiKey
    ? 'project-wide '
    : ''

  const handleManageApiKeys = (): void => {
    if (!currentProject) return
    setAnchorEl(null)
    openDrawer({
      content: <ManageApiKeysDrawer projectId={currentProject._id} projectName={currentProject.name} />,
      title: 'API keys',
      size: 'medium',
    })
  }

  const renderApiKeySection = (): ReactNode => {
    if (apiKeysLoading || createApiKey.isPending) return null

    if (apiKeys?.length && !currentApiKey) {
      return (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" size="small" startIcon={<KeyIcon />} onClick={handleManageApiKeys}>
              Manage keys
            </Button>
          }
        >
          This project has no working API key. SDK requests are being rejected.
        </Alert>
      )
    }

    if (!apiKeys?.length || !currentApiKey) {
      return (
        <Alert
          action={
            <Button
              color="inherit"
              size="small"
              startIcon={<KeyIcon />}
              onClick={handleCreateApiKey}
              disabled={createApiKey.isPending || !firstKeyEnvironment}
            >
              Create {firstKeyEnvironment?.name ?? ''} key
            </Button>
          }
        >
          No API keys yet. Each environment gets its own key.
        </Alert>
      )
    }

    return (
      <Box mb={2}>
        {expiringApiKey?.expiresAt && (
          <Alert
            severity="warning"
            sx={{ mb: 1.5 }}
            action={
              <Button color="inherit" size="small" onClick={handleManageApiKeys}>
                Review
              </Button>
            }
          >
            A previous {expiringLabel}API key stops working{' '}
            {formatDistanceToNow(new Date(expiringApiKey.expiresAt), { addSuffix: true })}. Make sure your apps use the
            current key.
          </Alert>
        )}
        <Stack direction="row" spacing={1}>
          <Button
            onClick={(event): void => setAnchorEl(event.currentTarget)}
            startIcon={<KeyIcon />}
            variant="outlined"
            size="small"
          >
            Show API Key
          </Button>
          <Button onClick={handleManageApiKeys} size="small">
            Manage keys
          </Button>
        </Stack>
        <Popover
          open={Boolean(anchorEl)}
          anchorEl={anchorEl}
          onClose={(): void => setAnchorEl(null)}
          anchorOrigin={{
            vertical: 'bottom',
            horizontal: 'left',
          }}
        >
          <Box p={2} width={420} maxWidth="90vw">
            <Stack spacing={1.5}>
              <TextField
                select
                size="small"
                label="Environment"
                value={selectedChoice?.value ?? ''}
                onChange={(e): void => setKeyEnvironment(e.target.value)}
                fullWidth
              >
                {keyChoices.map((c) => (
                  <MenuItem key={c.value} value={c.value}>
                    {c.label}
                  </MenuItem>
                ))}
              </TextField>
              <Box display="flex" alignItems="center" gap={1}>
                <TextField
                  size="small"
                  value={
                    currentApiKey.key ??
                    `${(currentApiKey.keyPrefix ?? 'fp_live_').slice(0, 8)}${'•'.repeat(12)}${
                      currentApiKey.keyLast4 ?? ''
                    }`
                  }
                  InputProps={{ readOnly: true, sx: { fontFamily: 'monospace', fontSize: 13 } }}
                  fullWidth
                />
                {currentApiKey.key ? (
                  <Tooltip title={copiedKey ? 'Copied!' : 'Copy to clipboard'}>
                    <IconButton onClick={(): void => handleCopyKey(currentApiKey.key ?? '')} size="small">
                      <ContentCopyIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                ) : (
                  <Tooltip title="Only owners and admins can view this key">
                    <LockOutlinedIcon fontSize="small" color="disabled" />
                  </Tooltip>
                )}
              </Box>
              {selectedChoice?.value === '*' && (
                <Typography variant="caption" color="text.secondary">
                  This legacy key reads every environment. Replace it with environment keys under Manage keys.
                </Typography>
              )}
              <Typography variant="caption" color="text.secondary">
                SDKs using this key get the{' '}
                {selectedChoice?.value === '*' ? 'flags of every environment' : `flags of ${selectedChoice?.label}`}.
              </Typography>
            </Stack>
          </Box>
        </Popover>
      </Box>
    )
  }

  const columns: GridColDef[] = [
    {
      field: 'name',
      headerName: 'Name',
      flex: 1,
      minWidth: 150,
    },
    {
      field: 'description',
      headerName: 'Description',
      flex: 2,
      minWidth: 200,
    },
    {
      field: 'isEnabled',
      headerName: 'Status',
      width: 120,
      renderCell: (params) => (
        <Switch
          checked={params.value}
          onChange={(): Promise<void> => handleToggleFlag(params.row._id)}
          disabled={toggledFlags.has(params.row._id)}
        />
      ),
    },
    {
      field: 'environments',
      headerName: 'Environments',
      flex: 1,
      minWidth: 200,
      renderCell: (params) => (
        <Box>
          {params.value.map((env: string) => (
            <Chip key={env} label={env} size="small" sx={{ mr: 0.5, mb: 0.5 }} />
          ))}
        </Box>
      ),
    },
    {
      field: 'updatedAt',
      headerName: 'Last Updated',
      flex: 1,
      minWidth: 150,
      renderCell: (row) => formatDistanceToNow(row.value, { addSuffix: true }),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 100,
      sortable: false,
      renderCell: (params) => (
        <Box display="flex" height="100%" alignItems="center" gap={1}>
          <IconButton size="small" onClick={(): void => handleEdit(params.row)}>
            <EditIcon fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            onClick={(): void =>
              setFlagToDelete({
                id: params.row._id,
                name: params.row.name,
              })
            }
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Box>
      ),
    },
  ]

  const isLoading = projectsLoading

  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
        <CircularProgress />
      </Box>
    )
  }

  if (!projects?.length) {
    return <Alert severity="info">No projects found. Create your first project to get started.</Alert>
  }

  const handleTabChange = (_: SyntheticEvent, newValue: number): void => {
    const projectId = projects?.[newValue]?._id
    if (projectId) {
      setSearchParams({ projectId })
    }
  }

  const handleOpenCreateDrawer = (): void => {
    openDrawer({
      content: (
        <Form<CreateFeatureFlagFormData>
          onSubmit={async (data): Promise<void> => {
            await createFlag.mutateAsync(data)
            closeDrawer()
          }}
          onCancel={closeDrawer}
          schema={createFeatureFlagSchema}
          defaultValues={{
            projectId: currentProjectId,
            environments: defaultEnvironmentKeys,
            conditions: {
              operator: 'AND',
              conditions: [],
            },
          }}
        >
          {(control): JSX.Element => (
            <Stack spacing={2}>
              <FormTextField
                control={control}
                name="name"
                label="Name"
                placeholder="my-feature-flag"
                fullWidth
                helperText="Only letters, numbers, hyphens, and underscores"
              />

              <FormTextField
                control={control}
                name="description"
                label="Description"
                placeholder="Describe what this feature flag controls"
                fullWidth
              />

              <FormSelect
                control={control}
                name="projectId"
                label="Project"
                options={
                  projects?.map((project) => ({
                    value: project._id,
                    label: project.name,
                  })) ?? []
                }
                fullWidth
              />

              <FormCheckboxGroup
                control={control}
                name="environments"
                label="Environments"
                options={environmentOptions}
              />

              <Box>
                <Typography variant="subtitle1" gutterBottom>
                  Conditions
                </Typography>
                <FeatureFlagConditions control={control} name="conditions" />
              </Box>
            </Stack>
          )}
        </Form>
      ),
      title: 'Create Feature Flag',
    })
  }

  return (
    <Box width="100%">
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h5" component="h1">
          Feature Flags
        </Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreateDrawer}>
          Create Flag
        </Button>
      </Box>

      <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs
          value={currentTabIndex}
          onChange={handleTabChange}
          aria-label="project tabs"
          variant="scrollable"
          scrollButtons="auto"
        >
          {projects.map((project) => (
            <Tab
              key={project._id}
              label={project.name}
              id={`project-tab-${project._id}`}
              aria-controls={`project-tabpanel-${project._id}`}
            />
          ))}
        </Tabs>
      </Box>

      {projects.map((project, index) => (
        <TabPanel key={project._id} value={currentTabIndex} index={index}>
          <Stack spacing={2} sx={{ width: '100%' }}>
            {renderApiKeySection()}
            <DataGrid
              rows={flags ?? []}
              columns={columns}
              disableColumnMenu
              disableRowSelectionOnClick
              getRowId={(row): string => row._id}
              loading={flagsLoading}
              pageSizeOptions={[5, 10, 25]}
              initialState={{
                pagination: { paginationModel: { pageSize: 10 } },
              }}
            />
          </Stack>
        </TabPanel>
      ))}

      <DeleteConfirmationDialog
        open={!!flagToDelete}
        onClose={(): void => setFlagToDelete(null)}
        onConfirm={async (): Promise<void> => {
          if (flagToDelete && currentProjectId) {
            await deleteFlag.mutateAsync({
              id: flagToDelete.id,
              projectId: currentProjectId,
            })
            setFlagToDelete(null)
          }
        }}
        title="Delete Feature Flag"
        description={`Are you sure you want to delete "${flagToDelete?.name}"? This action cannot be undone.`}
        isLoading={deleteFlag.isPending}
      />
    </Box>
  )
}

export default Flags
