import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  FormLabel,
  IconButton,
  InputAdornment,
  Menu,
  MenuItem,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import AutorenewIcon from '@mui/icons-material/Autorenew'
import CallSplitIcon from '@mui/icons-material/CallSplit'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import HistoryIcon from '@mui/icons-material/History'
import KeyIcon from '@mui/icons-material/Key'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import ScheduleIcon from '@mui/icons-material/Schedule'
import UndoIcon from '@mui/icons-material/Undo'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import { format, formatDistanceToNow } from 'date-fns'
import { toast } from 'react-toastify'
import { useAuthStore } from '~/stores/auth.store'
import type { ApiKey, ApiKeyStatus, ApiKeyUserRef, ReplaceApiKeyResponse, RotationReason } from '~/lib/api/api-keys'
import {
  getCurrentApiKey,
  useApiKeys,
  useCreateApiKey,
  useReplaceApiKey,
  useRestoreApiKey,
  useRevokeApiKey,
  useRollbackApiKey,
  useRotateApiKey,
  useUpdateApiKeyExpiry,
} from '~/lib/api/api-keys'
import type { ProjectEnvironment } from '~/lib/api/projects'
import { useProjectEnvironments } from '~/lib/api/projects'

const HOUR_MS = 60 * 60 * 1000
const MANAGE_ROLES = ['owner', 'admin']
const NO_PERMISSION = 'Only organization owners and admins can manage API keys'

const GRACE_OPTIONS: Array<{ hours: number; label: string }> = [
  { hours: 0, label: 'Immediately' },
  { hours: 1, label: 'In 1 hour' },
  { hours: 24, label: 'In 24 hours' },
  { hours: 24 * 7, label: 'In 7 days' },
  { hours: 24 * 30, label: 'In 30 days' },
]

const EXTEND_OPTIONS: Array<{ hours: number; label: string }> = [
  { hours: 24, label: '24 hours from now' },
  { hours: 24 * 7, label: '7 days from now' },
  { hours: 24 * 30, label: '30 days from now' },
]

type Maskable = Pick<ApiKey, 'key' | 'keyPrefix' | 'keyLast4'>

const mask = (k: Maskable): string =>
  k.key
    ? `${k.key.slice(0, 8)}${'•'.repeat(12)}${k.key.slice(-4)}`
    : `${(k.keyPrefix ?? 'fp_live_').slice(0, 8)}${'•'.repeat(12)}${k.keyLast4 ?? '····'}`

const ago = (value?: string | null): string =>
  value ? formatDistanceToNow(new Date(value), { addSuffix: true }) : 'never'

const userLabel = (user?: ApiKeyUserRef | string | null): string | null => {
  if (!user || typeof user === 'string') return null
  return [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email
}

const usedRecently = (key: ApiKey): boolean => !!key.lastUsed && Date.now() - new Date(key.lastUsed).getTime() < HOUR_MS

const STATUS_CHIP: Record<ApiKeyStatus, { label: string; color: 'success' | 'warning' | 'default' | 'error' }> = {
  active: { label: 'Active', color: 'success' },
  expiring: { label: 'Expiring', color: 'warning' },
  expired: { label: 'Expired', color: 'default' },
  revoked: { label: 'Revoked', color: 'error' },
}

const useCanManageKeys = (): boolean => {
  const getCurrentOrgRole = useAuthStore((state) => state.getCurrentOrgRole)
  const role = getCurrentOrgRole()
  return !!role && MANAGE_ROLES.includes(role)
}

/** Wraps a disabled button so its tooltip still shows. */
const Gate = ({ allowed, reason, children }: { allowed: boolean; reason: string; children: ReactNode }): JSX.Element =>
  allowed ? (
    <>{children}</>
  ) : (
    <Tooltip title={reason}>
      <span>{children}</span>
    </Tooltip>
  )

/** Shows a key; reveal and copy only when the caller received its plaintext. */
const KeyValue = ({ apiKey }: { apiKey: Maskable }): JSX.Element => {
  const [revealed, setRevealed] = useState(false)
  const value = apiKey.key

  const copy = async (): Promise<void> => {
    if (!value) return
    await navigator.clipboard.writeText(value)
    toast.success('Copied to clipboard')
  }

  return (
    <TextField
      size="small"
      value={revealed && value ? value : mask(apiKey)}
      fullWidth
      InputProps={{
        readOnly: true,
        sx: { fontFamily: 'monospace', fontSize: 13 },
        endAdornment: !value ? (
          <InputAdornment position="end">
            <Tooltip title="Only owners and admins can view this key">
              <LockOutlinedIcon fontSize="small" color="disabled" />
            </Tooltip>
          </InputAdornment>
        ) : (
          <InputAdornment position="end">
            <Tooltip title={revealed ? 'Hide' : 'Reveal'}>
              <IconButton size="small" onClick={(): void => setRevealed((r) => !r)}>
                {revealed ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}
              </IconButton>
            </Tooltip>
            <Tooltip title="Copy">
              <IconButton size="small" onClick={(): void => void copy()}>
                <ContentCopyIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </InputAdornment>
        ),
      }}
    />
  )
}

interface ConfirmDialogProps {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  color?: 'primary' | 'error' | 'warning'
  isLoading?: boolean
  onClose: () => void
  onConfirm: () => void
}

const ConfirmDialog = ({
  open,
  title,
  children,
  confirmLabel,
  color = 'primary',
  isLoading,
  onClose,
  onConfirm,
}: ConfirmDialogProps): JSX.Element => (
  <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
    <DialogTitle>{title}</DialogTitle>
    <DialogContent>
      <Stack spacing={1.5}>{children}</Stack>
    </DialogContent>
    <DialogActions>
      <Button variant="outlined" onClick={onClose}>
        Cancel
      </Button>
      <Button variant="contained" color={color} onClick={onConfirm} disabled={isLoading}>
        {confirmLabel}
      </Button>
    </DialogActions>
  </Dialog>
)

interface RotateDialogProps {
  open: boolean
  apiKey: ApiKey
  projectId: string
  onClose: () => void
}

const RotateDialog = ({ open, apiKey, projectId, onClose }: RotateDialogProps): JSX.Element => {
  const rotate = useRotateApiKey()
  const [reason, setReason] = useState<RotationReason>('routine')
  const [graceHours, setGraceHours] = useState(24)
  const [issuedKey, setIssuedKey] = useState<ApiKey | null>(null)
  const [previousExpiry, setPreviousExpiry] = useState<string | null>(null)

  const handleClose = (): void => {
    setIssuedKey(null)
    setReason('routine')
    setGraceHours(24)
    onClose()
  }

  const handleReason = (value: RotationReason): void => {
    setReason(value)
    setGraceHours(value === 'compromised' ? 0 : 24)
  }

  const handleRotate = async (): Promise<void> => {
    const result = await rotate.mutateAsync({
      id: apiKey._id,
      projectId,
      data: { reason, gracePeriodHours: graceHours },
    })
    setIssuedKey(result.newKey)
    setPreviousExpiry(result.previousKey.expiresAt ?? null)
  }

  const cutover =
    graceHours === 0
      ? 'The current key stops working immediately. Any app still using it will fail right away.'
      : `Both keys work until ${format(new Date(Date.now() + graceHours * HOUR_MS), 'PPp')}. ` +
        'Deploy the new key everywhere before then.'

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>{issuedKey ? 'New API key issued' : 'Rotate API key'}</DialogTitle>
      <DialogContent>
        {issuedKey ? (
          <Stack spacing={2}>
            <Alert severity="success">
              Update your apps' SDK configuration with this key.{' '}
              {previousExpiry && new Date(previousExpiry).getTime() > Date.now()
                ? `The previous key keeps working until ${format(new Date(previousExpiry), 'PPp')}.`
                : 'The previous key no longer works.'}
            </Alert>
            <KeyValue apiKey={issuedKey} />
            <Typography variant="caption" color="text.secondary">
              Copy it now. Once API keys are hashed at rest, it won't be shown again.
            </Typography>
          </Stack>
        ) : (
          <Stack spacing={2.5} pt={0.5}>
            <Typography variant="body2" color="text.secondary">
              A new key is issued for this project right away. You choose when the current key{' '}
              <Box component="span" fontFamily="monospace">
                {mask(apiKey)}
              </Box>{' '}
              stops working.
            </Typography>

            <FormControl>
              <FormLabel>Why are you rotating?</FormLabel>
              <RadioGroup value={reason} onChange={(e): void => handleReason(e.target.value as RotationReason)}>
                <FormControlLabel value="routine" control={<Radio size="small" />} label="Routine rotation" />
                <FormControlLabel
                  value="compromised"
                  control={<Radio size="small" />}
                  label="Key may be compromised (leaked, exposed in code, ex-employee)"
                />
              </RadioGroup>
            </FormControl>

            <FormControl>
              <FormLabel>When should the current key stop working?</FormLabel>
              <RadioGroup value={graceHours} onChange={(e): void => setGraceHours(Number(e.target.value))}>
                {GRACE_OPTIONS.map((option) => (
                  <FormControlLabel
                    key={option.hours}
                    value={option.hours}
                    control={<Radio size="small" />}
                    label={option.label}
                  />
                ))}
              </RadioGroup>
            </FormControl>

            <Alert severity={graceHours === 0 ? 'warning' : 'info'}>{cutover}</Alert>
            {reason === 'compromised' ? (
              <Alert severity="warning">A key rotated as compromised can't be restored with rollback afterwards.</Alert>
            ) : (
              <Typography variant="caption" color="text.secondary">
                If something breaks, you can roll back to the current key until 7 days after it expires.
              </Typography>
            )}
            {usedRecently(apiKey) && graceHours === 0 && (
              <Alert severity="error">This key was used {ago(apiKey.lastUsed)}. Apps are still relying on it.</Alert>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        {issuedKey ? (
          <Button variant="contained" onClick={handleClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="outlined" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              variant="contained"
              color={graceHours === 0 ? 'error' : 'primary'}
              startIcon={<AutorenewIcon />}
              onClick={(): void => void handleRotate()}
              disabled={rotate.isPending}
            >
              Rotate key
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  )
}

interface PreviousKeyCardProps {
  previous: ApiKey
  current: ApiKey
  canManage: boolean
}

const PreviousKeyCard = ({ previous, current, canManage }: PreviousKeyCardProps): JSX.Element => {
  const updateExpiry = useUpdateApiKeyExpiry()
  const rollback = useRollbackApiKey()
  const [extendAnchor, setExtendAnchor] = useState<HTMLElement | null>(null)
  const [confirm, setConfirm] = useState<'expire' | 'rollback' | null>(null)

  const isExpiring = previous.status === 'expiring'
  const expiresAt = previous.expiresAt ? new Date(previous.expiresAt) : null

  const handleExtend = async (hours: number): Promise<void> => {
    setExtendAnchor(null)
    const at = new Date(Date.now() + hours * HOUR_MS)
    await updateExpiry.mutateAsync({
      id: previous._id,
      expiresAt: at.toISOString(),
      successMessage: `Previous key now expires ${format(at, 'PPp')}`,
    })
  }

  const handleExpireNow = async (): Promise<void> => {
    await updateExpiry.mutateAsync({
      id: previous._id,
      expiresAt: new Date().toISOString(),
      successMessage: 'Previous key expired',
    })
    setConfirm(null)
  }

  const handleRollback = async (): Promise<void> => {
    await rollback.mutateAsync({ id: current._id })
    setConfirm(null)
  }

  return (
    <Paper variant="outlined" sx={{ p: 2, borderColor: isExpiring ? 'warning.main' : undefined }}>
      <Stack spacing={1.5}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <HistoryIcon fontSize="small" color="action" />
          <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>
            Previous key
          </Typography>
          {previous.status && (
            <Chip size="small" label={STATUS_CHIP[previous.status].label} color={STATUS_CHIP[previous.status].color} />
          )}
        </Stack>

        <Typography variant="body2" fontFamily="monospace" color="text.secondary">
          {mask(previous)}
        </Typography>

        <Typography variant="body2">
          {isExpiring && expiresAt
            ? `Stops working ${formatDistanceToNow(expiresAt, { addSuffix: true })} (${format(expiresAt, 'PPp')}).`
            : `Stopped working ${ago(previous.expiresAt)}.`}{' '}
          Last used {ago(previous.lastUsed)}.
        </Typography>

        {previous.rotatedAt && (
          <Typography variant="caption" color="text.secondary">
            Rotated {ago(previous.rotatedAt)}
            {userLabel(previous.rotatedBy) ? ` by ${userLabel(previous.rotatedBy)}` : ''}
            {previous.rotationReason === 'compromised' ? ' · marked as compromised' : ''}
          </Typography>
        )}

        {isExpiring && usedRecently(previous) && (
          <Alert severity="warning">
            This key is still receiving traffic (last used {ago(previous.lastUsed)}). Make sure every app uses the new
            key before it expires, or extend the grace period.
          </Alert>
        )}

        {!isExpiring && current.canRollback && previous.restoreUntil && (
          <Alert severity="info">
            You can still roll back to this key until {format(new Date(previous.restoreUntil), 'PPp')}.
          </Alert>
        )}

        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {isExpiring && (
            <>
              <Gate allowed={canManage} reason={NO_PERMISSION}>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<ScheduleIcon />}
                  disabled={!canManage || updateExpiry.isPending}
                  onClick={(e): void => setExtendAnchor(e.currentTarget)}
                >
                  Change expiry
                </Button>
              </Gate>
              <Menu anchorEl={extendAnchor} open={!!extendAnchor} onClose={(): void => setExtendAnchor(null)}>
                {EXTEND_OPTIONS.map((option) => (
                  <MenuItem key={option.hours} onClick={(): void => void handleExtend(option.hours)}>
                    Expire {option.label}
                  </MenuItem>
                ))}
                <Divider />
                <MenuItem
                  sx={{ color: 'error.main' }}
                  onClick={(): void => {
                    setExtendAnchor(null)
                    setConfirm('expire')
                  }}
                >
                  Expire now
                </MenuItem>
              </Menu>
            </>
          )}
          {current.canRollback && (
            <Gate allowed={canManage} reason={NO_PERMISSION}>
              <Button
                size="small"
                variant="outlined"
                color="warning"
                startIcon={<UndoIcon />}
                disabled={!canManage || rollback.isPending}
                onClick={(): void => setConfirm('rollback')}
              >
                Roll back to this key
              </Button>
            </Gate>
          )}
        </Stack>
      </Stack>

      <ConfirmDialog
        open={confirm === 'expire'}
        title="Expire previous key now?"
        confirmLabel="Expire now"
        color="error"
        isLoading={updateExpiry.isPending}
        onClose={(): void => setConfirm(null)}
        onConfirm={(): void => void handleExpireNow()}
      >
        <Typography variant="body2">
          Any app still using <b>{mask(previous)}</b> will start failing immediately.
        </Typography>
        <Typography variant="body2">Last used {ago(previous.lastUsed)}.</Typography>
        {previous.rotationReason !== 'compromised' && (
          <Typography variant="caption" color="text.secondary">
            You can still roll back for 7 days after it expires.
          </Typography>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={confirm === 'rollback'}
        title="Roll back this rotation?"
        confirmLabel="Roll back"
        color="warning"
        isLoading={rollback.isPending}
        onClose={(): void => setConfirm(null)}
        onConfirm={(): void => void handleRollback()}
      >
        <Typography variant="body2">
          <b>{mask(previous)}</b> becomes the current key again, with no expiry.
        </Typography>
        <Typography variant="body2">
          The newer key <b>{mask(current)}</b> is revoked immediately.
        </Typography>
        {current.lastUsed ? (
          <Alert severity={usedRecently(current) ? 'error' : 'warning'}>
            The newer key was last used {ago(current.lastUsed)}. Apps already using it will stop working.
          </Alert>
        ) : (
          <Alert severity="success">The newer key has never been used, so nothing depends on it yet.</Alert>
        )}
      </ConfirmDialog>
    </Paper>
  )
}

const REPLACE_GRACE_OPTIONS: Array<{ hours: number; label: string }> = [
  { hours: 24, label: '24 hours' },
  { hours: 24 * 7, label: '7 days' },
  { hours: 24 * 30, label: '30 days' },
]

interface KeySetPanelProps {
  keys: ApiKey[]
  projectId: string
  projectName: string
  environment: ProjectEnvironment | null
  canCreate: boolean
  onReplace?: (key: ApiKey) => void
}

/** Current key, the key being phased out, and history for one environment (or the legacy keys). */
const KeySetPanel = ({
  keys,
  projectId,
  projectName,
  environment,
  canCreate,
  onReplace,
}: KeySetPanelProps): JSX.Element => {
  const createApiKey = useCreateApiKey()
  const [rotateOpen, setRotateOpen] = useState(false)

  const current = getCurrentApiKey(keys)
  const previous = current ? keys.find((k) => k.rotatedTo === current._id) : undefined
  const showPrevious =
    !!previous &&
    !!current &&
    (previous.status === 'expiring' || (previous.status === 'expired' && !!current.canRollback))
  const replaced = keys.find((k) => k.replacedWith?.length && (k.status === 'expiring' || k.canRestore))
  const rest = keys.filter(
    (k) => k._id !== current?._id && k._id !== replaced?._id && !(showPrevious && k._id === previous?._id)
  )
  // Extra keys that still work (e.g. created alongside the current one).
  const alsoActive = rest.filter((k) => k.status === 'active' && !k.rotatedTo)
  const history = rest.filter((k) => !alsoActive.includes(k))
  const canManageCurrent = !!current?.canManage
  const noPermission = environment?.protected
    ? `Only owners and admins can manage ${environment.name} keys`
    : NO_PERMISSION

  return (
    <Stack spacing={2}>
      {!current && !replaced && environment && (
        <Alert
          severity="info"
          action={
            <Gate allowed={canCreate} reason={noPermission}>
              <Button
                color="inherit"
                size="small"
                startIcon={<KeyIcon />}
                disabled={!canCreate || createApiKey.isPending}
                onClick={(): void =>
                  void createApiKey.mutateAsync({
                    name: `${projectName} (${environment.key})`,
                    projectId,
                    environment: environment.key,
                  })
                }
              >
                Create key
              </Button>
            </Gate>
          }
        >
          No {environment.name} key yet.
        </Alert>
      )}

      {current && (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Stack spacing={1.5}>
            <Stack direction="row" alignItems="center" spacing={1}>
              <KeyIcon fontSize="small" color="primary" />
              <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>
                Current key
              </Typography>
              <Chip size="small" label="Active" color="success" />
            </Stack>
            <KeyValue apiKey={current} />
            <Typography variant="caption" color="text.secondary">
              Created {ago(current.createdAt)} · Last used {ago(current.lastUsed)}
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Gate
                allowed={canManageCurrent && !!current.canRotate}
                reason={canManageCurrent ? 'Finish or roll back the current rotation first' : noPermission}
              >
                <Button
                  size="small"
                  // this theme renders disabled "contained" buttons almost like enabled ones
                  variant={canManageCurrent && current.canRotate ? 'contained' : 'outlined'}
                  startIcon={<AutorenewIcon />}
                  disabled={!canManageCurrent || !current.canRotate}
                  onClick={(): void => setRotateOpen(true)}
                >
                  Rotate key
                </Button>
              </Gate>
              {!environment && onReplace && (
                <Gate
                  allowed={!!current.canReplace}
                  reason={canManageCurrent ? 'Finish the current rotation first' : NO_PERMISSION}
                >
                  <Button
                    size="small"
                    variant="outlined"
                    color="warning"
                    startIcon={<CallSplitIcon />}
                    disabled={!current.canReplace}
                    onClick={(): void => onReplace(current)}
                  >
                    Replace with environment keys
                  </Button>
                </Gate>
              )}
            </Stack>
          </Stack>
        </Paper>
      )}

      {current && previous && showPrevious && (
        <PreviousKeyCard previous={previous} current={current} canManage={canManageCurrent} />
      )}

      {replaced && <ReplacedKeyCard apiKey={replaced} />}

      {alsoActive.length > 0 && <AlsoActiveKeys keys={alsoActive} />}

      {history.length > 0 && (
        <Box>
          <Typography variant="caption" color="text.secondary">
            History
          </Typography>
          <Stack divider={<Divider flexItem />}>
            {history.map((k) => (
              <Stack key={k._id} direction="row" alignItems="center" spacing={1} py={1}>
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Typography variant="body2" fontFamily="monospace">
                    {mask(k)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Created {ago(k.createdAt)} · Last used {ago(k.lastUsed)}
                    {k.revokedAt ? ` · Revoked ${ago(k.revokedAt)}` : ''}
                    {userLabel(k.revokedBy) ? ` by ${userLabel(k.revokedBy)}` : ''}
                  </Typography>
                </Box>
                {k.status && (
                  <Chip
                    size="small"
                    variant="outlined"
                    label={STATUS_CHIP[k.status].label}
                    color={STATUS_CHIP[k.status].color}
                  />
                )}
              </Stack>
            ))}
          </Stack>
        </Box>
      )}

      {current && (
        <RotateDialog
          open={rotateOpen}
          apiKey={current}
          projectId={projectId}
          onClose={(): void => setRotateOpen(false)}
        />
      )}
    </Stack>
  )
}

/** Other keys of the same environment that still authenticate. */
const AlsoActiveKeys = ({ keys }: { keys: ApiKey[] }): JSX.Element => {
  const revoke = useRevokeApiKey()
  const [toRevoke, setToRevoke] = useState<ApiKey | null>(null)

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={1}>
        <Typography variant="subtitle2">Also active ({keys.length})</Typography>
        <Typography variant="caption" color="text.secondary">
          These keys still work. Revoke any that no app uses; check &quot;last used&quot; first.
        </Typography>
        <Stack divider={<Divider flexItem />}>
          {keys.map((k) => (
            <Stack key={k._id} direction="row" alignItems="center" spacing={1} py={1}>
              <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                <Typography variant="body2" fontFamily="monospace">
                  {mask(k)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Created {ago(k.createdAt)} · Last used {ago(k.lastUsed)}
                </Typography>
              </Box>
              <Gate allowed={!!k.canManage} reason={NO_PERMISSION}>
                <Button size="small" color="error" disabled={!k.canManage} onClick={(): void => setToRevoke(k)}>
                  Revoke
                </Button>
              </Gate>
            </Stack>
          ))}
        </Stack>
      </Stack>
      <ConfirmDialog
        open={!!toRevoke}
        title="Revoke this key?"
        confirmLabel="Revoke"
        color="error"
        isLoading={revoke.isPending}
        onClose={(): void => setToRevoke(null)}
        onConfirm={(): void => {
          if (toRevoke) void revoke.mutateAsync({ id: toRevoke._id }).then(() => setToRevoke(null))
        }}
      >
        <Typography variant="body2">
          Any app using <b>{toRevoke ? mask(toRevoke) : ''}</b> stops working immediately. Last used{' '}
          {ago(toRevoke?.lastUsed)}. This can&apos;t be undone.
        </Typography>
      </ConfirmDialog>
    </Paper>
  )
}

/** A legacy key that was replaced by environment keys and is being phased out. */
const ReplacedKeyCard = ({ apiKey }: { apiKey: ApiKey }): JSX.Element => {
  const restore = useRestoreApiKey()
  const updateExpiry = useUpdateApiKeyExpiry()
  const [confirm, setConfirm] = useState<'restore' | 'expire' | null>(null)
  const isExpiring = apiKey.status === 'expiring'
  const expiresAt = apiKey.expiresAt ? new Date(apiKey.expiresAt) : null

  return (
    <Paper variant="outlined" sx={{ p: 2, borderColor: isExpiring ? 'warning.main' : undefined }}>
      <Stack spacing={1.5}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <HistoryIcon fontSize="small" color="action" />
          <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>
            Project-wide key, replaced
          </Typography>
          {apiKey.status && (
            <Chip size="small" label={STATUS_CHIP[apiKey.status].label} color={STATUS_CHIP[apiKey.status].color} />
          )}
        </Stack>
        <Typography variant="body2" fontFamily="monospace" color="text.secondary">
          {mask(apiKey)}
        </Typography>
        <Typography variant="body2">
          {isExpiring && expiresAt
            ? `Stops working ${formatDistanceToNow(expiresAt, { addSuffix: true })} (${format(expiresAt, 'PPp')}).`
            : `Stopped working ${ago(apiKey.expiresAt)}.`}{' '}
          Last used {ago(apiKey.lastUsed)}.
        </Typography>
        {isExpiring && usedRecently(apiKey) && (
          <Alert severity="warning">
            Apps are still using this key (last used {ago(apiKey.lastUsed)}). Move them to their environment&apos;s key
            before it stops working.
          </Alert>
        )}
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {apiKey.canRestore && (
            <Button
              size="small"
              variant="outlined"
              color="warning"
              startIcon={<UndoIcon />}
              disabled={restore.isPending}
              onClick={(): void => setConfirm('restore')}
            >
              Keep using this key
            </Button>
          )}
          {isExpiring && apiKey.canManage && (
            <Button
              size="small"
              color="error"
              disabled={updateExpiry.isPending}
              onClick={(): void => setConfirm('expire')}
            >
              Expire now
            </Button>
          )}
        </Stack>
      </Stack>

      <ConfirmDialog
        open={confirm === 'restore'}
        title="Keep the project-wide key?"
        confirmLabel="Keep it"
        color="warning"
        isLoading={restore.isPending}
        onClose={(): void => setConfirm(null)}
        onConfirm={(): void => void restore.mutateAsync({ id: apiKey._id }).then(() => setConfirm(null))}
      >
        <Typography variant="body2">
          <b>{mask(apiKey)}</b> works again with no expiry, and can read every environment.
        </Typography>
        <Typography variant="body2">The environment keys you created keep working.</Typography>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirm === 'expire'}
        title="Expire the project-wide key now?"
        confirmLabel="Expire now"
        color="error"
        isLoading={updateExpiry.isPending}
        onClose={(): void => setConfirm(null)}
        onConfirm={(): void =>
          void updateExpiry
            .mutateAsync({ id: apiKey._id, expiresAt: new Date().toISOString(), successMessage: 'Key expired' })
            .then(() => setConfirm(null))
        }
      >
        <Typography variant="body2">
          Any app still using <b>{mask(apiKey)}</b> stops working immediately. Last used {ago(apiKey.lastUsed)}.
        </Typography>
      </ConfirmDialog>
    </Paper>
  )
}

interface ReplaceDialogProps {
  apiKey: ApiKey | null
  environments: ProjectEnvironment[]
  /** All keys of the project, to tell which environments already have one. */
  keys: ApiKey[]
  onClose: () => void
}

const ReplaceDialog = ({ apiKey, environments, keys, onClose }: ReplaceDialogProps): JSX.Element => {
  const replace = useReplaceApiKey()
  const [graceHours, setGraceHours] = useState(24 * 7)
  const [result, setResult] = useState<ReplaceApiKeyResponse | null>(null)
  const active = environments.filter((e) => !e.archived)
  const hasKey = (env: string): boolean => !!getCurrentApiKey(keys, env)
  const toCreate = active.filter((e) => !hasKey(e.key))

  const handleClose = (): void => {
    setResult(null)
    setGraceHours(24 * 7)
    onClose()
  }

  const handleReplace = async (): Promise<void> => {
    if (!apiKey) return
    setResult(await replace.mutateAsync({ id: apiKey._id, data: { gracePeriodHours: graceHours } }))
  }

  const envName = (key?: string | null): string => environments.find((e) => e.key === key)?.name ?? key ?? ''

  return (
    <Dialog open={!!apiKey} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        {!result
          ? 'Replace with environment keys'
          : result.createdKeys.length
          ? 'Environment keys created'
          : 'Project-wide key is being phased out'}
      </DialogTitle>
      <DialogContent>
        {result ? (
          <Stack spacing={2}>
            <Alert severity="success">
              Put each key in the matching environment&apos;s config. The project-wide key keeps working until{' '}
              {result.legacyKey.expiresAt ? format(new Date(result.legacyKey.expiresAt), 'PPp') : 'its expiry'}.
            </Alert>
            {result.createdKeys.map((k) => (
              <Stack key={k._id} spacing={0.5}>
                <Typography variant="subtitle2">{envName(k.environment)}</Typography>
                <KeyValue apiKey={k} />
              </Stack>
            ))}
            {result.keptEnvironments.length > 0 && (
              <Typography variant="body2" color="text.secondary">
                Already had a key, kept as is: {result.keptEnvironments.map(envName).join(', ')}.
              </Typography>
            )}
          </Stack>
        ) : (
          <Stack spacing={2.5} pt={0.5}>
            <Typography variant="body2" color="text.secondary">
              The project-wide key <b>{apiKey ? mask(apiKey) : ''}</b> can read every environment, so a leaked
              development key exposes production.{' '}
              {toCreate.length
                ? 'This creates a key for each environment that doesn’t have one yet:'
                : 'Every environment already has its own key, so this only phases the project-wide key out.'}
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {active.map((e) => (
                <Chip
                  key={e.key}
                  label={hasKey(e.key) ? `${e.name} · has a key` : e.name}
                  icon={e.protected ? <LockOutlinedIcon fontSize="small" /> : undefined}
                  variant={hasKey(e.key) ? 'outlined' : 'filled'}
                  color={hasKey(e.key) ? 'default' : 'primary'}
                />
              ))}
            </Stack>
            <FormControl>
              <FormLabel>Keep the project-wide key working for</FormLabel>
              <RadioGroup row value={graceHours} onChange={(e): void => setGraceHours(Number(e.target.value))}>
                {REPLACE_GRACE_OPTIONS.map((o) => (
                  <FormControlLabel key={o.hours} value={o.hours} control={<Radio size="small" />} label={o.label} />
                ))}
              </RadioGroup>
            </FormControl>
            <Alert severity="info">
              Until then both keys work, so you can update each app&apos;s config without downtime. You can keep the
              project-wide key until 7 days after it expires.
            </Alert>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        {result ? (
          <Button variant="contained" onClick={handleClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="outlined" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              variant="contained"
              startIcon={<CallSplitIcon />}
              disabled={replace.isPending}
              onClick={(): void => void handleReplace()}
            >
              {toCreate.length ? 'Create environment keys' : 'Phase out project-wide key'}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  )
}

const sectionSummary = (keys: ApiKey[]): { label: string; color: 'success' | 'warning' | 'default' } => {
  if (keys.some((k) => k.status === 'expiring')) return { label: 'Rotating', color: 'warning' }
  const current = getCurrentApiKey(keys)
  return current
    ? { label: `Active ··${current.keyLast4 ?? ''}`, color: 'success' }
    : { label: 'No key', color: 'default' }
}

interface ManageApiKeysDrawerProps {
  projectId: string
  projectName: string
}

export const ManageApiKeysDrawer = ({ projectId, projectName }: ManageApiKeysDrawerProps): JSX.Element => {
  const { data: keys, isLoading, isError } = useApiKeys(projectId)
  const { data: environments } = useProjectEnvironments(projectId)
  const isOrgAdmin = useCanManageKeys()
  const [replacing, setReplacing] = useState<ApiKey | null>(null)

  const active = (environments ?? []).filter((e) => !e.archived)
  const legacyKeys = (keys ?? []).filter((k) => !k.environment)
  const showLegacy = legacyKeys.some((k) => k.isActive && (k.status !== 'expired' || k.canRestore))

  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        Each environment of <strong>{projectName}</strong> has its own SDK key, so a leaked development key can&apos;t
        read production, and rotating one environment never touches the others.
      </Typography>

      {!isOrgAdmin && (
        <Alert severity="info">
          You can manage keys for unprotected environments. Protected environments (marked with a lock) are managed by
          owners and admins.
        </Alert>
      )}

      {(isLoading || !environments) && !isError && (
        <Box display="flex" justifyContent="center" py={3}>
          <CircularProgress size={24} />
        </Box>
      )}
      {isError && <Alert severity="error">Could not load API keys.</Alert>}

      {keys && environments && showLegacy && (
        <Paper variant="outlined" sx={{ p: 2, borderColor: 'warning.main' }}>
          <Stack spacing={1.5}>
            <Stack direction="row" alignItems="center" spacing={1}>
              <WarningAmberIcon fontSize="small" color="warning" />
              <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>
                All environments (legacy)
              </Typography>
            </Stack>
            <Typography variant="body2" color="text.secondary">
              This project-wide key reads every environment, including production. Replace it with one key per
              environment.
            </Typography>
            <KeySetPanel
              keys={legacyKeys}
              projectId={projectId}
              projectName={projectName}
              environment={null}
              canCreate={false}
              onReplace={setReplacing}
            />
          </Stack>
        </Paper>
      )}

      {keys &&
        environments &&
        active.map((env, index) => {
          const envKeys = keys.filter((k) => k.environment === env.key)
          const summary = sectionSummary(envKeys)
          return (
            <Accordion
              key={env.key}
              disableGutters
              variant="outlined"
              defaultExpanded={index === 0 || summary.color === 'warning'}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Stack direction="row" alignItems="center" spacing={1} sx={{ width: '100%', pr: 1 }}>
                  <Typography fontWeight={600}>{env.name}</Typography>
                  <Typography variant="caption" color="text.secondary" fontFamily="monospace">
                    {env.key}
                  </Typography>
                  {env.protected && (
                    <Tooltip title="Protected: only owners and admins manage these keys">
                      <LockOutlinedIcon fontSize="small" color="action" />
                    </Tooltip>
                  )}
                  <Box sx={{ flexGrow: 1 }} />
                  <Chip size="small" variant="outlined" label={summary.label} color={summary.color} />
                </Stack>
              </AccordionSummary>
              <AccordionDetails>
                <KeySetPanel
                  keys={envKeys}
                  projectId={projectId}
                  projectName={projectName}
                  environment={env}
                  canCreate={isOrgAdmin || !env.protected}
                />
              </AccordionDetails>
            </Accordion>
          )
        })}

      <ReplaceDialog
        apiKey={replacing}
        environments={environments ?? []}
        keys={keys ?? []}
        onClose={(): void => setReplacing(null)}
      />
    </Stack>
  )
}
