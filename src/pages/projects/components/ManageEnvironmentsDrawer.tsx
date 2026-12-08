import { useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined'
import UnarchiveOutlinedIcon from '@mui/icons-material/UnarchiveOutlined'
import CheckIcon from '@mui/icons-material/Check'
import CloseIcon from '@mui/icons-material/Close'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import LockOpenOutlinedIcon from '@mui/icons-material/LockOpenOutlined'
import { useAuthStore } from '~/stores/auth.store'
import { isAxiosError } from 'axios'
import { toast } from 'react-toastify'
import { DeleteConfirmationDialog } from '~/components/modals/DeleteConfirmationDialog'
import type { ProjectEnvironment } from '~/lib/api/projects'
import {
  useAddProjectEnvironment,
  useProjectEnvironments,
  useRemoveProjectEnvironment,
  useUpdateProjectEnvironment,
} from '~/lib/api/projects'

const ENV_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{1,29}$/

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)

interface EnvInUseError {
  code: 'ENVIRONMENT_IN_USE'
  details?: { flagCount?: number }
}

const readEnvInUseError = (error: unknown): EnvInUseError | null => {
  if (isAxiosError(error) && error.response?.status === 409) {
    const data = error.response.data as EnvInUseError
    if (data?.code === 'ENVIRONMENT_IN_USE') return data
  }
  return null
}

interface EnvironmentRowProps {
  projectId: string
  environment: ProjectEnvironment
  onRequestDelete: (environment: ProjectEnvironment) => void
}

const EnvironmentRow = ({ projectId, environment, onRequestDelete }: EnvironmentRowProps): JSX.Element => {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(environment.name)
  const updateEnvironment = useUpdateProjectEnvironment()
  const getCurrentOrgRole = useAuthStore((state) => state.getCurrentOrgRole)
  const role = getCurrentOrgRole()
  const isOrgAdmin = role === 'owner' || role === 'admin'

  const handleSave = async (): Promise<void> => {
    const trimmed = name.trim()
    if (!trimmed || trimmed === environment.name) {
      setEditing(false)
      setName(environment.name)
      return
    }
    await updateEnvironment.mutateAsync({ projectId, key: environment.key, data: { name: trimmed } })
    setEditing(false)
  }

  const handleToggleProtected = async (): Promise<void> => {
    await updateEnvironment.mutateAsync({
      projectId,
      key: environment.key,
      data: { protected: !environment.protected },
    })
  }

  const handleToggleArchive = async (): Promise<void> => {
    await updateEnvironment.mutateAsync({
      projectId,
      key: environment.key,
      data: { archived: !environment.archived },
    })
  }

  return (
    <Stack direction="row" alignItems="center" spacing={1} sx={{ py: 1, opacity: environment.archived ? 0.55 : 1 }}>
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        {editing ? (
          <TextField
            size="small"
            value={name}
            autoFocus
            fullWidth
            onChange={(event): void => setName(event.target.value)}
            onKeyDown={(event): void => {
              if (event.key === 'Enter') void handleSave()
              if (event.key === 'Escape') {
                setEditing(false)
                setName(environment.name)
              }
            }}
          />
        ) : (
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
            <Typography variant="body2" fontWeight={600}>
              {environment.name}
            </Typography>
            {environment.isDefault && <Chip label="Default" size="small" color="primary" variant="outlined" />}
            {environment.archived && <Chip label="Archived" size="small" variant="outlined" />}
            {environment.protected && <Chip label="Protected" size="small" variant="outlined" color="warning" />}
          </Stack>
        )}
        <Typography variant="caption" color="text.secondary" fontFamily="monospace">
          {environment.key}
        </Typography>
      </Box>

      {editing ? (
        <>
          <IconButton size="small" onClick={(): void => void handleSave()} disabled={updateEnvironment.isPending}>
            <CheckIcon fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            onClick={(): void => {
              setEditing(false)
              setName(environment.name)
            }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </>
      ) : (
        <>
          <Tooltip title="Rename">
            <IconButton size="small" onClick={(): void => setEditing(true)}>
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip
            title={
              !isOrgAdmin
                ? 'Only owners and admins can change protection'
                : environment.protected
                ? 'Protected: only owners and admins manage its API keys. Click to unprotect.'
                : 'Protect: only owners and admins will manage its API keys'
            }
          >
            <span>
              <IconButton
                size="small"
                aria-label={environment.protected ? 'Unprotect environment' : 'Protect environment'}
                onClick={(): void => void handleToggleProtected()}
                disabled={!isOrgAdmin || updateEnvironment.isPending}
              >
                {environment.protected ? (
                  <LockOutlinedIcon fontSize="small" color="warning" />
                ) : (
                  <LockOpenOutlinedIcon fontSize="small" />
                )}
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={environment.archived ? 'Restore' : 'Archive'}>
            <span>
              <IconButton
                size="small"
                onClick={(): void => void handleToggleArchive()}
                disabled={environment.isDefault || updateEnvironment.isPending}
              >
                {environment.archived ? (
                  <UnarchiveOutlinedIcon fontSize="small" />
                ) : (
                  <ArchiveOutlinedIcon fontSize="small" />
                )}
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={environment.isDefault ? 'The default environment cannot be removed' : 'Remove'}>
            <span>
              <IconButton
                size="small"
                onClick={(): void => onRequestDelete(environment)}
                disabled={environment.isDefault}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </>
      )}
    </Stack>
  )
}

interface ManageEnvironmentsDrawerProps {
  projectId: string
  projectName: string
}

export const ManageEnvironmentsDrawer = ({ projectId, projectName }: ManageEnvironmentsDrawerProps): JSX.Element => {
  const { data: environments, isLoading, isError } = useProjectEnvironments(projectId)
  const addEnvironment = useAddProjectEnvironment()
  const removeEnvironment = useRemoveProjectEnvironment()

  const [newName, setNewName] = useState('')
  const [newKey, setNewKey] = useState('')
  const [keyEdited, setKeyEdited] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)

  const [toDelete, setToDelete] = useState<ProjectEnvironment | null>(null)
  const [forcePrompt, setForcePrompt] = useState<{ environment: ProjectEnvironment; flagCount: number } | null>(null)

  const effectiveKey = keyEdited ? newKey : slugify(newName)

  const handleAdd = async (): Promise<void> => {
    setAddError(null)
    const key = effectiveKey
    if (!ENV_KEY_PATTERN.test(key)) {
      setAddError('Key must be 2–30 chars: lowercase letters, numbers, hyphen or underscore.')
      return
    }
    if (!newName.trim()) {
      setAddError('Name is required.')
      return
    }
    try {
      await addEnvironment.mutateAsync({ projectId, data: { key, name: newName.trim() } })
      setNewName('')
      setNewKey('')
      setKeyEdited(false)
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 409) {
        setAddError(`An environment with the key "${key}" already exists.`)
        return
      }
      setAddError('Could not add environment. Please try again.')
    }
  }

  const handleConfirmDelete = async (): Promise<void> => {
    if (!toDelete) return
    const environment = toDelete
    try {
      await removeEnvironment.mutateAsync({ projectId, key: environment.key })
      setToDelete(null)
    } catch (error) {
      const inUse = readEnvInUseError(error)
      if (inUse) {
        setToDelete(null)
        setForcePrompt({ environment, flagCount: inUse.details?.flagCount ?? 0 })
        return
      }
      setToDelete(null)
      toast.error('Could not remove environment.')
    }
  }

  const handleForceDelete = async (): Promise<void> => {
    if (!forcePrompt) return
    try {
      await removeEnvironment.mutateAsync({ projectId, key: forcePrompt.environment.key, force: true })
    } catch {
      toast.error('Could not remove environment.')
    } finally {
      setForcePrompt(null)
    }
  }

  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        Environments for <strong>{projectName}</strong>. Feature flags target these by key; SDKs and API keys use the
        same values.
      </Typography>

      {isLoading && (
        <Box display="flex" justifyContent="center" py={3}>
          <CircularProgress size={24} />
        </Box>
      )}

      {isError && <Alert severity="error">Could not load environments.</Alert>}

      {environments && (
        <Stack divider={<Divider flexItem />}>
          {environments.map((environment) => (
            <EnvironmentRow
              key={environment.key}
              projectId={projectId}
              environment={environment}
              onRequestDelete={setToDelete}
            />
          ))}
        </Stack>
      )}

      <Divider />

      <Stack spacing={1}>
        <Typography variant="subtitle2">Add environment</Typography>
        <TextField
          size="small"
          label="Name"
          placeholder="SIT — Acme Corp"
          value={newName}
          fullWidth
          onChange={(event): void => setNewName(event.target.value)}
        />
        <Stack direction="row" spacing={1} alignItems="flex-start">
          <TextField
            size="small"
            label="Key"
            placeholder="sit1"
            value={effectiveKey}
            fullWidth
            helperText="Used by SDKs and API keys. Cannot be changed later."
            onChange={(event): void => {
              setKeyEdited(true)
              setNewKey(event.target.value)
            }}
          />
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={(): void => void handleAdd()}
            disabled={addEnvironment.isPending}
            sx={{ flexShrink: 0, mt: 0.5 }}
          >
            Add
          </Button>
        </Stack>
        {addError && <Alert severity="error">{addError}</Alert>}
      </Stack>

      <DeleteConfirmationDialog
        open={!!toDelete}
        onClose={(): void => setToDelete(null)}
        onConfirm={(): void => void handleConfirmDelete()}
        title="Remove environment"
        description={`Remove "${toDelete?.name}" from ${projectName}?`}
        isLoading={removeEnvironment.isPending}
      />

      <DeleteConfirmationDialog
        open={!!forcePrompt}
        onClose={(): void => setForcePrompt(null)}
        onConfirm={(): void => void handleForceDelete()}
        title="Environment in use"
        description={
          `${forcePrompt?.flagCount ?? 0} feature flag(s) still target "${forcePrompt?.environment.name}". ` +
          'Removing it will drop that environment from those flags. Continue?'
        }
        isLoading={removeEnvironment.isPending}
      />
    </Stack>
  )
}
